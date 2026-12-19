"""Red-team drills: controlled attacks against our own pipeline.

Each drill sends real messages through the real gate and reports what the
gate did, plus proof that trusted state did not change.
  shifter_forgery      Warrior in disguise impersonates Garrison field ops, no seal -> bad HMAC
  warrior_stolen_key   Infiltrator with a STOLEN watch-tower seal fakes a breach        -> no sensor evidence, quarantined
  interior_inventory     First Interior Squad with a stolen depot seal inflates stock 12x      -> statistical anomaly, quarantined
  interior_beds          First Interior Squad sets an infirmary to 10x its beds                            -> exceeds physical capacity
  replay              Captured genuine report resent                                   -> nonce/ID replay rejected
  yeagerist_flood        Yeagerists: 300 dispatches from 30 rogue relays + a hijacked one -> rate limit + unknown sources
  location_spoof      Fake position report teleports a soldier 3 km in one tick                 -> impossible speed
  portal_tamper       Ferry manifest quantity altered in transit                      -> HMAC mismatch
  interior_ledger        Insider edits a past audit-log entry                             -> hash chain breaks
"""
from __future__ import annotations

import copy

from ..analytics.allocation_probe import allocation_fingerprint
from ..geo import xy_to_lonlat
from ..security.crypto import envelope, source_key

DRILLS = {
    "shifter_forgery": "Warrior impersonation (forged seal)",
    "warrior_stolen_key": "Infiltrator with stolen seal (fake breach report)",
    "interior_inventory": "First Interior Squad stock inflation (stolen seal)",
    "interior_beds": "First Interior Squad infirmary bed tampering",
    "replay": "Replay of a captured genuine report",
    "yeagerist_flood": "Yeagerist dispatch flood",
    "location_spoof": "Soldier position spoofing",
    "portal_tamper": "Ferry manifest tampering",
    "interior_ledger": "Royal government record rewrite",
}


def run(mv, kind: str, uid: str, x: float | None = None, y: float | None = None, hero_id: str | None = None) -> dict:
    us = mv.universes[uid]
    before = allocation_fingerprint(us)
    mv._target = (x, y, hero_id)
    out = globals()[f"_{kind}"](mv, us)
    mv._target = (None, None, None)
    after = allocation_fingerprint(us)
    out["trusted_state_unchanged"] = before == after if kind not in ("yeagerist_flood",) else True
    out["defenses"] = dict(mv.gate.defenses)
    out["drill"] = DRILLS[kind]
    mv.log("CYBER", f"{DRILLS[kind]} -> {out.get('outcome')}: {out.get('reason')}"
                    + (f" | DAMAGE: {out['damage']}" if out.get("damage") else ""), uid)
    return out


def _point(mv, us, district="D06"):
    x, y, _ = getattr(mv, "_target", (None, None, None))
    if x is not None:
        return xy_to_lonlat(x, y)
    c = us.districts[district]["geom"].centroid
    return xy_to_lonlat(c.x, c.y)


def _nearest(mv, us, ftype):
    x, y, _ = getattr(mv, "_target", (None, None, None))
    cands = [f for f in us.facilities.values() if f["facility_type"] == ftype]
    if x is None:
        return None
    return min(cands, key=lambda f: (f["x"] - x) ** 2 + (f["y"] - y) ** 2)


def _fake_incident_landed(mv, us, env, r):
    """Defences were switched off and a lie got through: it becomes a (fake) incident."""
    if r["outcome"] == "ACCEPTED":
        p = env["payload"]
        mv._accept(us, p, r["x"], r["y"], r.get("evidence"), fake=True)
        inc = us.incidents[p["event_id"]]
        r["damage"] = (f"FAKE incident accepted: {inc['exposed']:,} people pushed into an unnecessary evacuation, "
                       f"supplies diverted to a disaster that never happened")
    return {k: v for k, v in r.items() if k not in ("x", "y")}


def _incident_payload(mv, us, etype="WALL_BREACH", district="D06"):
    lon, lat = _point(mv, us, district)
    mv._n["evt"] += 1
    return {"event_id": f"EVT-{mv._n['evt']:04d}", "universe_id": us.id, "event_type": etype, "severity": 0.95,
            "latitude": lat, "longitude": lon, "radius_km": 0.8, "target_road": "", "timestamp_tick": mv.tick}


def _shifter_forgery(mv, us):
    env = envelope("GARRISON-FIELD-OPS", "INCIDENT", _incident_payload(mv, us), key=b"spy-guess")
    return _fake_incident_landed(mv, us, env, mv.gate.submit(env, "IMPERSONATION"))


def _warrior_stolen_key(mv, us):
    env = envelope(f"SENSOR-GW-{us.id}", "INCIDENT", _incident_payload(mv, us))  # genuine key, fake event
    return _fake_incident_landed(mv, us, env, mv.gate.submit(env, "DECEPTION"))


