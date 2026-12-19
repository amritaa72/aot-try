"""End-to-end: the Battle of Trost demo story, deterministic."""
from app.sim.engine import Multiverse


def test_operation_trost_defence():
    mv = Multiverse()
    mv.start_scenario()
    for _ in range(34):
        mv.step()
    us = mv.universes["TROST"]
    kinds = [f["kind"] for f in mv.feed]
    texts = " ".join(f["text"] for f in mv.feed)
    # Event 1 + 4: genuine incidents accepted with real spatial impact
    accepted = [i for i in us.incidents.values()]
    assert len(accepted) >= 3 and all(i["exposed"] >= 0 for i in accepted)
    assert any(i["event_type"] == "WALL_BREACH" and i["exposed"] > 1000 for i in accepted)
    # Event 2: collapse accepted and committed movements rerouted or reported
    assert any(i["event_type"] == "STRUCTURE_COLLAPSE" for i in accepted)
    assert "REROUTE" in kinds
    # Event 3: tamper quarantined; fake breach never became an incident
    assert any(e["threat"] == "TAMPERING" and e["outcome"] == "QUARANTINED" for e in mv.gate.security_events)
    assert any(e["threat"] == "DECEPTION" and e["outcome"] == "REJECTED" for e in mv.gate.security_events)
    # Event 5: soldiers dispatched, never double-assigned
    missions = [m for u in mv.universes.values() for m in u.hero_missions.values() if m["status"] != "COMPLETED"]
    assert len({m["hero_id"] for m in missions}) == len(missions)
    assert "TROOPS" in kinds
    # districts: refugees or relief crossed by canal ferry
    assert "FERRY" in kinds
    # Yeagerist flood contained: every rogue relay rejected; the hijacked genuine relay gets at most
    # its rate-limit burst through before the circuit breaker trips (and those merge as duplicates)
    import re
    from app import config as C
    m = re.search(r"300 messages: (\d+) rejected, (\d+) quarantined, (\d+) accepted", texts)
    assert m and int(m.group(1)) >= 240 and int(m.group(3)) <= C.RATE_LIMIT_BURST
    # invariants
    for u in mv.universes.values():
        for f in u.facilities.values():
            for r, v in f["inventory"].items():
                assert v["available"] >= -1e-6, (u.id, f["facility_id"], r)
                assert v["reserved"] >= -1e-6
        assert all(c["population"] >= 0 for c in u.cells.values())
    assert mv.ledger.verify()["intact"]
