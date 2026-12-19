"""Central configuration for the Paradis Defence Command ("Humanity's Last Stand").

Every number here is a SIMULATION ASSUMPTION, not an official emergency
standard or official Attack on Titan statistic. They are kept in one place so the
demo can explain and change them.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
GENERATED_DIR = DATA_DIR / "generated"
HISTORY_DIR = DATA_DIR / "history"
FRONTEND_DIR = ROOT.parent / "frontend"

RANDOM_SEED = 42

# ---------------------------------------------------------------------------
# Geography. Cities are built in a projected metric CRS (UTM 18N, the zone
# that covers New York) so buffers and distances are in real metres, then
# exported to WGS84 lon/lat for GeoJSON and the map.
# ---------------------------------------------------------------------------
METRIC_CRS = "EPSG:32618"
GEO_CRS = "EPSG:4326"
ANCHOR_E = 584_000.0  # south-west corner of the simulation box, roughly Brooklyn
ANCHOR_N = 4_501_000.0
GRID_N = 21            # street intersections per side
GRID_SPACING_M = 180.0 # block size -> ~3.6 km city
RIVER_ROW = 12         # river runs between intersection rows 12 and 13
BRIDGE_COLS = (4, 10, 16)
CELL_N = 16            # population grid squares per side (split by district borders)

# ---------------------------------------------------------------------------
# The four walled districts of Paradis. In the source engine these were
# "universes"; here each one is a district town that bulges out from the Walls,
# guarded by one of the four troops. Stock multipliers make the inner,
# richer districts able to help the outer ones, so fairness BETWEEN districts
# matters. District names are from Attack on Titan; the towns are original.
# ---------------------------------------------------------------------------
UNIVERSES = [
    {
        "id": "TROST", "name": "Trost District (Wall Rose, south)",
        "tagline": "Held by the 104th Cadet Corps - the town the Colossal Titan kicked open",
        "troop": "104th Cadet Corps",
        "seed": 42, "stock": 0.85, "pop_scale": 1.05, "color": "#c0392b",
    },
    {
        "id": "STOHESS", "name": "Stohess District (Wall Sina, east)",
        "tagline": "Held by the Military Police Brigade - rich granaries inside the innermost wall",
        "troop": "Military Police Brigade",
        "seed": 7, "stock": 1.7, "pop_scale": 0.95, "color": "#2e86c1",
    },
    {
        "id": "KARANES", "name": "Karanes District (Wall Rose, east)",
        "tagline": "Held by the Garrison Regiment - the wall-top cannons never sleep",
        "troop": "Garrison Regiment",
        "seed": 838, "stock": 1.25, "pop_scale": 0.9, "color": "#b7950b",
    },
    {
        "id": "SHIGANSHINA", "name": "Shiganshina District (Wall Maria, south)",
        "tagline": "Held by the Survey Corps - the outermost town, already running dry",
        "troop": "Survey Corps",
        "seed": 65, "stock": 0.45, "pop_scale": 1.0, "color": "#27ae60",
    },
]
UNIVERSE_IDS = [u["id"] for u in UNIVERSES]

DISTRICTS = [
    # id, name, people per km2, vulnerable share range, (seed x, seed y) in grid units
    ("D01", "Outer Gate Quarter", 14000, (0.22, 0.32), (4.0, 16.5)),
    ("D02", "Market Square", 10000, (0.12, 0.18), (11.0, 16.0)),
    ("D03", "Forge Row", 3000, (0.10, 0.16), (17.0, 17.0)),
    ("D04", "Canal Docks", 6000, (0.18, 0.26), (10.0, 11.0)),
    ("D05", "Chapel Infirmary Ward", 7500, (0.25, 0.35), (4.5, 5.0)),
    ("D06", "Orchard Commons", 9000, (0.20, 0.30), (15.5, 4.5)),
]

# Facilities per district: (hospitals, shelters, warehouses, medical centres)
FACILITY_PLAN = {
    "D01": (2, 3, 2, 0), "D02": (1, 2, 1, 0), "D03": (1, 1, 4, 0),
    "D04": (1, 2, 2, 0), "D05": (4, 1, 1, 2), "D06": (1, 6, 2, 0),
}

RESOURCE_UNITS = {
    "FOOD": "ration_packs", "WATER": "litres", "MEDICAL_KITS": "kits",
    "MEDICINES": "doses", "ODM_GAS": "gas_canisters", "RESCUE_EQUIPMENT": "kits",
}

# Demand per sheltered person per day (prototype assumption, configurable).
DEMAND_PER_PERSON_DAY = {"WATER": 3.0, "FOOD": 2.0, "MEDICAL_KITS": 0.1, "MEDICINES": 0.3}
# Hospital patients need more medical supply.
DEMAND_PER_PATIENT_DAY = {"WATER": 6.0, "FOOD": 2.0, "MEDICAL_KITS": 1.0, "MEDICINES": 4.0}
PLANNING_HORIZON_DAYS = 3.0
CASUALTY_RATE = 0.03        # share of exposed people needing a hospital, scaled by severity
EVACUATE_INTENSITY = 0.30   # cells above this hazard intensity must be evacuated
VULNERABLE_WEIGHT = 2.0     # extra priority for vulnerable residents

# Route cost: risk-inflated travel time, dimensionless: tt/TT_REF * (1 + BETA*risk)
ROUTE_RISK_BETA = 4.0
DAMAGED_SPEED_FACTOR = 0.4

# Simulation clock
TICK_SECONDS = float(os.environ.get("PARADIS_TICK_SECONDS", "1.0"))
SIM_MINUTES_PER_TICK = 5
AUTO_EVENT_PROB = 0.06      # per universe per tick in auto mode

EVENT_TYPES = {
    # type: (default radius km, default severity, Attack on Titan reference)
    "WALL_BREACH": (0.55, 0.85, "A hole kicked through the Wall, like the Colossal Titan at Shiganshina and Trost (Season 1)"),
    "TITAN_SWARM": (0.7, 0.8, "A horde of pure titans pours into the streets, like the Battle of Trost"),
    "STRUCTURE_COLLAPSE": (0.25, 0.9, "Buildings and bridges crushed in a shifter fight, like the Female Titan in Stohess"),
    "SIGNAL_BLACKOUT": (0.8, 0.6, "Flare towers, lamps and ODM gas lines knocked out, like the Beast Titan's rock barrage"),
    "GATE_FAILURE": (0.35, 0.7, "An inner gate or canal lock smashed mid-transfer, like the Armored Titan's charge"),
}

# Which hero capabilities each event calls for.
EVENT_NEEDS = {
    "WALL_BREACH": ["TITAN_SHIFTER", "TITAN_SLAYING", "URBAN_RESCUE"],
    "TITAN_SWARM": ["TITAN_SLAYING", "ODM_MANEUVER", "CROWD_CONTROL"],
    "STRUCTURE_COLLAPSE": ["HEAVY_RESCUE", "URBAN_RESCUE"],
    "SIGNAL_BLACKOUT": ["RESUPPLY", "ODM_MANEUVER"],
    "GATE_FAILURE": ["TITAN_SHIFTER"],
}

# ---------------------------------------------------------------------------
# Security. Dev defaults are deterministic so the demo is repeatable; set the
# env vars in any real deployment.
# ---------------------------------------------------------------------------
MASTER_SECRET = os.environ.get("PARADIS_MASTER_SECRET", "dev-only-paradis-master-secret-change-me")
AUDIT_SECRET = os.environ.get("PARADIS_AUDIT_SECRET", "dev-only-audit-ledger-secret")
MAX_CLOCK_SKEW_S = 120
RATE_LIMIT_PER_S = 4.0
RATE_LIMIT_BURST = 8
CORROBORATION_TICKS = 3     # how long a signed-but-unconfirmed report may wait for sensor evidence
INVENTORY_SIGMA_LIMIT = 6.0
SUSPEND_TICKS = 12          # circuit-breaker suspension of a flooding source

ROLE_TOKENS = {
    os.environ.get("PARADIS_TOKEN_DIRECTOR", "erwin-commander-token"): "DIRECTOR",   # Commander Erwin Smith
    os.environ.get("PARADIS_TOKEN_FIELD", "pixis-field-token"): "FIELD_COMMANDER",  # Commander Dot Pixis
    os.environ.get("PARADIS_TOKEN_ANALYST", "cadet-analyst-token"): "ANALYST",   # cadet clerk, read-only
}

TRAPPED_RATE = 0.01  # share of exposed people trapped (needs a rescue-capable hero), scaled by severity

# ---------------------------------------------------------------------------
# Villain arsenal for ATTACK MODE. Physical attacks and cyber attacks live in
# one arsenal because in this crisis both hit the same mission.
# ---------------------------------------------------------------------------
ARSENAL = {
    # physical: the titans
    "COLOSSAL_KICK": {"kind": "PHYSICAL", "event_type": "WALL_BREACH", "villain": "Colossal Titan",
                      "desc": "The 60-metre Colossal Titan appears in a flash of lightning and kicks a hole in the Wall (Bertholdt Hoover)."},
    "ARMORED_GATE_RAM": {"kind": "PHYSICAL", "event_type": "GATE_FAILURE", "villain": "Armored Titan",
                         "desc": "The Armored Titan charges the inner gate and smashes it open mid-evacuation (Reiner Braun)."},
    "PURE_TITAN_HORDE": {"kind": "PHYSICAL", "event_type": "TITAN_SWARM", "villain": "Pure Titan horde",
                         "desc": "Dozens of mindless titans, abnormals among them, stream through the breach looking for people."},
    "FEMALE_TITAN_RAMPAGE": {"kind": "PHYSICAL", "event_type": "STRUCTURE_COLLAPSE", "villain": "Female Titan",
                             "desc": "The Female Titan fights through the streets and buildings come down on the people inside (Annie Leonhart)."},
    "BEAST_ROCK_BARRAGE": {"kind": "PHYSICAL", "event_type": "SIGNAL_BLACKOUT", "villain": "Beast Titan",
                           "desc": "The Beast Titan hurls crushed rock like cannon fire: flare towers, lamps and gas lines go dark (Zeke Yeager)."},
    # cyber: spies, traitors and saboteurs inside the Walls
    "SHIFTER_FORGERY": {"kind": "CYBER", "drill": "shifter_forgery", "villain": "Warrior in disguise",
                        "desc": "A Marleyan Warrior in a soldier's uniform impersonates Garrison field ops with a forged seal."},
    "WARRIOR_INFILTRATOR": {"kind": "CYBER", "drill": "warrior_stolen_key", "villain": "Reiner Braun (infiltrator)",
                            "desc": "A trusted comrade with a STOLEN watch-tower seal reports a breach that never happened, to trigger a pointless evacuation."},
    "INTERIOR_STOCK": {"kind": "CYBER", "drill": "interior_inventory", "villain": "First Interior Squad",
                       "desc": "The king's secret police inflate a granary's stock 12x so Erwin plans around food that doesn't exist."},
    "INTERIOR_BEDS": {"kind": "CYBER", "drill": "interior_beds", "villain": "First Interior Squad",
                      "desc": "Corrupt officials set an infirmary to 10x its real beds so the wounded get sent to a full ward."},
    "INTERIOR_LEDGER": {"kind": "CYBER", "drill": "interior_ledger", "villain": "Rod Reiss's loyalists",
                        "desc": "The royal government rewrites the record book to erase earlier attacks, the way it rewrote history."},
    "YEAGERIST_FLOOD": {"kind": "CYBER", "drill": "yeagerist_flood", "villain": "Yeagerists",
                        "desc": "Floch's Yeagerists flood the message relay with 300 forged dispatches."},
    "PIECK_SPOOF": {"kind": "CYBER", "drill": "location_spoof", "villain": "Pieck (Cart Titan)",
                    "desc": "Pieck, disguised behind the lines, fakes a soldier's position report."},
    "MARLEY_REPLAY": {"kind": "CYBER", "drill": "replay", "villain": "Marleyan spy",
                      "desc": "A Marleyan spy re-sends a captured genuine alert to cause a second, fake emergency."},
    "KENNY_HEIST": {"kind": "CYBER", "drill": "portal_tamper", "villain": "Kenny the Ripper",
                    "desc": "Kenny's Anti-Personnel Control Squad intercepts a canal-ferry supply manifest and redirects it."},
}
DEFENSE_LAYERS = {
    "signature": "HMAC signature check (stops forged seals)",
    "replay": "Nonce / duplicate-ID replay protection",
    "rate_limit": "Rate limit + circuit breaker (stops floods)",
    "corroboration": "Sensor corroboration (stops signed lies)",
    "plausibility": "Statistical + physical plausibility (stops stock and bed tampering)",
}
