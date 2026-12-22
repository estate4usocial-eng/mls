"""One HomeAtlas look for every email the backend sends.

Each email keeps its plain-text body (the fallback, and what tests read) and
adds an HTML version rendered from ``templates/emails/layout.html``: a navy
header with the logo, a white card, and a navy footer, matching the website.

The body is a list of blocks, built with the helpers below::

    html = render_email(
        heading="Reset your password",
        greeting="Hi Ana,",
        blocks=[paragraph("..."), button("Reset password", url)],
    )
    send_mail(subject, text, from_email, [to], html_message=html)
"""

from __future__ import annotations

from datetime import datetime
from urllib.parse import urlparse

from django.conf import settings
from django.template.loader import render_to_string

DEFAULT_SITE_URL = "https://homeatlas.ca"


def site_url() -> str:
    """The public site address (Studio → Connections "Links in email", else env)."""
    return (str(getattr(settings, "FRONTEND_URL", "") or "") or DEFAULT_SITE_URL).rstrip("/")


# --------------------------------------------------------------------------- #
# Blocks                                                                       #
# --------------------------------------------------------------------------- #

def paragraph(text: str) -> dict:
    return {"type": "p", "text": text}


def button(label: str, url: str, *, fallback: bool = False) -> dict:
    """A navy call-to-action. ``fallback`` prints the raw link under it too."""
    return {"type": "button", "label": label, "url": url, "fallback": fallback}


def callout(text: str) -> dict:
    """A gold-tinted note, e.g. an expiry time."""
    return {"type": "callout", "text": text}


def quote(text: str, label: str = "") -> dict:
    """Someone's own words (a message, a review note), set apart."""
    return {"type": "quote", "text": text, "label": label}


def details(rows: list[tuple], heading: str = "") -> dict:
    """A label/value table. Rows are ``(label, value)`` or ``(label, value, url)``."""
    clean = [
        (row[0], row[1], row[2] if len(row) > 2 else "")
        for row in rows
        if row[1] not in (None, "")
    ]
    return {"type": "details", "rows": clean, "heading": heading}


def listing(title: str, *, subtitle: str = "", value: str = "", url: str = "") -> dict:
    """One row of a listings block: address, a detail line, a price, a link."""
    return {"title": title, "subtitle": subtitle, "value": value, "url": url}


def listings(items: list[dict], heading: str = "", more: str = "") -> dict:
    return {"type": "listings", "items": items, "heading": heading, "more": more}


def divider() -> dict:
    return {"type": "divider"}


def small(text: str, *, url: str = "", link_label: str = "") -> dict:
    """Muted fine print, optionally ending in a link."""
    return {"type": "small", "text": text, "url": url, "link_label": link_label}


# --------------------------------------------------------------------------- #
# Rendering                                                                    #
# --------------------------------------------------------------------------- #

def render_email(
    *,
    heading: str,
    blocks: list[dict],
    eyebrow: str = "",
    greeting: str = "",
    preheader: str = "",
    footer_reason: str = "",
    unsubscribe_url: str = "",
    unsubscribe_label: str = "",
) -> str:
    """The HTML version of an email, in the shared HomeAtlas layout."""
    base = site_url()
    return render_to_string(
        "emails/layout.html",
        {
            "heading": heading,
            "eyebrow": eyebrow,
            "greeting": greeting,
            "preheader": preheader,
            "blocks": [block for block in blocks if block],
            "footer_reason": footer_reason,
            "unsubscribe_url": unsubscribe_url,
            "unsubscribe_label": unsubscribe_label,
            "site_url": base,
            "site_host": urlparse(base).netloc or base,
            "year": datetime.now().year,
        },
    )


def greeting_for(name: str | None) -> str:
    return f"Hi {(name or '').strip() or 'there'},"


def money(value) -> str:
    """$1,234,000, or "Price on request" when there is no price."""
    try:
        return f"${float(value):,.0f}" if value not in (None, "") else "Price on request"
    except (TypeError, ValueError):
        return "Price on request"
