"""Celery entry points. Each wraps a plain job function (services/jobs.py) so
the same work can also run from ``refresh_homepage_feeds`` under cron."""

from celery import shared_task

from .services import jobs, news, subscriptions
from .services.feeds import refresh_market_snapshot


@shared_task
def ingest_news() -> dict:
    result = news.ingest_all()
    # Story excerpts are read from each article page: their own task, so a
    # slow publisher never holds up the headlines.
    summarize_news.delay()
    return result


@shared_task(soft_time_limit=30 * 60)
def summarize_news(limit: int = 25) -> dict:
    from django.core.cache import cache

    from .services.news_summary import summarize_pending

    # One run at a time: an hourly run can outlast the hour on slow sites.
    if not cache.add("homepage:summarize-news:lock", 1, timeout=35 * 60):
        return {"skipped": "already running"}
    try:
        return summarize_pending(limit=limit)
    finally:
        cache.delete("homepage:summarize-news:lock")


@shared_task
def refresh_market() -> bool:
    return bool(refresh_market_snapshot())


@shared_task
def refresh_sold_below_purchase() -> dict:
    return jobs.refresh_sold_below_purchase()


@shared_task
def send_nearby_alerts() -> dict:
    return subscriptions.send_nearby_alerts()
