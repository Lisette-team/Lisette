#!/usr/bin/env python3
"""Writes a Supabase migration that loads bookshops, libraries and cafés of one area from Overture Maps places.

Overture Maps places are CDLA-Permissive-2.0; each row keeps that licence and the release it came from.
Needs `pip install duckdb`. Reads the release straight from Overture's public S3 bucket (no account).

  node scripts/osm-places.cjs 21.10,45.68,21.36,45.82 osm.json
  python3 scripts/literary-places.py --release 2026-11-18.0 --city Timișoara \
      --bbox 21.10,45.68,21.36,45.82 --osm osm.json --out supabase/migrations/20261208120100_literary_places_timisoara.sql

What it does with the Overture places: drops the ones whose name says they are not a shop or café (a school, a firm, a
supermarket) and repeats of one place; then adds every OpenStreetMap place that Overture lacks (OSM data is ODbL, credit
"OpenStreetMap contributors" is already on the map). A place counts as present in Overture when one of the same kind
is within 60 m, or a name that contains the other, or is spelled almost the same, is within 300 m.

Rerun with a newer release and a newer migration name to refresh: rows upsert on (source, source_id) and
keep their hidden_at. shortcut: places Overture dropped stay in the table, hide them by hand until a refresh step exists.
"""
import argparse
import difflib
import json
import math
import re
import unicodedata

import duckdb

KINDS = {
    "bookshop": ["bookstore", "used_bookstore", "comic_books_store"],
    "library": ["library", "public_library"],
    "cafe": ["cafe", "coffee_shop"],
}


def quote(value):
    return "null" if value is None else "'" + str(value).replace("'", "''") + "'"


# A name with one of these words is a school, a firm, a supermarket or a repair shop, not a bookshop or café.
NOT_A_PLACE = re.compile(r"\b(srl|school|scoala|academy|service|servic\w*|repara\w*|wedding|distribution|decor|office|auchan|carrefour|kaufland|editura|aparate)\b", re.I)


def flat(name):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower())


def metres(a, b):
    dx = (a[0] - b[0]) * 111320 * math.cos(math.radians(a[1]))
    dy = (a[1] - b[1]) * 110540
    return math.hypot(dx, dy)


def same_place(a, b):
    """a, b = (name, kind, lng, lat). Same kind within 60 m, or one name inside the other within 300 m."""
    d = metres((a[2], a[3]), (b[2], b[3]))
    fa, fb = flat(a[0]), flat(b[0])
    return (a[1] == b[1] and d <= 60) or (d <= 300 and fa and fb and (fa in fb or fb in fa or difflib.SequenceMatcher(None, fa, fb).ratio() >= 0.85))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--release", required=True)
    ap.add_argument("--city", required=True)
    ap.add_argument("--bbox", required=True, help="west,south,east,north")
    ap.add_argument("--min-confidence", type=float, default=0.4)
    ap.add_argument("--osm", help="JSON from scripts/osm-places.cjs: places to keep when Overture lacks them")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    west, south, east, north = (float(x) for x in args.bbox.split(","))
    kind_case = " ".join(f"when taxonomy.primary in ({', '.join(quote(t) for t in ts)}) then {quote(k)}" for k, ts in KINDS.items())
    con = duckdb.connect()
    con.sql("install httpfs; load httpfs; set s3_region='us-west-2';")
    rows = con.sql(f"""
        select id, names.primary, case {kind_case} end kind, round(bbox.xmin, 6), round(bbox.ymin, 6),
               addresses[1].freeform, confidence
        from read_parquet('s3://overturemaps-us-west-2/release/{args.release}/theme=places/type=place/*', hive_partitioning=1)
        where bbox.xmin between {west} and {east} and bbox.ymin between {south} and {north}
          and names.primary is not null and confidence >= {args.min_confidence}
          and coalesce(operating_status, 'open') <> 'permanently_closed'
          and taxonomy.primary in ({', '.join(quote(t) for ts in KINDS.values() for t in ts)})
        order by names.primary, id""").fetchall()
    dropped = [(n, "not a shop or café") for _, n, *_ in rows if NOT_A_PLACE.search(n) or flat(n) == flat(args.city)]
    rows = [r for r in rows if not (NOT_A_PLACE.search(r[1]) or flat(r[1]) == flat(args.city))]
    # Repeats of one place: keep the one Overture is surest of.
    rows.sort(key=lambda r: -r[6])
    kept = []
    for r in rows:
        twin = next((k for k in kept if r[2] == k[2] and flat(r[1]) == flat(k[1]) and metres((r[3], r[4]), (k[3], k[4])) <= 80), None)
        (dropped.append((r[1], "repeat of another place")) if twin else kept.append(r))
    rows = sorted(kept, key=lambda r: (r[1], r[0]))
    lines = [
        f"  ('overture', {quote(i)}, {quote(n.strip())}, {quote(k)}, 'SRID=4326;POINT({x} {y})', {quote(a)}, {quote(args.city)}, {round(c, 3)}, {quote(args.release)}, 'CDLA-Permissive-2.0')"
        for i, n, k, x, y, a, c in rows
    ]
    added = []
    for o in json.load(open(args.osm)) if args.osm else []:
        kind = "cafe" if o["class"] == "cafe" else "bookshop" if o["subclass"] == "books" else "library"
        mine = (o["name"], kind, o["lng"], o["lat"])
        if any(same_place(mine, (r[1], r[2], r[3], r[4])) for r in rows):
            continue
        added.append(o["name"])
        lines.append(
            f"  ('osm', {quote(flat(o['name']) + '@' + format(o['lng'], '.5f') + ',' + format(o['lat'], '.5f'))}, {quote(o['name'].strip())}, {quote(kind)}, "
            f"'SRID=4326;POINT({o['lng']:.6f} {o['lat']:.6f})', null, {quote(args.city)}, null, {quote(o['version'])}, 'ODbL-1.0')"
        )
    print(f"dropped {len(dropped)}:", "; ".join(f"{n} ({why})" for n, why in dropped))
    print(f"added from OpenStreetMap {len(added)}:", "; ".join(added))
    values = ",\n".join(lines)
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(f"-- Generated by scripts/literary-places.py: {len(lines)} places in {args.city}: Overture Maps {args.release} (CDLA-Permissive-2.0) and OpenStreetMap (ODbL-1.0).\n")
        f.write("insert into public.literary_places (source, source_id, name, kind, location, address, city, confidence, source_version, license) values\n")
        f.write(values + "\non conflict (source, source_id) do update set name = excluded.name, kind = excluded.kind::public.literary_place_kind,\n")
        f.write("  location = excluded.location, address = excluded.address, city = excluded.city, confidence = excluded.confidence,\n  source_version = excluded.source_version;\n")
    print(f"{len(lines)} places written to {args.out}")


if __name__ == "__main__":
    main()
