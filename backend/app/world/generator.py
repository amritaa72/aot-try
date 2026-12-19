"""Deterministic world generator for the four walled districts of Paradis.

Generation runs in dependency order (boundary -> roads -> districts ->
population -> facilities -> inventories -> heroes) entirely in a metric CRS,
then exports GeoJSON (lon, lat) and CSV.

The street network is a procedural grid with jitter, removed blocks and a
river crossed by three bridges. The organisers allow self-made datasets and
the build network blocks OpenStreetMap, so no real street data is used. All
facilities, people and stock are synthetic.
"""
from __future__ import annotations

import csv
import json
from datetime import datetime, timezone
from pathlib import Path

import networkx as nx
import numpy as np
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.ops import unary_union, voronoi_diagram

from .. import config as C
from ..geo import geo_mapping, xy_to_lonlat

HOSPITAL_NAMES = ["Garrison Field Infirmary", "Wall Rose Sanatorium", "Church of the Walls Infirmary",
                  "Survey Corps Medical Ward", "Dr. Yeager's Practice", "Merchant Guild Clinic",
                  "Sisters of Sina Hospice", "Old Town Physician's Hall", "Stone Bridge Infirmary",
                  "Bell Tower Sick Ward"]
SHELTER_NAMES = ["Inner Gate Refuge", "Chapel of the Walls", "Cadet Barracks", "Grain Hall Refuge",
                 "Historia's Orphanage", "Old Mill Shelter", "Riverside Barn", "Merchant Hall",
                 "Town Hall Cellars", "Farmers' Guild Hall", "Stonemason Hall", "Brewery Vaults",
                 "Orchard Field Camp", "Hillside Monastery", "Canal House Refuge", "Training Grounds Camp"]
WAREHOUSE_NAMES = ["Garrison Supply Depot", "ODM Gas Works", "Reeves Company Warehouse",
                   "Royal Granary", "Survey Corps Stores", "Merchant Guild Stores",
                   "Cannon Powder Magazine", "Military Police Stockpile", "Canal Freight House",
                   "Forge Row Stockpile", "Infirmary Stores", "Northside Granary"]

# The soldiers of the four troops. Capability values are illustrative, not canon.
# ODM = omni-directional mobility gear. TITAN_SHIFTER soldiers can seal breaches
# and may cross to another district.
HEROES = {
    "TROST": [  # 104th Cadet Corps
        ("Jean Kirstein (Squad Leader)", "URBAN_RESCUE|CROWD_CONTROL|TITAN_SLAYING", 70, "Keeps panicking cadets and civilians moving"),
        ("Sasha Blouse (Sharpshooter)", "ODM_MANEUVER|RESUPPLY|TITAN_SLAYING", 120, "Will raid any storehouse for rations"),
        ("Connie Springer (Scout)", "ODM_MANEUVER|HEAVY_RESCUE|TITAN_SLAYING", 110, ""),
        ("Historia Reiss (Cadet)", "URBAN_RESCUE|CROWD_CONTROL", 60, "Rides ahead to warn villages"),
        ("Ymir (Jaw Titan)", "TITAN_SHIFTER|TITAN_SLAYING", 90, "Hides her titan power; may cross districts"),
    ],
    "STOHESS": [  # Military Police Brigade
        ("Nile Dok (MP Commander)", "CROWD_CONTROL|URBAN_RESCUE|TITAN_SLAYING", 60, "Commands the inner-wall police"),
        ("Marlo Freudenberg (MP)", "CROWD_CONTROL|URBAN_RESCUE", 60, "Honest recruit who wants to fix the Brigade"),
        ("Hitch Dreyse (MP)", "ODM_MANEUVER|URBAN_RESCUE", 100, ""),
        ("Boris Feulner (MP)", "HEAVY_RESCUE|CROWD_CONTROL", 50, ""),
    ],
    "KARANES": [  # Garrison Regiment
        ("Hannes (Garrison Captain)", "CROWD_CONTROL|URBAN_RESCUE|TITAN_SLAYING", 60, "Knows every street of the wall towns"),
        ("Rico Brzenska (Elite Squad)", "ODM_MANEUVER|TITAN_SLAYING|RESUPPLY", 120, "Fires the smoke signals"),
        ("Ian Dietrich (Elite Squad)", "ODM_MANEUVER|TITAN_SLAYING|URBAN_RESCUE", 110, ""),
        ("Mitabi Jarnach (Elite Squad)", "HEAVY_RESCUE|TITAN_SLAYING", 80, "Wall-top cannon crews follow his lead"),
    ],
    "SHIGANSHINA": [  # Survey Corps
        ("Levi Ackerman (Humanity's Strongest)", "ODM_MANEUVER|TITAN_SLAYING|URBAN_RESCUE", 160, "Worth an entire brigade"),
        ("Mikasa Ackerman (Ace Soldier)", "ODM_MANEUVER|TITAN_SLAYING|CROWD_CONTROL", 140, "Burns gas fast; resupply after 2 missions"),
        ("Eren Yeager (Attack Titan)", "TITAN_SHIFTER|HEAVY_RESCUE|TITAN_SLAYING", 80, "Attack Titan: carries a boulder to seal a breach, may cross districts; risk of a feral transformation"),
        ("Armin Arlert (Strategist)", "CROWD_CONTROL|URBAN_RESCUE|RESUPPLY", 60, "Plans the evacuation routes"),
        ("Hange Zoe (Squad Leader)", "HEAVY_RESCUE|RESUPPLY|ODM_MANEUVER", 100, "Thunder spears and titan research"),
    ],
}


