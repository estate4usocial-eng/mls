"""Build public/boundaries/<slug>.json: one simplified outline per community.

Source: OpenStreetMap administrative boundaries via Nominatim (ODbL; the map
already credits OpenStreetMap). One request a second, per Nominatim's usage
policy. Re-run after the community list changes:

    python scripts/build-boundaries.py            # only missing files
    python scripts/build-boundaries.py --force    # rebuild all
"""
import json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "boundaries")
UA = {"User-Agent": "community-boundary-builder/1.0 (one-off data build)"}
# Names Nominatim knows better in another form.
QUERIES = {
    "Brant": "County of Brant, Ontario",
    "Haldimand": "Haldimand County, Ontario",
    "King": "King, Regional Municipality of York, Ontario",
    "Essa": "Essa Township, Ontario",
    "Mono": "Mono, Dufferin County, Ontario",
    "Erin": "Erin, Wellington County, Ontario",
    "Brock": "Brock, Durham Region, Ontario",
    "Paris": "Paris, County of Brant, Ontario",
    "Waterloo": "Waterloo, Regional Municipality of Waterloo, Ontario",
    "Dundas": "Dundas, Hamilton, Ontario",
    "Flamborough": "Flamborough, Hamilton, Ontario",
    "Ancaster": "Ancaster, Hamilton, Ontario",
    "Essa": "Essa, Simcoe County, Ontario",
}

def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")

def names():
    src = open(os.path.join(ROOT, "lib", "constants", "communities.ts"), encoding="utf-8").read()
    return re.findall(r'^  "([^"]+)",$', src, re.M)

def lookup(name):
    q = QUERIES.get(name, f"{name}, Ontario, Canada")
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode({
        "q": q, "format": "geojson", "polygon_geojson": 1, "polygon_threshold": 0.0002,
        "limit": 6, "countrycodes": "ca",
    })
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        data = json.load(r)
    shapes = [f for f in data.get("features", [])
              if f.get("geometry", {}).get("type") in ("Polygon", "MultiPolygon")]
    # The municipality's administrative boundary, else a place outline (a
    # town or village). Never electoral districts, buildings or the like.
    admin = [f for f in shapes if f["properties"].get("type") == "administrative"]
    places = [f for f in shapes if f["properties"].get("category") == "place"]
    return (admin or places or [None])[0]

def rounded(coords):
    if isinstance(coords[0], (int, float)):
        return [round(coords[0], 5), round(coords[1], 5)]
    return [rounded(c) for c in coords]

def main():
    force = "--force" in sys.argv
    os.makedirs(OUT, exist_ok=True)
    found = missing = 0
    for name in names():
        path = os.path.join(OUT, slug(name) + ".json")
        if os.path.exists(path) and not force:
            found += 1
            continue
        try:
            feature = lookup(name)
        except Exception as error:
            print(f"{name}: lookup failed ({error})", flush=True)
            feature = None
        time.sleep(1.1)
        if not feature:
            missing += 1
            print(f"{name}: no boundary", flush=True)
            continue
        geometry = feature["geometry"]
        out = {"name": name, "source": feature["properties"].get("display_name", ""),
               "geometry": {"type": geometry["type"], "coordinates": rounded(geometry["coordinates"])}}
        with open(path, "w", encoding="utf-8") as f:
            json.dump(out, f, separators=(",", ":"))
        found += 1
        print(f"{name}: {geometry['type']} {os.path.getsize(path) // 1024} KB · {out['source'][:70]}", flush=True)
    print(f"done: {found} outlines, {missing} without one", flush=True)

main()
