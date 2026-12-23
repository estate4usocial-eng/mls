"""Admin for school datasets, boards (coverage), schools and catchments.

Imported at the end of ``mls/admin.py``. Polygons are not editable here: they
come only from the official sources via the load commands.
"""

from django.contrib import admin

from mls.models_schools import School, SchoolBoard, SchoolCatchment, SchoolDataset


@admin.register(SchoolDataset)
class SchoolDatasetAdmin(admin.ModelAdmin):
    list_display = (
        "key", "kind", "board", "record_count", "linked_count", "source_updated_at",
        "loaded_at", "verification_status", "active",
    )
    list_filter = ("kind", "verification_status", "active")
    search_fields = ("key", "label", "source_url")
    readonly_fields = ("record_count", "linked_count", "fetched_at", "loaded_at", "last_error", "created_at", "updated_at")


@admin.register(SchoolBoard)
class SchoolBoardAdmin(admin.ModelAdmin):
    list_display = ("name", "board_number", "kind", "language", "elementary_coverage", "secondary_coverage", "coverage_locked")
    list_filter = ("elementary_coverage", "secondary_coverage", "kind", "language", "coverage_locked")
    search_fields = ("name", "board_number")
    exclude = ("territory",)
    readonly_fields = ("territory_dataset", "min_lat", "min_lng", "max_lat", "max_lng", "created_at", "updated_at")


@admin.register(School)
class SchoolAdmin(admin.ModelAdmin):
    list_display = ("name", "ministry_id", "board_name", "level", "grade_range", "city", "active")
    list_filter = ("level", "kind", "language", "active")
    search_fields = ("name", "ministry_id", "board_name", "city", "postal_code")
    raw_id_fields = ("board", "dataset")


@admin.register(SchoolCatchment)
class SchoolCatchmentAdmin(admin.ModelAdmin):
    list_display = ("name", "board_name", "level", "program", "school_ministry_id", "dataset", "active")
    list_filter = ("level", "active", "dataset__verification_status")
    search_fields = ("name", "source_name", "school_ministry_id", "board_name")
    exclude = ("polygons",)
    raw_id_fields = ("school", "board", "dataset")
    readonly_fields = ("min_lat", "min_lng", "max_lat", "max_lng", "created_at", "updated_at")
