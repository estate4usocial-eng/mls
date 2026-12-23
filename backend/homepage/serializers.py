from decimal import ROUND_HALF_UP, Decimal

from rest_framework import serializers

from .icons import is_library_icon
from .models import BuyerIncentive, CommunityImage, NearbyAlert, NewsArticle, NewsSource, Partner
from .services.subscriptions import MAX_RADIUS_KM


class BuyerIncentiveSerializer(serializers.ModelSerializer):
    class Meta:
        model = BuyerIncentive
        fields = [
            "id", "title", "label", "icon", "amount_text", "description",
            "source_url", "reviewed_at", "is_active", "display_order",
        ]
        read_only_fields = ["id"]

    def validate_icon(self, value):
        built_in = {key for key, _ in BuyerIncentive.ICON_CHOICES}
        if value in built_in or is_library_icon(value):
            return value
        raise serializers.ValidationError("Choose one of the icons or one from the icon library.")


class PartnerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Partner
        fields = [
            "id", "name", "category", "description", "logo_url", "website_url",
            "is_active", "display_order",
        ]
        read_only_fields = ["id"]


class CommunityImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = CommunityImage
        fields = ["city_key", "city_label", "image_url", "credit"]


class NewsArticleSerializer(serializers.ModelSerializer):
    source = serializers.CharField(source="source.name")

    class Meta:
        model = NewsArticle
        fields = [
            "id", "title", "url", "summary", "full_summary",
            "image_url", "tag", "source", "published_at", "is_hidden",
        ]


class StudioNewsArticleSerializer(NewsArticleSerializer):
    """Studio's view of a story: which source it came from and whether that
    whole source is hidden."""

    source_id = serializers.IntegerField(source="source.pk", read_only=True)
    source_hidden = serializers.BooleanField(source="source.is_hidden", read_only=True)

    class Meta(NewsArticleSerializer.Meta):
        fields = [*NewsArticleSerializer.Meta.fields, "source_id", "source_hidden"]


class StudioNewsSourceSerializer(serializers.ModelSerializer):
    story_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = NewsSource
        fields = ["id", "name", "feed_url", "is_hidden", "is_active", "last_fetched_at", "last_error", "story_count"]
        read_only_fields = fields


class ConsentField(serializers.BooleanField):
    """Must be literally true: CASL needs an affirmative act, so a missing or
    false value is a validation error, not a default."""

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if value is not True:
            raise serializers.ValidationError("Consent is required to subscribe.")
        return value


class NewsletterSubscribeSerializer(serializers.Serializer):
    email = serializers.EmailField()
    consent = ConsentField()
    source = serializers.CharField(max_length=80, required=False, default="homepage")


class GeocoderDecimalField(serializers.DecimalField):
    """Round extra places before DRF counts them.

    ``DecimalField`` checks ``decimal_places`` and only then applies
    ``rounding``, so a geocoder value such as 32.1985387 is rejected even
    when ``rounding`` is set. Six places is about 10 cm.
    """

    def validate_precision(self, value):
        if self.rounding is not None and self.decimal_places is not None:
            value = self.quantize(value)
        return super().validate_precision(value)


class NearbyAlertCreateSerializer(serializers.Serializer):
    """Alerts always go to the signed-in account's own address — accepting an
    email field would let one user enrol someone else's inbox."""

    label = serializers.CharField(max_length=255)
    latitude = GeocoderDecimalField(
        max_digits=9, decimal_places=6, rounding=ROUND_HALF_UP,
        min_value=Decimal("-90"), max_value=Decimal("90"),
    )
    longitude = GeocoderDecimalField(
        max_digits=9, decimal_places=6, rounding=ROUND_HALF_UP,
        min_value=Decimal("-180"), max_value=Decimal("180"),
    )
    radius_km = serializers.DecimalField(
        max_digits=4, decimal_places=1, required=False, default=Decimal("1"),
        min_value=Decimal("0.2"), max_value=MAX_RADIUS_KM,
    )
    consent = ConsentField()

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.email:
            raise serializers.ValidationError("Add an email address to your account to receive alerts.")
        attrs["email"] = user.email.strip().lower()
        attrs["user"] = user
        return attrs


class NearbyAlertSerializer(serializers.ModelSerializer):
    class Meta:
        model = NearbyAlert
        fields = ["id", "label", "latitude", "longitude", "radius_km", "created_at", "last_notified_at"]


class TokenSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["newsletter", "nearby"])
    token = serializers.CharField(max_length=64)


class FeedbackSerializer(serializers.Serializer):
    message = serializers.CharField(max_length=5000, trim_whitespace=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    # Context only (where the visitor came from): never a reason to reject feedback.
    page_url = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    # Honeypot: hidden in the form, so only bots fill it.
    website = serializers.CharField(required=False, allow_blank=True)

    def validate_page_url(self, value):
        value = (value or "").strip()
        return value[:500] if value.startswith(("http://", "https://")) else ""

    def validate_message(self, value):
        if len(value.strip()) < 5:
            raise serializers.ValidationError("Please tell us a little more.")
        return value.strip()