def _rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def build_universe(u: dict) -> dict:
    """Return the full metric dataset for one universe (no file IO)."""
    rng = _rng(u["seed"])
    uid = u["id"]
    S, N = C.GRID_SPACING_M, C.GRID_N
    ox, oy = C.ANCHOR_E, C.ANCHOR_N

    # ---- 1. boundary --------------------------------------------------------
    margin = S * 0.5
    span = S * (N - 1)
    boundary = box(ox - margin, oy - margin, ox + span + margin, oy + span + margin)

    # river: horizontal band between rows RIVER_ROW and RIVER_ROW+1, gently wavy
    ry = oy + S * (C.RIVER_ROW + 0.5)
    xs = np.linspace(ox - margin, ox + span + margin, 30)
    wave = 18 * np.sin(xs / 400.0 + u["seed"])
    top = [(x, ry + 50 + w) for x, w in zip(xs, wave)]
    bot = [(x, ry - 50 + w) for x, w in zip(xs[::-1], wave[::-1])]
    river = Polygon(top + bot).intersection(boundary)

    # ---- 2. road graph -------------------------------------------------------
    G = nx.Graph()
    pos = {}
    for i in range(N):
        for j in range(N):
            jit = 0 if j in (C.RIVER_ROW, C.RIVER_ROW + 1) else 1
            pos[(i, j)] = (ox + i * S + rng.uniform(-35, 35),
                           oy + j * S + jit * rng.uniform(-35, 35))
    for i in range(N):
        for j in range(N):
            if i + 1 < N:
                G.add_edge((i, j), (i + 1, j))
            if j + 1 < N:
                if j == C.RIVER_ROW and i not in C.BRIDGE_COLS:
                    continue  # no crossing except bridges
                G.add_edge((i, j), (i, j + 1))
    # knock out blocks (parks, plazas, dead ends) without disconnecting
    edges = [e for e in G.edges if not (e[0][1] == C.RIVER_ROW and e[1][1] == C.RIVER_ROW + 1)]
    rng.shuffle(edges)
    removed = 0
    for a, b in edges:
        if removed >= int(0.07 * G.number_of_edges()):
            break
        G.remove_edge(a, b)
        if nx.has_path(G, a, b) and G.degree(a) > 1 and G.degree(b) > 1:
            removed += 1
        else:
            G.add_edge(a, b)
    node_id = {n: f"N{n[0]:02d}{n[1]:02d}" for n in G.nodes}
    bridge_names = ["Maria Bridge", "Rose Bridge", "Sina Bridge"]

    def road_kind(a, b):
        (i1, j1), (i2, j2) = a, b
        if j1 != j2 and min(j1, j2) == C.RIVER_ROW:
            return "bridge", 40.0
        if (j1 == j2 and j1 % 5 == 0) or (i1 == i2 and i1 % 5 == 0):
            return "avenue", 50.0
        return "street", 30.0

    roads = []
    for k, (a, b) in enumerate(sorted(G.edges)):
        line = LineString([pos[a], pos[b]])
        kind, speed = road_kind(a, b)
        name = ""
        if kind == "bridge":
            name = bridge_names[C.BRIDGE_COLS.index(a[0])]
        roads.append({
            "road_id": f"R{k:04d}", "source_node": node_id[a], "target_node": node_id[b],
            "road_type": kind, "name": name, "length_m": round(line.length, 1), "speed_kmh": speed,
            "travel_time_min": round(line.length / (speed * 1000 / 60), 3),
            "status": "OPEN", "risk_score": 0.0, "geometry": line,
        })
    nodes = {node_id[n]: pos[n] for n in G.nodes}

    # ---- 3. districts (Voronoi of fixed seeds, clipped to the land) ----------
    seeds = [Point(ox + sx * S + rng.uniform(-60, 60), oy + sy * S + rng.uniform(-60, 60))
             for _, _, _, _, (sx, sy) in C.DISTRICTS]
    cells = voronoi_diagram(MultiPoint(seeds), envelope=boundary)
    districts = []
    for (did, name, density, vrange, _), sp in zip(C.DISTRICTS, seeds):
        poly = next(c for c in cells.geoms if c.contains(sp)).intersection(boundary)
        districts.append({"district_id": did, "district_name": name, "density": density,
                          "vrange": vrange, "geometry": poly})
    land = boundary.difference(river)

    # road -> district by the midpoint rule (one consistent rule)
    for r in roads:
        mid = r["geometry"].interpolate(0.5, normalized=True)
        r["district_id"] = min(districts, key=lambda d: d["geometry"].distance(mid))["district_id"]

    # ---- 4. population grid --------------------------------------------------
    cw = (boundary.bounds[2] - boundary.bounds[0]) / C.CELL_N
    bx0, by0 = boundary.bounds[0], boundary.bounds[1]
    hotspots = [(ox + rng.uniform(0, span), oy + rng.uniform(0, span), rng.uniform(300, 700))
                for _ in range(7)]
    pop_cells = []
    for ci in range(C.CELL_N):
        for cj in range(C.CELL_N):
            sq = box(bx0 + ci * cw, by0 + cj * cw, bx0 + (ci + 1) * cw, by0 + (cj + 1) * cw).intersection(land)
            for d in districts:
                piece = sq.intersection(d["geometry"])
                if piece.is_empty or piece.area < 2500:
                    continue
                if piece.geom_type != "Polygon":
                    piece = max(piece.geoms, key=lambda g: g.area) if hasattr(piece, "geoms") else piece
                    if piece.geom_type != "Polygon":
                        continue
                c = piece.centroid
                boost = 1 + sum(1.2 * np.exp(-((c.x - hx) ** 2 + (c.y - hy) ** 2) / (2 * hs ** 2))
                                for hx, hy, hs in hotspots)
                pop = d["density"] * piece.area / 1e6 * boost * rng.lognormal(0, 0.25) * u["pop_scale"] * 0.55
                vshare = rng.uniform(*d["vrange"])
                pop_cells.append({
                    "grid_id": f"G{ci:02d}{cj:02d}{d['district_id'][-1]}", "district_id": d["district_id"],
                    "population": int(pop), "vulnerable_population": int(pop * vshare),
                    "evacuation_status": "NONE", "geometry": piece,
                })
    for d in districts:
        mine = [c for c in pop_cells if c["district_id"] == d["district_id"]]
        d["population"] = sum(c["population"] for c in mine)
        vul = sum(c["vulnerable_population"] for c in mine)
        d["vulnerability_index"] = round(vul / max(d["population"], 1), 3)

    # ---- 5. facilities, snapped to road nodes --------------------------------
    used_nodes: set[str] = set()
    names = {"HOSPITAL": list(HOSPITAL_NAMES), "SHELTER": list(SHELTER_NAMES), "WAREHOUSE": list(WAREHOUSE_NAMES)}
    for v in names.values():
        rng.shuffle(v)
    facilities = []
    district_nodes = {d["district_id"]: [nid for nid, p in nodes.items() if d["geometry"].contains(Point(p))]
                      for d in districts}

    def place(did):
        cand = [n for n in district_nodes[did] if n not in used_nodes]
        nid = cand[int(rng.integers(len(cand)))]
        used_nodes.add(nid)
        x, y = nodes[nid]
        return nid, Point(x + rng.uniform(-12, 12), y + rng.uniform(-12, 12))

    counters = {}

    def add(ftype, did, name, capacity, occupancy):
        counters[ftype] = counters.get(ftype, 0) + 1
        nid, pt = place(did)
        facilities.append({
            "facility_id": f"{ftype[:3]}-{counters[ftype]:02d}", "facility_name": name,
            "facility_type": ftype, "district_id": did, "node_id": nid,
            "capacity": int(capacity), "current_occupancy": int(occupancy),
            "operational_status": "OPERATIONAL", "damage_level": 0.0, "geometry": pt,
        })

    for did, (nh, ns, nw, nm) in C.FACILITY_PLAN.items():
        for _ in range(nh):
            cap = rng.integers(60, 220)
            add("HOSPITAL", did, names["HOSPITAL"].pop(), cap, cap * rng.uniform(0.55, 0.8))
        for _ in range(ns):
            cap = rng.integers(500, 2200)
            add("SHELTER", did, names["SHELTER"].pop(), cap, cap * rng.uniform(0.0, 0.1))
        for _ in range(nw):
            add("WAREHOUSE", did, names["WAREHOUSE"].pop(), rng.integers(50_000, 150_000), 0)
        for k in range(nm):
            cap = rng.integers(30, 80)
            add("MEDICAL_CENTRE", did, f"Chapel Field Clinic {k + 1}", cap, cap * 0.5)
        add("EMERGENCY_STATION", did, f"{u.get('troop', 'Garrison')} Post {did}", 40, 0)

    # ---- 6. inventories -----------------------------------------------------
    m = u["stock"]
    resources = []
    stock_rules = {
        "WAREHOUSE": {"FOOD": (6000, 18000), "WATER": (8000, 25000), "MEDICAL_KITS": (120, 400),
                      "MEDICINES": (400, 1500), "ODM_GAS": (40, 160), "RESCUE_EQUIPMENT": (10, 40)},
        "HOSPITAL": {"WATER": (500, 2000), "MEDICAL_KITS": (40, 150), "MEDICINES": (300, 1200), "ODM_GAS": (10, 40)},
        "MEDICAL_CENTRE": {"MEDICAL_KITS": (20, 60), "MEDICINES": (100, 400)},
        "SHELTER": {"FOOD": (200, 900), "WATER": (300, 1500)},
        "EMERGENCY_STATION": {"RESCUE_EQUIPMENT": (10, 30), "MEDICAL_KITS": (10, 40), "ODM_GAS": (5, 20)},
    }
    k = 0
    for f in facilities:
        for res, (lo, hi) in stock_rules[f["facility_type"]].items():
            k += 1
            resources.append({
                "inventory_id": f"INV-{k:04d}", "facility_id": f["facility_id"], "resource_type": res,
                "quantity_available": int(rng.integers(lo, hi) * m), "quantity_reserved": 0,
                "unit": C.RESOURCE_UNITS[res],
            })

    # ---- 7. heroes ---------------------------------------------------------
    heroes = []
    stations = [f for f in facilities if f["facility_type"] == "EMERGENCY_STATION"]
    for h, (name, caps, speed, restr) in enumerate(HEROES[uid]):
        st = stations[h % len(stations)]
        heroes.append({
            "hero_id": f"{uid[:3]}-H{h + 1}", "hero_name": name, "capabilities": caps,
            "max_speed_kmh": speed, "availability": "AVAILABLE", "deployment_range_km": 6.0,
            "active_assignment_id": "", "operational_restrictions": restr,
            "geometry": Point(st["geometry"].x + 40, st["geometry"].y + 40),
        })

    return {"universe": u, "boundary": boundary, "river": river, "nodes": nodes, "roads": roads,
            "districts": districts, "cells": pop_cells, "facilities": facilities,
            "resources": resources, "heroes": heroes}


