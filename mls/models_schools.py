"""School locations, board territories and attendance (catchment) areas.

Kept apart from ``mls/models.py`` (imported at its end) so the school data can
grow without touching the listing models.

* ``SchoolDataset`` — one imported source: where it came from, when the
  publisher last changed it, when we loaded it, and whether it was checked.
* ``SchoolBoard`` — a Ministry school board, its territory (from the board
  boundary file) and whether official catchments exist per level.
* ``School`` — one Ministry school (location, address, grades).
* ``SchoolCatchment`` — one official attendance area, stored apart from the
  school location. Geometry is plain JSON (lat/lng rings) with an indexed
  bounding box, so point-in-polygon runs without PostGIS.

Assigned schools come only from ``SchoolCatchment``. A board without
catchments is marked ``unavailable``; no boundary is ever generated for it.
"""

from __future__ import annotations

from django.db import models


class SchoolDataset(models.Model):
    KIND_SCHOOLS = "schools"
    KIND_CATCHMENTS = "catchments"
    KIND_BOARD_BOUNDARIES = "board_boundaries"
    KIND_CHOICES = [
        (KIND_SCHOOLS, "School locations"),
        (KIND_CATCHMENTS, "Attendance areas (catchments)"),
        (KIND_BOARD_BOUNDARIES, "School board boundaries"),
    ]

    STATUS_UNVERIFIED = "unverified"
    STATUS_AUTOMATED = "automated"
    STATUS_VERIFIED = "verified"
    STATUS_STALE = "stale"
    STATUS_FAILED = "failed"
    VERIFICATION_CHOICES = [
        (STATUS_UNVERIFIED, "Unverified"),
        (STATUS_AUTOMATED, "Automated checks passed"),
        (STATUS_VERIFIED, "Verified by a person"),
        (STATUS_STALE, "Stale – needs a refresh"),
        (STATUS_FAILED, "Failed – last refresh errored"),
    ]

    key = models.CharField(max_length=120, unique=True, help_text="Stable id, e.g. 'ministry-sif' or 'catchments:yrdsb'.")
    kind = models.CharField(max_length=32, choices=KIND_CHOICES, db_index=True)
    label = models.CharField(max_length=255)
    publisher = models.CharField(max_length=255, blank=True, default="")
    board = models.ForeignKey(
        "mls.SchoolBoard", null=True, blank=True, on_delete=models.SET_NULL, related_name="datasets"
    )
    source_url = models.URLField(max_length=1000, blank=True, default="")
    source_format = models.CharField(
        max_length=32, blank=True, default="", help_text="xlsx, arcgis, shp, geojson, kml, json…"
    )
    licence = models.CharField(max_length=255, blank=True, default="")
    terms = models.TextField(blank=True, default="")
    source_version = models.CharField(max_length=120, blank=True, default="", help_text="School year, layer name, file name…")
    source_updated_at = models.DateTimeField(
        null=True, blank=True, help_text="When the publisher last changed the data (if it says)."
    )
    fetched_at = models.DateTimeField(null=True, blank=True)
    loaded_at = models.DateTimeField(null=True, blank=True)
    record_count = models.PositiveIntegerField(default=0)
    linked_count = models.PositiveIntegerField(default=0, help_text="Catchments linked to a Ministry school.")
    verification_status = models.CharField(
        max_length=20, choices=VERIFICATION_CHOICES, default=STATUS_UNVERIFIED, db_index=True
    )
    verification_notes = models.TextField(blank=True, default="")
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.CharField(max_length=150, blank=True, default="")
    last_error = models.TextField(blank=True, default="")
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["kind", "key"]

    def __str__(self) -> str:
        return f"{self.key} ({self.get_kind_display()})"


