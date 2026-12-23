"""Fuller story text for news items, read from the article page (no AI).

Feeds carry a one-line teaser. For each new story we read the article page
and keep the publisher's own description plus the story's opening body
paragraphs, so the story page is worth reading on its own. Only an excerpt
is kept (``EXCERPT_PARAGRAPHS`` / ``EXCERPT_CHARS``): the page credits the
publisher and links to the full article, and we do not republish whole
stories.

A story is tried once (``full_summary_attempted_at``): paywalled or
script-only pages keep the feed teaser rather than being refetched hourly.
"""

from __future__ import annotations

import html
import logging
import re
from html.parser import HTMLParser

import requests
from django.utils import timezone


logger = logging.getLogger(__name__)

FETCH_TIMEOUT = 12
PAGE_MAX_BYTES = 2_000_000
# Less body text than this is a paywall / cookie wall, not an article.
MIN_ARTICLE_CHARS = 300
# The excerpt shown on our story page.
EXCERPT_PARAGRAPHS = 6
EXCERPT_CHARS = 1_800
# Body text read from the page (more than the excerpt, so paragraphs stay whole).
MAX_ARTICLE_CHARS = 8_000
MIN_PARAGRAPH_CHARS = 40
USER_AGENT = "Mozilla/5.0 (compatible; HomeAtlasNewsBot/1.0; +homepage news section)"

_SKIP_TAGS = {"script", "style", "noscript", "nav", "footer", "header", "aside", "form", "figure", "svg", "button"}
_SPACES = re.compile(r"\s+")
# Boilerplate lines publishers put inside article bodies.
_BOILERPLATE = re.compile(
    r"^(advertisement|sign up|subscribe|read more|related:|share this|copyright|©|this story|"
    r"click here|follow us|get the latest|watch:|listen:)",
    re.IGNORECASE,
)


class _ParagraphParser(HTMLParser):
    """Text of each <p> (and <li> inside the article), outside page furniture."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.skip_depth = 0
        self.in_article = 0
        self.saw_article = False
        self.current: list[str] | None = None
        self.current_in_article = False
        self.paragraphs: list[tuple[str, bool]] = []

    def handle_starttag(self, tag, attrs):
        if tag in _SKIP_TAGS:
            self.skip_depth += 1
        elif tag in ("article", "main"):
            self.in_article += 1
            self.saw_article = True
        elif tag in ("p", "li") and not self.skip_depth:
            self._flush()
            self.current = []
            self.current_in_article = bool(self.in_article)
        elif tag == "br" and self.current is not None:
            self.current.append(" ")

    def handle_endtag(self, tag):
        if tag in _SKIP_TAGS:
            self.skip_depth = max(0, self.skip_depth - 1)
        elif tag in ("article", "main"):
            self.in_article = max(0, self.in_article - 1)
        elif tag in ("p", "li"):
            self._flush()

    def handle_data(self, data):
        if self.current is not None and not self.skip_depth:
            self.current.append(data)

    def _flush(self):
        if self.current is None:
            return
        text = _SPACES.sub(" ", "".join(self.current)).strip()
        self.current = None
        if len(text) >= MIN_PARAGRAPH_CHARS and not _BOILERPLATE.match(text):
            self.paragraphs.append((text, self.current_in_article))

    def close(self):
        super().close()
        self._flush()


def article_text(page_html: str) -> str:
    """Body paragraphs of an article page, deduplicated, capped in length."""
    parser = _ParagraphParser()
    try:
        parser.feed(page_html)
        parser.close()
    except Exception:  # malformed markup: keep what was parsed
        pass
    rows = parser.paragraphs
    if parser.saw_article and any(in_article for _, in_article in rows):
        rows = [row for row in rows if row[1]]
    seen: set[str] = set()
    out: list[str] = []
    total = 0
    for text, _ in rows:
        if text in seen:
            continue
        seen.add(text)
        out.append(text)
        total += len(text)
        if total >= MAX_ARTICLE_CHARS:
            break
    return "\n\n".join(out)[:MAX_ARTICLE_CHARS]


def fetch_article(url: str) -> str:
    try:
        with requests.get(
            url,
            timeout=FETCH_TIMEOUT,
            headers={"User-Agent": USER_AGENT, "Accept": "text/html"},
            stream=True,
            allow_redirects=True,
        ) as response:
            if not response.ok or "html" not in (response.headers.get("Content-Type") or "html"):
                return ""
            body = b""
            for chunk in response.iter_content(65_536):
                body += chunk
                if len(body) >= PAGE_MAX_BYTES:
                    break
            # requests assumes Latin-1 for text/html without a charset; the web is UTF-8.
            declared = "charset=" in (response.headers.get("Content-Type") or "").lower()
            encoding = (response.encoding if declared else None) or "utf-8"
    except requests.RequestException:
        return ""
    return body.decode(encoding, errors="ignore")


_META_DESCRIPTION = re.compile(
    r"<meta[^>]+(?:property|name)=[\"'](?:og:description|description|twitter:description)[\"'][^>]*content=[\"']([^\"']+)"
    r"|<meta[^>]+content=[\"']([^\"']+)[\"'][^>]*(?:property|name)=[\"'](?:og:description|description|twitter:description)[\"']",
    re.IGNORECASE,
)


def page_description(page_html: str) -> str:
    """The publisher's own summary of the story (og:description / description)."""
    best = ""
    for match in _META_DESCRIPTION.finditer(page_html[:300_000]):
        text = _SPACES.sub(" ", html.unescape(match.group(1) or match.group(2) or "")).strip()
        if len(text) > len(best):
            best = text
    return best


def _same(a: str, b: str) -> bool:
    """True when one text repeats the other (teaser vs. first paragraph)."""
    a, b = a.lower().rstrip(".… "), b.lower().rstrip(".… ")
    return bool(a) and bool(b) and (a in b or b in a)


def story_excerpt(page_html: str) -> list[str]:
    """Publisher description, then the opening paragraphs, within the excerpt cap."""
    body = [p for p in article_text(page_html).split("\n\n") if p]
    if sum(len(p) for p in body) < MIN_ARTICLE_CHARS:
        return []
    out: list[str] = []
    description = page_description(page_html)
    if description and not any(_same(description, p) for p in body[:3]):
        out.append(description)
    total = sum(len(p) for p in out)
    for paragraph in body:
        if len(out) >= EXCERPT_PARAGRAPHS or total >= EXCERPT_CHARS:
            break
        out.append(paragraph)
        total += len(paragraph)
    return out


def summarize_article(article) -> bool:
    """Store the excerpt for one story. True when one was saved."""
    article.full_summary_attempted_at = timezone.now()
    fields = ["full_summary_attempted_at"]
    paragraphs = story_excerpt(fetch_article(article.url))
    if paragraphs:
        article.full_summary = "\n\n".join(paragraphs)
        fields.append("full_summary")
    else:
        logger.info("News %s: no readable article body", article.pk)
    article.save(update_fields=fields)
    return bool(paragraphs)


def summarize_pending(limit: int = 25) -> dict[str, int]:
    """Fill ``full_summary`` for the newest visible stories that lack one."""
    from homepage.models import NewsArticle

    rows = (
        NewsArticle.objects.filter(
            is_hidden=False, source__is_hidden=False, full_summary="", full_summary_attempted_at__isnull=True
        )
        .order_by("-published_at")[:limit]
    )
    done = skipped = 0
    for article in rows:
        if summarize_article(article):
            done += 1
        else:
            skipped += 1
    return {"summarized": done, "skipped": skipped}