PORTALS = [
    # Canal ferries and gate roads between the districts (refugees went by boat in the anime)
    ("P-01", "STOHESS", "TROST", 4000, 25),
    ("P-02", "STOHESS", "SHIGANSHINA", 3000, 30),
    ("P-03", "KARANES", "SHIGANSHINA", 3000, 35),
    ("P-04", "KARANES", "TROST", 2500, 30),
    ("P-05", "TROST", "SHIGANSHINA", 1500, 40),
    ("P-06", "STOHESS", "KARANES", 3500, 20),
]


# ---------------------------------------------------------------------------
# export
# ---------------------------------------------------------------------------
def _fc(items, props_skip=("geometry",)):
    feats = []
    for it in items:
        props = {k: v for k, v in it.items() if k not in props_skip and k not in ("density", "vrange")}
        feats.append({"type": "Feature", "properties": props, "geometry": geo_mapping(it["geometry"])})
    return {"type": "FeatureCollection", "features": feats}


def export_universe(world: dict, out: Path) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    u = world["universe"]
    uid = u["id"]
    for coll in ("roads", "districts", "cells", "facilities", "heroes"):
        for it in world[coll]:
            it["universe_id"] = uid
    for d in world["districts"]:
        d.update(threat_level=0.0, operational_status="STABLE")

    def dump(name, obj):
        (out / name).write_text(json.dumps(obj, separators=(",", ":")))

    dump("city_boundary.geojson", _fc([{"name": u["name"], "universe_id": uid, "geometry": world["boundary"]}]))
    dump("river.geojson", _fc([{"name": "District Canal", "geometry": world["river"]}]))
    dump("districts.geojson", _fc(world["districts"]))
    dump("roads.geojson", _fc(world["roads"]))
    dump("population_grids.geojson", _fc(world["cells"]))
    dump("facilities.geojson", _fc(world["facilities"]))
    dump("nodes.json", {nid: list(xy_to_lonlat(*p)) for nid, p in world["nodes"].items()})

    with open(out / "facilities.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["facility_id", "facility_name", "facility_type", "district_id", "universe_id", "node_id",
                    "latitude", "longitude", "capacity", "current_occupancy", "operational_status", "damage_level"])
        for f in world["facilities"]:
            lon, lat = xy_to_lonlat(f["geometry"].x, f["geometry"].y)
            w.writerow([f["facility_id"], f["facility_name"], f["facility_type"], f["district_id"], uid, f["node_id"],
                        round(lat, 6), round(lon, 6), f["capacity"], f["current_occupancy"], "OPERATIONAL", 0.0])
    now = "2026-12-19T00:00:00Z"
    with open(out / "resources.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["inventory_id", "facility_id", "universe_id", "resource_type", "quantity_available",
                    "quantity_reserved", "unit", "last_updated"])
        for r in world["resources"]:
            w.writerow([r["inventory_id"], r["facility_id"], uid, r["resource_type"], r["quantity_available"],
                        0, r["unit"], now])
    with open(out / "superheroes.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["hero_id", "hero_name", "universe_id", "latitude", "longitude", "capabilities", "max_speed_kmh",
                    "availability", "deployment_range_km", "active_assignment_id", "operational_restrictions"])
        for h in world["heroes"]:
            lon, lat = xy_to_lonlat(h["geometry"].x, h["geometry"].y)
            w.writerow([h["hero_id"], h["hero_name"], uid, round(lat, 6), round(lon, 6), h["capabilities"],
                        h["max_speed_kmh"], "AVAILABLE", h["deployment_range_km"], "", h["operational_restrictions"]])
    return {"roads": len(world["roads"]), "districts": len(world["districts"]),
            "population_cells": len(world["cells"]), "facilities": len(world["facilities"]),
            "inventory_rows": len(world["resources"]), "heroes": len(world["heroes"]),
            "population": sum(c["population"] for c in world["cells"]),
            "bounds_lonlat": [round(v, 6) for v in (*xy_to_lonlat(*world["boundary"].bounds[:2]),
                                                     *xy_to_lonlat(*world["boundary"].bounds[2:]))]}


def generate_all(out_dir: Path = C.GENERATED_DIR) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {"dataset_version": "1.0.0", "generation_seed": C.RANDOM_SEED,
                "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "crs": {"storage": C.GEO_CRS, "analysis": C.METRIC_CRS},
                "source_attribution": "Fully synthetic procedural city (no real facilities or people). "
                                      "Attack on Titan names are fan references, not official data.",
                "universes": {}}
    for u in C.UNIVERSES:
        world = build_universe(u)
        manifest["universes"][u["id"]] = {"seed": u["seed"], **export_universe(world, out_dir / u["id"])}
    with open(out_dir / "portals.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["portal_id", "source_universe_id", "destination_universe_id", "capacity_per_transfer",
                    "travel_time_min", "status", "trust_status"])
        for p in PORTALS:
            w.writerow([*p, "OPEN", "VERIFIED"])
    (out_dir / "data_manifest.json").write_text(json.dumps(manifest, indent=2))
    return manifest
