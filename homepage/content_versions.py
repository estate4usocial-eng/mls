"""Version counters for cached homepage feeds that staff can change.

The pinned rails (sold-below, profitable, sponsored) and the sponsored
settings are served stale-while-revalidate, so a visitor never waits on a
rebuild. Their cache keys carry these counters; a pin or settings save bumps
the counter, so the next request misses and the change shows at once.
"""

from __future__ import annotations

from django.core.cache import cache

_PREFIX = "home:content-version:"


def version(name: str) -> int:
    return int(cache.get(_PREFIX + name) or 0)


def bump(name: str) -> None:
    key = _PREFIX + name
    # add() then incr(): atomic across gunicorn workers; never expires.
    cache.add(key, 0, None)
    try:
        cache.incr(key)
    except ValueError:  # evicted between the two calls
        cache.set(key, 1, None)


def _pin_changed(sender, instance, **kwargs) -> None:
    bump(f"rail:{instance.rail}")


def _sponsored_settings_changed(sender, instance, **kwargs) -> None:
    bump("sponsored-settings")


def connect() -> None:
    from django.db.models.signals import post_delete, post_save

    from homepage.models import HomepageRailPin, SponsoredListingsConfig

    for signal in (post_save, post_delete):
        signal.connect(_pin_changed, sender=HomepageRailPin, dispatch_uid=f"home-pin-version-{signal}")
        signal.connect(
            _sponsored_settings_changed,
            sender=SponsoredListingsConfig,
            dispatch_uid=f"home-sponsored-version-{signal}",
        )
