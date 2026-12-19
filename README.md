# Attack on Titan // Humanity's Last Stand

Genuinly speaking it was just a cheap copy of 2 ideas, of my earlier hackathon project and AOT, nevertheless just gave a try.
An Attack on Titan version of the **Operation Doomsday "Last Sanctuary"** prototype (Problem Statement 02, RVCE Accelerate).
The titans have breached the Walls. Four troops defend four walled districts of Paradis. They find the safe zones,
evacuate civilians, and share limited food, water, medicine and ODM gas **efficiently and fairly**, both inside each
district and **between districts**.

It uses the same engine as the Avengers version (`../nexus-city`). The difference is the theme: every character,
place, villain and visual is Attack on Titan.

| Domain | What actually runs |
|---|---|
| **Big Data / Analytics** (Hange's research squad) | 1,199 watch-posts stream 5 metrics per tick into **DuckDB**. A **3.74 M-row Parquet history** covering 7 days gives each post an hour-of-day baseline. Live z-scores feed **DBSCAN** hotspot detection, **EWMA** depletion forecasts, **weighted max-min allocation** and **Jain's fairness index**. |
| **Cybersecurity** (Military Police counter-intelligence) | Every report passes a **9-step gate**: schema, rate limit and circuit breaker, source registry, **HMAC-SHA256** "seals", clock skew, **nonce replay**, authorisation, bounds, and **plausibility from the Big Data layer**. There is also a hash-chained **record book** (audit ledger), and **RBAC** for Erwin, Pixis and a cadet clerk. Shifter spies, the First Interior Squad, Kenny and the Yeagerists attack the real gate. |

---

## Run it

```bash
cd backend
python -m venv .venv && .venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python scripts/generate_world.py      # ~10 s: 4 walled districts + 3.74M-row Parquet history (seed 42)
python scripts/validate_dataset.py    # 13,189 checks
python -m pytest -q                   # 20 tests incl. the Battle of Trost story and Zero Hour
uvicorn app.main:app --port 8000
```
Open **http://localhost:8000** in Chrome or Edge (WebGL) and press **▶ Story mode**.

## The four districts and their troops

| District | Wall | Troop | Soldiers (figurines in the 3D city) |
|---|---|---|---|
| **Shiganshina** | Maria (outermost, poorest stock) | **Survey Corps** | Levi Ackerman, Mikasa Ackerman, Eren Yeager (Attack Titan), Armin Arlert, Hange Zoë |
| **Trost** | Rose (south) | **104th Cadet Corps** | Jean Kirstein, Sasha Blouse, Connie Springer, Historia Reiss, Ymir (Jaw Titan) |
| **Karanes** | Rose (east) | **Garrison Regiment** | Hannes, Rico Brzenska, Ian Dietrich, Mitabi Jarnach |
| **Stohess** | Sina (innermost, richest stock) | **Military Police Brigade** | Nile Dok, Marlo Freudenberg, Hitch Dreyse, Boris Feulner |

Each district has six quarters: the Outer Gate Quarter, Market Square, Forge Row, Canal Docks, the Chapel Infirmary Ward and the Orchard Commons. It is ringed by a 50 m Wall with cannons, an **outer gate** (north, facing titan land) and an **inner gate** (south). Districts send refugees and supplies to each other by **canal ferry**, the way boats carried Wall Maria's refugees inward.

## Command roles

| Role | Character | Can do |
|---|---|---|
| Commander (director) | **Erwin Smith** | Approves supplies, soldier dispatch and ferries |
| Evacuation commander | **Dot Pixis** (Garrison) | Approves evacuations only (RBAC) |
| Analytics | **Hange Zoë** | Runs the Big Data layer |
| Counter-intelligence | **Nile Dok** (Military Police) | Runs the 9-step gate |
| Read-only | Cadet clerk | Can look, gets a 403 on Approve |

## Titan Mode (be the enemy)

**Titans (physical attacks)**

| Attack | Titan | What happens |
|---|---|---|
| COLOSSAL KICK | Colossal Titan (Bertholdt) | Wall breach. The 60 m titan looms in steam and pure titans pour in |
| ARMORED GATE RAM | Armored Titan (Reiner) | The inner gate or a canal lock is smashed |
| PURE TITAN HORDE | Pure titans and abnormals | A swarm of titans walks the streets |
| FEMALE TITAN RAMPAGE | Female Titan (Annie) | Buildings and bridges collapse |
| BEAST ROCK BARRAGE | Beast Titan (Zeke) | Boulders rain down and flare towers, lamps and gas lines go dark |

**Spies and sabotage (cyber attacks)**: a Warrior in disguise forging a seal, Reiner the infiltrator with a stolen seal, the First Interior Squad inflating granary stock or infirmary beds, Rod Reiss's loyalists rewriting the record book, a Yeagerist dispatch flood, Pieck faking a soldier's position, a Marleyan spy replaying an alert, and Kenny the Ripper hijacking a ferry manifest. The **Defences** tab lets you switch each defence off to see the damage it prevents.

## Mission Mode and Zero Hour

These work exactly as in the original. Use the tabs **How we hold**, **Erwin**, **Pixis + routes**, **Troops** (ride along with any soldier on their ODM gear), **Hange** and **Spies**. **⚡ Zero Hour** collapses a refugee shelter. Triage sends the wounded to infirmaries by **medic cart** and re-shelters the healthy by **supply wagon**, and each driver gets a signed order.

## The 3-minute demo: the Battle of Trost

| Tick | Event |
|---|---|
| 2 | The **Colossal Titan** kicks a hole in the Wall at Trost's Outer Gate Quarter. Pixis's evacuation starts. |
| 7 | A bridge collapses under an evacuation route, and the convoys are rerouted. |
| 10 | The **First Interior Squad** uses a stolen depot seal to inflate granary stock 12x. It is quarantined. |
| 12 | A **Warrior infiltrator** files a validly sealed fake breach report. No watch-post confirms it, so it is rejected. |
| 16 | A **pure titan horde** floods Forge Row, and the **Beast Titan** hits Shiganshina. Canal ferries move people and supplies. |
| 24 | The **Yeagerists** flood the relay with 300 dispatches. The rate limit and de-duplication contain it. |

## 3D look and the pixel switch

The city is real 3D (three.js) and runs on the backend's GIS data:
- red-roofed timber houses and church towers
- the Wall with its gates and cannons, and the forest beyond it
- titans built from simple shapes that walk and steam
- small soldier figurines in their troop's cloak colour that swing on ODM wires when dispatched

Tick **pixel** in the top bar to render the same scene at low resolution with hard pixel edges, for a retro look.

## Lore

[`docs/attack_titan_lore.md`](docs/attack_titan_lore.md) summarises the Attack Titan fan-wiki page: its abilities, its holders (Kruger, Grisha, Eren) and its battles. It also explains how Eren's role in the simulation uses those notes.

## Honest limits
* This is a fan project. Attack on Titan names are references, and soldier capability values are illustrative, not canon.
* The street network is procedural (a jittered grid with a canal and 3 bridges). The towns are original and synthetic.
* Titans and soldiers are drawn 2-4x life size so they can be seen from the sky.
* Allocation is a transparent greedy plus fair-split heuristic. It is not proven optimal. All rates are assumptions in `backend/app/config.py`.
* The UI holds dev role tokens so judges can switch roles. Set real tokens via `.env` (`PARADIS_TOKEN_*`) for any non-demo use.

## Story mode: the pixel-art game (`/game`)

Open **http://localhost:8000/game** (or click **🎮 story game** in the command centre's top bar).
You can also double-click `frontend/game/index.html`; it runs without the server.

- **Pick a side.** *Humanity*: choose one of the four troops (Survey Corps, 104th Cadet Corps,
  Garrison, Military Police), then a character with their real anime position and a perk.
  *The Titans*: choose Colossal, Armored, Female, Beast, Cart or Jaw.
- **Ranks.** Soldiers climb Trainee → Soldier → Squad Leader → Captain → Section Commander →
  Commander → Commander-in-Chief. Titans climb from Warrior Candidate to Hero of Marley.
  Every cleared chapter is a promotion.
- **Upgrades.** After each chapter you choose 1 of 3 weapon upgrades, then 1 of 3 character upgrades.
- **Storyboard.** Each chapter opens with three comic panels, then the map of the Walls
  (Maria, Rose, Sina, with their districts) shows where you are.
- **Seven chapters:** Fall of Shiganshina, Battle of Trost, Sealing the Gate, Forest of Giant Trees,
  Clash in Stohess, Night at Utgard Castle, Return to Shiganshina. Soldier and titan objectives differ.

Controls, soldier: A/D move, W or Space jump, **hold left mouse** to fire the anchor where you click
(a wall, tree or titan), hold Space to reel in, Shift for a gas boost, J or right-click to slash
(only the nape kills), R new blades, F flare, K thunder spear. The SUPPLY building refills gas and blades.
Controls, titan: A/D walk, W jump, J or left-click swipe, K or right-click special. Progress saves in the browser.