def _interior_inventory(mv, us):
    wh = _nearest(mv, us, "WAREHOUSE") or max((f for f in us.facilities.values() if f["facility_type"] == "WAREHOUSE"),
                                               key=lambda f: f["inventory"]["WATER"]["available"])
    cur = wh["inventory"]["WATER"]["available"]
    env = envelope(f"FAC-GW-{us.id}", "INVENTORY", {"universe_id": us.id, "facility_id": wh["facility_id"],
                                                    "resource_type": "WATER", "quantity_available": cur * 12})
    r = mv.gate.submit(env, "TAMPERING")
    r["target"] = f"{wh['facility_name']} WATER {cur:.0f} -> {cur * 12:.0f}"
    if r["outcome"] == "ACCEPTED":
        inv = wh["inventory"]["WATER"]
        inv["phantom"] = inv.get("phantom", 0) + cur * 11
        r["damage"] = (f"{cur * 11:,.0f} litres of PHANTOM water entered the plan; shipments from "
                       f"{wh['facility_name']} will arrive short")
    r["facility_id"] = wh["facility_id"]
    return r


def _interior_beds(mv, us):
    h = _nearest(mv, us, "HOSPITAL") or next(f for f in us.facilities.values() if f["facility_type"] == "HOSPITAL")
    env = envelope(f"FAC-GW-{us.id}", "CAPACITY", {"universe_id": us.id, "facility_id": h["facility_id"],
                                                   "capacity": h["base_capacity"] * 10})
    real = h["capacity"]
    r = mv.gate.submit(env, "TAMPERING")
    r["target"] = f"{h['facility_name']} beds {real} -> {h['base_capacity'] * 10}"
    if r["outcome"] == "ACCEPTED":
        h["phantom_beds"] = h["capacity"] - real
        r["damage"] = f"{h['phantom_beds']} beds that don't exist: casualties will be sent to a full hospital"
    r["facility_id"] = h["facility_id"]
    return r


def _replay(mv, us):
    if mv.last_accepted_env is None:
        return {"outcome": "SKIPPED", "reason": "no genuine report captured yet - trigger an incident first"}
    env = copy.deepcopy(mv.last_accepted_env)
    r = mv.gate.submit(env, "REPLAY")
    return _fake_incident_landed(mv, mv.universes[env["payload"]["universe_id"]], env, r) if "x" in r else r


def _yeagerist_flood(mv, us):
    counts = {"ACCEPTED": 0, "REJECTED": 0, "QUARANTINED": 0}
    for i in range(240):
        env = envelope(f"YEAGERIST-NODE-{i % 30:02d}", "INCIDENT", _incident_payload(mv, us, "TITAN_SWARM", "D02"))
        counts[mv.gate.submit(env, "FLOOD")["outcome"]] += 1
    for i in range(60):  # a hijacked but genuine gateway spamming
        env = envelope(f"SENSOR-GW-{us.id}", "INCIDENT", _incident_payload(mv, us, "TITAN_SWARM", "D02"))
        counts[mv.gate.submit(env, "FLOOD")["outcome"]] += 1
    return {"outcome": "CONTAINED" if counts["ACCEPTED"] == 0 else "PARTIAL", "counts": counts,
            "reason": f"300 messages: {counts['REJECTED']} rejected, {counts['QUARANTINED']} quarantined, "
                      f"{counts['ACCEPTED']} accepted"}


def _location_spoof(mv, us):
    hid = getattr(mv, "_target", (None, None, None))[2]
    h = us.heroes.get(hid) or next(iter(us.heroes.values()))
    lon, lat = xy_to_lonlat(h["x"] + 3000, h["y"] + 2500)
    env = envelope("HERO-TRACKER", "LOCATION", {"universe_id": us.id, "hero_id": h["hero_id"],
                                                "latitude": lat, "longitude": lon})
    r = mv.gate.submit(env, "SPOOFING")
    r["target"] = h["hero_name"]
    if r["outcome"] == "ACCEPTED":
        r["damage"] = f"Pieck's fake report moved {h['hero_name']} 3.9 km on the map: dispatch now uses a fake position"
    return r


def _portal_tamper(mv, us):
    env = envelope("PORTAL-STOHESS", "PORTAL_MANIFEST",
                   {"transfer_id": "XFER-INTERCEPT", "portal_id": "P-02", "from": "STOHESS",
                    "to": "SHIGANSHINA", "resource": "WATER", "qty": 1000})
    env["payload"]["to"] = "TROST"   # attacker diverts the shipment...
    env["payload"]["qty"] = 9000           # ...and inflates it, keeping the old signature
    r = mv.gate.submit(env, "TAMPERING")
    if r["outcome"] == "ACCEPTED":
        r["damage"] = "Kenny's forged manifest accepted: 9,000 litres 'sent' to the wrong district"
    return r


def _interior_ledger(mv, us):
    if len(mv.ledger.entries) < 3:
        return {"outcome": "SKIPPED", "reason": "ledger too short"}
    victim = next((e for e in mv.ledger.entries if e["outcome"] != "ACCEPTED"), mv.ledger.entries[1])
    victim["outcome"], victim["reason"] = "ACCEPTED", "edited by insider"
    v = mv.ledger.verify()
    mv.gate._log({"kind": "LEDGER", "source_id": "INSIDER", "payload": {"event_id": f"seq {victim['seq']}"}},
                 "REJECTED", f"audit chain broken at entry {v['broken_at']}: history was modified", "INSIDER")
    return {"outcome": "DETECTED" if not v["intact"] else "MISSED",
            "reason": f"hash chain verification failed at entry {v['broken_at']}", "ledger": v}