class SchoolBoard(models.Model):
    COVERAGE_AVAILABLE = "available"
    COVERAGE_UNAVAILABLE = "unavailable"
    COVERAGE_RESTRICTED = "restricted"
    COVERAGE_NOT_APPLICABLE = "not_applicable"
    COVERAGE_CHOICES = [
        (COVERAGE_AVAILABLE, "Official catchments loaded"),
        (COVERAGE_UNAVAILABLE, "No official catchment data"),
        (COVERAGE_RESTRICTED, "Published, but licence does not allow use"),
        (COVERAGE_NOT_APPLICABLE, "Board has no schools at this level"),
    ]

    name = models.CharField(max_length=255, unique=True, help_text="Ministry short name, e.g. 'Toronto DSB'.")
    board_number = models.CharField(max_length=16, blank=True, default="", db_index=True, help_text="Ministry id, e.g. B66052.")
    board_type = models.CharField(max_length=120, blank=True, default="")
    kind = models.CharField(max_length=40, blank=True, default="", help_text="Public / Catholic / …")
    language = models.CharField(max_length=20, blank=True, default="")
    website = models.URLField(max_length=500, blank=True, default="")

    elementary_coverage = models.CharField(max_length=20, choices=COVERAGE_CHOICES, default=COVERAGE_UNAVAILABLE)
    secondary_coverage = models.CharField(max_length=20, choices=COVERAGE_CHOICES, default=COVERAGE_UNAVAILABLE)
    coverage_note = models.TextField(blank=True, default="")
    coverage_locked = models.BooleanField(
        default=False, help_text="Keep the coverage fields as set here; loaders will not recompute them."
    )

    # Territory from the board boundary file, as [[[[lat, lng], …] rings] polygons].
    territory = models.JSONField(null=True, blank=True)
    territory_dataset = models.ForeignKey(
        SchoolDataset, null=True, blank=True, on_delete=models.SET_NULL, related_name="board_territories"
    )
    min_lat = models.FloatField(null=True, blank=True)
    min_lng = models.FloatField(null=True, blank=True)
    max_lat = models.FloatField(null=True, blank=True)
    max_lng = models.FloatField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class School(models.Model):
    ministry_id = models.CharField(max_length=16, unique=True)
    name = models.CharField(max_length=255, db_index=True)
    board = models.ForeignKey(SchoolBoard, null=True, blank=True, on_delete=models.SET_NULL, related_name="schools")
    board_name = models.CharField(max_length=255, blank=True, default="", db_index=True)
    kind = models.CharField(max_length=40, blank=True, default="", help_text="Public / Catholic / Provincial…")
    level = models.CharField(max_length=20, blank=True, default="", db_index=True)
    language = models.CharField(max_length=20, blank=True, default="")
    grade_range = models.CharField(max_length=40, blank=True, default="")
    special_condition = models.CharField(max_length=80, blank=True, default="")
    street = models.CharField(max_length=255, blank=True, default="")
    suite = models.CharField(max_length=80, blank=True, default="")
    po_box = models.CharField(max_length=80, blank=True, default="")
    city = models.CharField(max_length=120, blank=True, default="", db_index=True)
    municipality = models.CharField(max_length=160, blank=True, default="")
    province = models.CharField(max_length=40, blank=True, default="Ontario")
    postal_code = models.CharField(max_length=10, blank=True, default="")
    phone = models.CharField(max_length=40, blank=True, default="")
    website = models.URLField(max_length=500, blank=True, default="")
    enrolment = models.PositiveIntegerField(null=True, blank=True)
    latitude = models.FloatField(null=True, blank=True, db_index=True)
    longitude = models.FloatField(null=True, blank=True, db_index=True)
    eqao = models.JSONField(default=dict, blank=True, help_text="Published EQAO percentages by field (g3_read…osslt).")
    dataset = models.ForeignKey(SchoolDataset, null=True, blank=True, on_delete=models.SET_NULL, related_name="schools")
    active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        indexes = [models.Index(fields=["latitude", "longitude"], name="mls_school_latlng_idx")]

    def __str__(self) -> str:
        return f"{self.name} ({self.ministry_id})"

    @property
    def address(self) -> str:
        line = " ".join(part for part in (self.suite, self.street) if part)
        return ", ".join(part for part in (line, self.city, self.province, self.postal_code) if part)


class SchoolCatchment(models.Model):
    dataset = models.ForeignKey(SchoolDataset, on_delete=models.CASCADE, related_name="catchments")
    board = models.ForeignKey(SchoolBoard, null=True, blank=True, on_delete=models.SET_NULL, related_name="catchments")
    board_name = models.CharField(max_length=255, blank=True, default="")
    school = models.ForeignKey(School, null=True, blank=True, on_delete=models.SET_NULL, related_name="catchments")
    school_ministry_id = models.CharField(max_length=16, blank=True, default="", db_index=True)
    name = models.CharField(max_length=255, help_text="School name (Ministry name when linked).")
    source_name = models.CharField(max_length=255, blank=True, default="", help_text="Name as the board wrote it.")
    level = models.CharField(max_length=20, db_index=True)
    program = models.CharField(max_length=80, blank=True, default="")
    grades = models.CharField(max_length=60, blank=True, default="")
    school_year = models.CharField(max_length=20, blank=True, default="")
    polygons = models.JSONField(help_text="[[[[lat, lng], …] rings] polygons]; first ring is the outer boundary.")
    min_lat = models.FloatField()
    min_lng = models.FloatField()
    max_lat = models.FloatField()
    max_lng = models.FloatField()
    active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["board_name", "level", "name"]
        indexes = [
            models.Index(fields=["min_lat", "max_lat", "min_lng", "max_lng"], name="mls_catchment_bbox_idx"),
        ]

    def __str__(self) -> str:
        suffix = f" – {self.program}" if self.program else ""
        return f"{self.name} ({self.level}{suffix})"
