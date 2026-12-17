"""Check the home-evaluation model against real sales (client requirement:
"validate the model against historical transactions where the eventual sale
price is known").

For the most recent completed sales near a point, each sale is valued as if
it were the subject, using only sales that closed before it (the sale itself
excluded), then compared with what it actually sold for.

    python manage.py valuation_backtest --city Brampton --lat 43.6455 --lng -79.7865 --type detached

The error figures are what the uncertainty margin and the 80:20 / 70:30
weights should be calibrated against: the suggested margin is the 80th
percentile of the absolute error.
"""
from __future__ import annotations

from statistics import mean, median

from django.core.management.base import BaseCommand
from django.utils import timezone

from mls.services.valuation import compute_trend
from mls.services.valuation.client_cma import clean_candidates, value_home
from mls.services.valuation.client_cma_data import gather_sold_candidates


class Command(BaseCommand):
    help = "Value recent real sales with the client CMA and report the error."

    def add_arguments(self, parser):
        parser.add_argument("--city", required=True)
        parser.add_argument("--lat", type=float, required=True)
        parser.add_argument("--lng", type=float, required=True)
        parser.add_argument("--type", dest="type_class", default="detached")
        parser.add_argument("--community", default="")
        parser.add_argument("--limit", type=int, default=40)

    def handle(self, *args, **opts):
        base = {
            "latitude": opts["lat"],
            "longitude": opts["lng"],
            "city": opts["city"],
            "city_region": opts["community"],
            "type_class": opts["type_class"],
        }
        candidates = gather_sold_candidates(base)
        trend = compute_trend(None, city=opts["city"], community=opts["community"] or None)
        today = timezone.localdate()
        pool = [row for row in clean_candidates(candidates, today) if row.get("type_class") == opts["type_class"]]
        pool.sort(key=lambda row: row["_sold_on"], reverse=True)
        tests = pool[: opts["limit"]]
        errors, inside = [], 0
        for sale in tests:
            subject = {
                "latitude": sale.get("latitude") or opts["lat"],
                "longitude": sale.get("longitude") or opts["lng"],
                "city_region": sale.get("city_region"),
                "type_class": sale.get("type_class"),
                "living_area": sale.get("living_area"),
                "bedrooms_total": sale.get("bedrooms_total"),
                "bathrooms_total": sale.get("bathrooms_total_integer"),
                "lot_sqft": sale.get("lot_sqft"),
                "parking_total": sale.get("parking_total"),
            }
            earlier = [
                row for row in candidates
                if row.get("listing_key") != sale.get("listing_key")
                and str(row.get("event_date") or "") < sale["_sold_on"].isoformat()
            ]
            result = value_home(subject, earlier, trend, today=sale["_sold_on"])
            estimate = result.get("final_value")
            if not estimate:
                continue
            error = abs(estimate - sale["_price"]) / sale["_price"]
            errors.append(error)
            if result["low"] <= sale["_price"] <= result["high"]:
                inside += 1
            self.stdout.write(
                f"{sale['_sold_on']}  sold {sale['_price']:>12,.0f}  est {estimate:>12,.0f}  "
                f"err {error * 100:5.1f}%  comps {result['summary']['count']}  {result['confidence']}"
            )
        if not errors:
            self.stdout.write(self.style.WARNING("No sales could be valued."))
            return
        ordered = sorted(errors)
        p80 = ordered[min(len(ordered) - 1, int(0.8 * len(ordered)))]
        self.stdout.write("")
        self.stdout.write(f"Sales valued:           {len(errors)}")
        self.stdout.write(f"Median absolute error:  {median(errors) * 100:.1f}%")
        self.stdout.write(f"Mean absolute error:    {mean(errors) * 100:.1f}%")
        self.stdout.write(f"Within 5% / 10%:      {sum(e <= 0.05 for e in errors) / len(errors) * 100:.0f}% / "
                          f"{sum(e <= 0.10 for e in errors) / len(errors) * 100:.0f}%")
        self.stdout.write(f"Inside the given range: {inside / len(errors) * 100:.0f}%")
        self.stdout.write(self.style.SUCCESS(
            f"Suggested uncertainty floor (80th percentile error): {p80:.3f}  "
            "(set VALUATION_UNCERTAINTY_FLOOR)"
        ))
