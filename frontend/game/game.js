// Attack on Titan // Humanity's Last Stand: pixel-art story mode.
// One canvas. The world is drawn into a 384x216 low-res buffer and scaled up with hard pixel edges;
// text is drawn on top in a pixel font. No build step, no external assets: every sprite is drawn in code.
// Fan project: names are Attack on Titan references, all art and level design are original.
"use strict";

/* ================================================================ setup */
const W = 384, H = 216, GROUND = 200;
const cv = document.getElementById("c"), ctx = cv.getContext("2d");
const Q = 3, PX = 1 / Q;  // buffer pixels per world unit; one buffer pixel in world units
const buf = document.createElement("canvas"); buf.width = W * Q; buf.height = H * Q;
const g = buf.getContext("2d");
let S = 3, OX = 0, OY = 0;  // screen pixels per world unit, and screen offset of the buffer
function resize() {
  cv.width = innerWidth; cv.height = innerHeight;
  S = Math.min(innerWidth / W, innerHeight / H);
  OX = Math.floor((innerWidth - W * S) / 2); OY = Math.floor((innerHeight - H * S) / 2);
}
addEventListener("resize", resize); resize();
const FONT = '"Press Start 2P", monospace';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/* ================================================================ input */
const keys = {}, pressed = {};
addEventListener("keydown", (e) => { if (!keys[e.code]) pressed[e.code] = true; keys[e.code] = true; if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault(); });
addEventListener("keyup", (e) => { keys[e.code] = false; });
const mouse = { x: 0, y: 0, l: false, r: false, lp: false, rp: false };
cv.addEventListener("mousemove", (e) => { mouse.x = (e.clientX - OX) / S; mouse.y = (e.clientY - OY) / S; });
cv.addEventListener("mousedown", (e) => { if (e.button === 0) { mouse.l = mouse.lp = true; } if (e.button === 2) { mouse.r = mouse.rp = true; } ensureAudio(); });
addEventListener("mouseup", (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
cv.addEventListener("contextmenu", (e) => e.preventDefault());
const anyConfirm = () => pressed.Enter || pressed.Space || mouse.lp;

/* ================================================================ sound (tiny synth, no files) */
let AC = null;
function ensureAudio() { if (!AC) try { AC = new AudioContext(); } catch { AC = null; } }
function beep(f = 440, d = 0.08, type = "square", vol = 0.05, slide = 0) {
  if (!AC) return;
  const o = AC.createOscillator(), v = AC.createGain(); o.type = type; o.frequency.value = f;
  if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, f + slide), AC.currentTime + d);
  v.gain.value = vol; v.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + d);
  o.connect(v); v.connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
}
const SFX = { hook: () => beep(900, 0.05, "square", 0.03, -400), slash: () => beep(1400, 0.07, "sawtooth", 0.03, -1100),
  kill: () => { beep(220, 0.25, "triangle", 0.06, -150); beep(110, 0.35, "sine", 0.05) }, hurt: () => beep(160, 0.25, "sawtooth", 0.06, -80),
  ui: () => beep(660, 0.05, "square", 0.03), boom: () => beep(70, 0.4, "sawtooth", 0.08, -40), up: () => { beep(523, 0.1); setTimeout(() => beep(784, 0.15), 110); } };

/* ================================================================ data: the world of the Walls */
// Military positions exactly as the series uses them, lowest to highest.
const RANKS = ["Trainee", "Soldier", "Squad Leader", "Captain", "Section Commander", "Commander", "Commander-in-Chief"];
const TITAN_RANKS = ["Warrior Candidate", "Warrior", "Honorary Marleyan", "Vice-Chief", "Warrior Chief", "Marley's Spear", "Hero of Marley"];

const TROOPS = {
  survey:   { name: "Survey Corps", emblem: "Wings of Freedom", cloak: "#2f6b3a", trim: "#e8e0cc", blurb: "Beyond the Walls. Titan killers and explorers." },
  cadets:   { name: "104th Cadet Corps", emblem: "Crossed Swords", cloak: "#7a5a36", trim: "#d9c7a3", blurb: "Fresh graduates thrown into the Battle of Trost." },
  garrison: { name: "Garrison Regiment", emblem: "Twin Roses", cloak: "#8f2f26", trim: "#f0d0c0", blurb: "They hold the Walls and man the cannons." },
  police:   { name: "Military Police", emblem: "Unicorn", cloak: "#2e6f7a", trim: "#d8e8e8", blurb: "Guardians of the king and the inner Wall." },
};
// pos = position in the anime. Perks change the starting stats.
const CHARS = {
  survey: [
    { n: "Levi Ackerman", pos: "Captain", hair: "#15110e", perk: "Humanity's strongest: faster, double nape damage", s: { speed: 1.25, dmg: 2 } },
    { n: "Mikasa Ackerman", pos: "Soldier", hair: "#15110e", perk: "Ackerman blood: double damage", s: { dmg: 2 } },
    { n: "Eren Yeager", pos: "Soldier", hair: "#4a3020", perk: "Will to fight: +1 heart", s: { hp: 1 } },
    { n: "Armin Arlert", pos: "Soldier", hair: "#e8c766", perk: "Strategist: gas lasts 40% longer", s: { gasUse: 0.6 } },
    { n: "Hange Zoe", pos: "Section Commander", hair: "#5a3a24", perk: "Starts with 3 thunder spears", s: { spears: 3 } },
    { n: "Erwin Smith", pos: "Commander", hair: "#d9b86a", perk: "Leader: +1 heart, signal flares", s: { hp: 1, flares: 2 } },
  ],
  cadets: [
    { n: "Jean Kirstein", pos: "Soldier", hair: "#8a6a46", perk: "Born leader: signal flares", s: { flares: 3 } },
    { n: "Sasha Blouse", pos: "Soldier", hair: "#6b4226", perk: "Hunter's legs: faster", s: { speed: 1.2 } },
    { n: "Connie Springer", pos: "Soldier", hair: "#3a3a3a", perk: "Nimble: hook reaches further", s: { hookLen: 1.25 } },
    { n: "Historia Reiss", pos: "Soldier", hair: "#e8c766", perk: "Kind heart: heal 1 heart after each level", s: { heal: 1 } },
    { n: "Marco Bott", pos: "Soldier", hair: "#2a2018", perk: "Steady: extra blade sets", s: { blades: 2 } },
  ],
  garrison: [
    { n: "Dot Pixis", pos: "Commander", hair: "#cfcfcf", perk: "Commander: +1 heart, flares", s: { hp: 1, flares: 2 } },
    { n: "Hannes", pos: "Captain", hair: "#c9a56a", perk: "Veteran: +1 heart", s: { hp: 1 } },
    { n: "Rico Brzenska", pos: "Squad Leader", hair: "#d8d8d8", perk: "Smoke signals: flares", s: { flares: 3 } },
    { n: "Ian Dietrich", pos: "Squad Leader", hair: "#4a3020", perk: "Elite: tougher blades", s: { dur: 1.5 } },
    { n: "Mitabi Jarnach", pos: "Squad Leader", hair: "#2a2018", perk: "Brawler: more damage", s: { dmg: 1.5 } },
  ],
  police: [
    { n: "Nile Dok", pos: "Commander", hair: "#2a2a2a", perk: "Commander: +1 heart", s: { hp: 1 } },
    { n: "Marlo Freudenberg", pos: "Soldier", hair: "#2a2018", perk: "Idealist: extra blades", s: { blades: 2 } },
    { n: "Hitch Dreyse", pos: "Soldier", hair: "#c9a56a", perk: "Quick: faster", s: { speed: 1.15 } },
    { n: "Boris Feulner", pos: "Soldier", hair: "#5a4030", perk: "Big tanks: more gas", s: { gas: 1.4 } },
  ],
};
// The Nine Titans you can play as (Marley's Warriors).
const TITANS = {
  colossal: { n: "Colossal Titan", who: "Bertholdt Hoover", h: 170, speed: 26, hp: 6, skin: "#a8322a", special: "STEAM BLAST: scald everything nearby", kind: "colossal" },
  armored:  { n: "Armored Titan", who: "Reiner Braun", h: 78, speed: 52, hp: 7, skin: "#d9c7a0", special: "CHARGE: armoured dash that smashes walls", kind: "armored" },
  female:   { n: "Female Titan", who: "Annie Leonhart", h: 72, speed: 64, hp: 5, skin: "#e9c3a6", special: "HARDEN: crystal nape blocks all hits", kind: "female" },
  beast:    { n: "Beast Titan", who: "Zeke Yeager", h: 84, speed: 42, hp: 5, skin: "#6b4a2f", special: "PITCH: throw crushed rock at the mouse", kind: "beast" },
  cart:     { n: "Cart Titan", who: "Pieck Finger", h: 44, speed: 95, hp: 4, skin: "#d9a07c", special: "SPRINT: run on all fours", kind: "cart" },
  jaw:      { n: "Jaw Titan", who: "Porco Galliard", h: 50, speed: 85, hp: 4, skin: "#c98f6a", special: "BITE LEAP: jump forward, jaws first", kind: "jaw" },
};

// Seven chapters, placed on the map of the Walls. Each side has its own objective in every chapter.
const LEVELS = [
  { id: "shig845", name: "The Fall of Shiganshina", year: "Year 845", place: "Shiganshina", map: [192, 194], bg: "city", wall: true,
    soldier: { type: "evacuate", need: 8, allowLost: 7, titans: 7, text: "Get 8 civilians to the boats (left). Titans pour in from the right." },
    titan: { type: "breach", gateHp: 30, text: "Break the outer gate (far right). Garrison cannons will fire on you." } },
  { id: "trost", name: "The Battle of Trost", year: "Year 850", place: "Trost District", map: [182, 176], bg: "city", wall: true,
    soldier: { type: "kill", need: 6, titans: 9, text: "Kill 6 titans. Cut the nape: the back of the neck." },
    titan: { type: "destroy", need: 10, text: "Smash 10 buildings while the cadets swarm you." } },
  { id: "boulder", name: "Sealing the Gate", year: "Year 850", place: "Trost Gate", map: [202, 176], bg: "city", wall: true,
    soldier: { type: "escort", text: "Protect Eren's Attack Titan while he carries the boulder to the gate." },
    titan: { type: "survive", time: 70, text: "Survive 70 seconds against the Garrison's elite squad." } },
  { id: "forest", name: "Forest of Giant Trees", year: "Year 850", place: "57th Expedition", map: [112, 146], bg: "forest", wall: false,
    soldier: { type: "survive", time: 70, boss: "female", text: "The Female Titan is hunting you. Survive 70 seconds. Nape hits stagger her." },
    titan: { type: "defeat", need: 10, text: "Swat 10 scouts out of the trees." } },
  { id: "stohess", name: "Clash in Stohess", year: "Year 850", place: "Stohess District", map: [234, 100], bg: "city", wall: true,
    soldier: { type: "boss", boss: "female", text: "Defeat the Female Titan. Hit her nape when it isn't crystal." },
    titan: { type: "escape", text: "Escape to the Wall (far right) through the Military Police." } },
  { id: "utgard", name: "Night at Utgard Castle", year: "Year 850", place: "Utgard Castle", map: [196, 54], bg: "castle", wall: false, night: true,
    soldier: { type: "survive", time: 80, horde: true, text: "Titans walk at night here. Hold the tower for 80 seconds." },
    titan: { type: "tower", hp: 25, text: "Bring down the castle tower." } },
  { id: "return", name: "Return to Shiganshina", year: "Year 850", place: "Shiganshina", map: [192, 194], bg: "city", wall: true,
    soldier: { type: "boss", boss: "beast", text: "The Beast Titan throws rock like cannon fire. Reach him and cut his nape." },
    titan: { type: "levi", text: "Captain Levi is coming for your nape. Swat him 5 times." } },
];

// Storyboard panels: [scene, caption]. Original wording.
const STORY = {
  soldier: [
    [["wall", "Year 845. For a hundred years the Walls kept humanity safe."], ["colossal", "Then a titan taller than the Wall looked over it."], ["breach", "The gate burst. You have to get people to the boats."]],
    [["cadets", "Year 850. Graduation day for the 104th Cadet Corps."], ["colossal", "The Colossal Titan appears again, this time at Trost."], ["horde", "The vanguard has fallen. Rank and file to the front."]],
    [["eren", "A boy has become a titan. Commander Pixis has a plan."], ["boulder", "Eren must carry a boulder to plug the hole in the gate."], ["horde", "Every soldier in Trost: keep the titans off him."]],
    [["forest", "The 57th Expedition rides beyond the Walls."], ["female", "A titan with intelligence is chasing the formation."], ["forest", "Into the Forest of Giant Trees. The trees are your anchors."]],
    [["city", "Stohess, inside Wall Sina. A cadet named Annie is the suspect."], ["female", "She transforms in the middle of the city."], ["city", "Bring her down before Stohess is flattened."]],
    [["castle", "Titans inside Wall Rose. And they walk at night."], ["horde", "The squad takes shelter in the ruins of Utgard Castle."], ["castle", "Hold until dawn."]],
    [["wall", "Operation to retake Wall Maria. Home, at last."], ["beast", "The Beast Titan waits, with an arm like a catapult."], ["charge", "Dedicate your hearts!"]],
  ],
  titan: [
    [["ship", "Marley sends four children to an island of devils."], ["wall", "Their mission: take back the Founding Titan."], ["colossal", "First, open the Walls."]],
    [["wall", "Five years inside the Walls, hiding in the Cadet Corps."], ["city", "Trost must fall so the Founder shows itself."], ["horde", "Tear the district apart."]],
    [["garrison", "The Garrison's elite squad has spotted you."], ["cannon", "Cannons on the wall-top, blades on every roof."], ["horde", "Last long enough for the others to act."]],
    [["forest", "The Survey Corps rides out. The coordinate is among them."], ["female", "Hunt them through the Forest of Giant Trees."], ["forest", "The scouts hide in the branches. Shake them loose."]],
    [["city", "Stohess. The trap is sprung and the Military Police close in."], ["female", "There is only one way out: over the Wall."], ["wall", "Run."]],
    [["castle", "Utgard Castle. The soldiers inside know too much."], ["night", "Night is on your side."], ["castle", "Bring the tower down."]],
    [["wall", "Shiganshina, again. Marley's Warrior Chief has a plan."], ["levi", "But one man has sworn to cut the Beast's nape."], ["charge", "Humanity's strongest is coming. Stop him."]],
  ],
};

const SOLDIER_WEAPONS = [
  { n: "Ultrahard Steel Blades", d: "+50% blade sharpness", f: (p) => p.durMax = Math.round(p.durMax * 1.5) },
  { n: "Spare Blade Box", d: "+2 blade sets", f: (p) => p.bladesMax += 2 },
  { n: "Advanced Gas Tanks", d: "+40 gas", f: (p) => p.gasMax += 40 },
  { n: "Thunder Spears", d: "+2 explosive spears (K)", f: (p) => p.spearsMax += 2 },
  { n: "Signal Flares", d: "+2 flares (F) freeze titans", f: (p) => p.flaresMax += 2 },
  { n: "Long Anchor Wire", d: "+25% hook range", f: (p) => p.hookLen *= 1.25 },
  { n: "Wide Blades", d: "+40% slash reach", f: (p) => p.reach *= 1.4 },
];
const SOLDIER_TRAITS = [
  { n: "Iron Heart", d: "+1 max heart", f: (p) => p.hpMax += 1 },
  { n: "Agility Training", d: "+15% speed", f: (p) => p.speed *= 1.15 },
  { n: "Ackerman Focus", d: "+1 nape damage", f: (p) => p.dmg += 1 },
  { n: "Light Gas Use", d: "-25% gas use", f: (p) => p.gasUse *= 0.75 },
  { n: "Keen Eye", d: "Bigger nape target", f: (p) => p.napeBonus += 4 },
  { n: "Second Wind", d: "Regain a heart every 4 kills", f: (p) => p.windKills = 4 },
];
const TITAN_WEAPONS = [
  { n: "Hardened Fists", d: "Swipe hits twice as hard", f: (p) => p.dmg *= 2 },
  { n: "Long Reach", d: "+30% swipe reach", f: (p) => p.reach *= 1.3 },
  { n: "Steam Vents", d: "Special recharges 30% faster", f: (p) => p.cdMul *= 0.7 },
  { n: "Crystal Nape", d: "Block 1 nape hit per wave", f: (p) => p.shield += 1 },
  { n: "Rock Barrage", d: "Special also throws rocks", f: (p) => p.rocks += 2 },
];
const TITAN_TRAITS = [
  { n: "Regeneration", d: "Heal a heart every 20 s", f: (p) => p.regen += 1 },
  { n: "Thick Hide", d: "+1 max heart", f: (p) => p.hpMax += 1 },
  { n: "Long Stride", d: "+20% speed", f: (p) => p.speed *= 1.2 },
  { n: "Grown Larger", d: "+12% height", f: (p) => p.h = Math.round(p.h * 1.12) },
];

/* ================================================================ save */
const SAVE_KEY = "aot-last-stand-v1";
let save = null;
function loadSave() { try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { save = null; } }
function writeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} }
loadSave();

function newSoldier(troop, ci) {
  const c = CHARS[troop][ci], s = c.s;
  return { side: "soldier", troop, ci, name: c.n, level: 0, rank: 0, kills: 0, upgrades: [],
    st: { hpMax: 3 + (s.hp || 0), gasMax: Math.round(100 * (s.gas || 1)), bladesMax: 4 + (s.blades || 0), durMax: Math.round(8 * (s.dur || 1)),
      dmg: s.dmg || 1, speed: s.speed || 1, gasUse: s.gasUse || 1, hookLen: 190 * (s.hookLen || 1), reach: 1, spearsMax: s.spears || 0,
      flaresMax: s.flares || 0, napeBonus: 0, heal: s.heal || 0, windKills: 0 } };
}
function newTitan(key) {
  const t = TITANS[key];
  return { side: "titan", tkey: key, name: t.who, level: 0, rank: 0, kills: 0, upgrades: [],
    st: { hpMax: t.hp, h: t.h, speed: t.speed, dmg: 1, reach: 1, cdMul: 1, shield: 0, rocks: key === "beast" ? 3 : 0, regen: 0 } };
}

/* ================================================================ text helpers (drawn crisp on the big canvas) */
const texts = [];
function T(str, x, y, { size = 8, color = "#f3ead6", align = "left", shadow = "#1b1410", max = 0 } = {}) { texts.push({ str, x, y, size, color, align, shadow, max }); }
function wrap(str, maxChars) {
  const out = []; let line = "";
  for (const w of String(str).split(" ")) { if ((line + " " + w).trim().length > maxChars) { out.push(line.trim()); line = w; } else line += " " + w; }
  if (line.trim()) out.push(line.trim()); return out;
}
function TW(str, x, y, maxChars, opts = {}) { const lh = (opts.size || 8) + 4; wrap(str, maxChars).forEach((l, i) => T(l, x, y + i * lh, opts)); return wrap(str, maxChars).length * lh; }
function flushText() {
  ctx.textBaseline = "top";
  for (const t of texts) {
    ctx.font = `${t.size * S / 2.2}px ${FONT}`; ctx.textAlign = t.align;
    const x = OX + t.x * S, y = OY + t.y * S;
    if (t.shadow) { ctx.fillStyle = t.shadow; ctx.fillText(t.str, x + Math.max(1, S / 2), y + Math.max(1, S / 2)); }
    ctx.fillStyle = t.color; ctx.fillText(t.str, x, y);
  }
  texts.length = 0;
}

/* ================================================================ HD pixel drawing helpers
   The world is 384x216 units; it is drawn into a 1152x648 pixel buffer (Q = 3 pixels per unit)
   and scaled up with hard pixel edges. Sprites are built from shapes with 1-2 pixel ink outlines,
   two-tone cel shading and a dithered band where light meets shadow, like hand-made HD pixel art. */
const INK = "#1a1210";
const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x * Q) / Q, Math.round(y * Q) / Q, Math.round(w * Q) / Q, Math.round(h * Q) / Q); };
const patCache = {};
function ditherPat(c, step = 1) {
  const key = c + "|" + step; if (patCache[key]) return patCache[key];
  const pc = document.createElement("canvas"); pc.width = pc.height = step * 2; const x = pc.getContext("2d");
  x.fillStyle = c; x.fillRect(0, 0, 1, 1); x.fillRect(step, step, 1, 1);
  const p = g.createPattern(pc, "repeat"); p.setTransform(new DOMMatrix().scale(1 / Q)); return (patCache[key] = p);
}
function dither(x, y, w, h, c, step = 1) { g.fillStyle = ditherPat(c, step); g.fillRect(x, y, w, h); }
function panelBox(x, y, w, h, fill = "#241b13", edge = "#8a6a46") {
  R(x, y, w, h, "#0d0906"); R(x + 2 * PX, y + 2 * PX, w - 4 * PX, h - 4 * PX, edge); R(x + 3 * PX, y + 3 * PX, w - 6 * PX, h - 6 * PX, "#0d0906");
  R(x + 4 * PX, y + 4 * PX, w - 8 * PX, h - 8 * PX, fill); g.globalAlpha = 0.08; R(x + 4 * PX, y + 4 * PX, w - 8 * PX, 2 * PX, "#ffffff"); g.globalAlpha = 1;
  for (const [cx, cy] of [[x, y], [x + w - 3, y], [x, y + h - 3], [x + w - 3, y + h - 3]]) R(cx + PX, cy + PX, 2 * PX, 2 * PX, edge);  // corner rivets
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * k, 0, 255), gg = clamp(((n >> 8) & 255) * k, 0, 255), b = clamp((n & 255) * k, 0, 255);
  return "#" + [r, gg, b].map((v) => (v | 0).toString(16).padStart(2, "0")).join("");
}

// path builders
function pCap(x1, y1, x2, y2, r1, r2) { const a = Math.atan2(y2 - y1, x2 - x1), h = Math.PI / 2; g.beginPath(); g.arc(x1, y1, Math.max(0.05, r1), a + h, a + 3 * h); g.arc(x2, y2, Math.max(0.05, r2), a - h, a + h); g.closePath(); }
function pEll(x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0.05, Math.abs(rx)), Math.max(0.05, Math.abs(ry)), rot, 0, Math.PI * 2); }
function pPoly(pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }
function pBlob(pts) {  // smooth closed curve through the midpoints of a polygon
  const n = pts.length / 2; g.beginPath();
  for (let i = 0; i <= n; i++) { const a = i % n, b = (i + 1) % n, mx = (pts[a * 2] + pts[b * 2]) / 2, my = (pts[a * 2 + 1] + pts[b * 2 + 1]) / 2;
    if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(pts[a * 2], pts[a * 2 + 1], mx, my); }
  g.closePath();
}
function line(x1, y1, x2, y2, c = INK, w = PX) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
function curve(x1, y1, cx, cy, x2, y2, c = INK, w = PX) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke(); }

// A group of shapes: one shared ink silhouette, then each shape cel shaded.
// part: { p: () => path, c: lit colour, d: shadow colour, lx, ly: shift of the lit area toward the light }
function renderParts(parts, ol) {
  g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = ol * 2;
  for (const q of parts) { q.p(); g.stroke(); }
  for (const q of parts) {
    q.p(); g.fillStyle = q.d || q.c; g.fill();
    if (q.d) { g.save(); q.p(); g.clip();
      g.translate(q.lx * 0.6, q.ly * 0.6); q.p(); g.fillStyle = ditherPat(q.c, 1); g.fill();   // dithered terminator
      g.translate(q.lx * 0.4, q.ly * 0.4); q.p(); g.fillStyle = q.c; g.fill();
      if (q.hi) { g.translate(q.lx * 1.2, q.ly * 1.2); q.p(); g.fillStyle = ditherPat(q.hi, 1); g.fill(); }
      g.restore(); }
  }
}

/* ---------------- soldiers */
const TROOP_OF_CLOAK = {}; for (const k in TROOPS) TROOP_OF_CLOAK[TROOPS[k].cloak] = k;
function drawEmblem(troop, x, y, s) {  // the four troop crests, a few pixels each
  pEll(x, y, 1.25 * s, 1.45 * s); g.fillStyle = "#e9e1cc"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke();
  if (troop === "survey") { pPoly([x - 0.1 * s, y - 0.9 * s, x - 1.0 * s, y - 0.2 * s, x - 0.3 * s, y + 0.9 * s]); g.fillStyle = "#3b5f9a"; g.fill(); pPoly([x + 0.1 * s, y - 0.9 * s, x + 1.0 * s, y - 0.2 * s, x + 0.3 * s, y + 0.9 * s]); g.fillStyle = "#ffffff"; g.fill(); line(x - 0.9 * s, y, x - 0.2 * s, y + 0.2 * s, INK, PX); }
  else if (troop === "garrison") { pEll(x, y, 0.65 * s, 0.6 * s); g.fillStyle = "#b8302a"; g.fill(); pEll(x + 0.5 * s, y + 0.25 * s, 0.45 * s, 0.4 * s); g.fill(); R(x - PX / 2, y + 0.5 * s, PX, 0.6 * s, "#3d6b2f"); }
  else if (troop === "police") { pPoly([x - 0.6 * s, y + 0.9 * s, x - 0.5 * s, y - 0.2 * s, x + 0.2 * s, y - 0.7 * s, x + 0.7 * s, y - 0.2 * s, x + 0.2 * s, y + 0.1 * s, x + 0.3 * s, y + 0.9 * s]); g.fillStyle = "#2f7a4e"; g.fill(); line(x + 0.2 * s, y - 0.7 * s, x + 0.9 * s, y - 1.2 * s, "#d9c06a", PX); }
  else { line(x - 0.8 * s, y + 0.8 * s, x + 0.8 * s, y - 0.8 * s, "#5d636b", PX * 1.5); line(x - 0.8 * s, y - 0.8 * s, x + 0.8 * s, y + 0.8 * s, "#5d636b", PX * 1.5); }
}
function drawBlade(hx, hy, ang, len, shine) {
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy * 0.22, ny = dx * 0.22;
  pPoly([hx + nx, hy + ny, hx + dx * len + nx * 0.5, hy + dy * len + ny * 0.5, hx + dx * (len + 0.5), hy + dy * (len + 0.5), hx - nx, hy - ny]);
  g.fillStyle = "#dfe8f2"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke();
  line(hx + dx * 0.6, hy + dy * 0.6, hx + dx * len * 0.9, hy + dy * len * 0.9, shine ? "#ffffff" : "#aab6c4", PX);
}
// A soldier about 13 units tall; (x, y) is the top of the head, f the facing (1 right, -1 left).
function drawSoldier(x, y, f, cloak, hair, opt = {}) {
  g.save(); g.translate(x, y + 13); g.scale(1.3, 1.3); g.translate(-x, -(y + 13));  // drawn a little larger than the hitbox so the gear reads
  try { drawSoldierBody(x, y, f, cloak, hair, opt); } finally { g.restore(); }
}
function drawSoldierBody(x, y, f, cloak, hair, opt) {
  const t = opt.t || 0, run = opt.run ? Math.sin(t * 18) : 0, air = !!opt.air, troop = opt.troop || TROOP_OF_CLOAK[cloak] || "survey";
  const L = (dx) => x + f * dx, lx = f * 0.55, ly = -0.35;
  const skin = "#f4d2b0", skinD = "#d9a584", jacket = "#a87a4c", jacketD = "#7a5333", pants = "#f1eadb", pantsD = "#c4b8a2", boot = "#3e2a1a", bootD = "#25180e";
  const metal = "#9aa2ab", metalD = "#5f666f";
  const flap = air ? 2.4 + Math.sin(t * 14) * 0.7 : 0.5 + Math.abs(run) * 1.1;
  const cloakP = { p: () => pBlob([L(-0.3), y + 3.7, L(-1.5 - flap * 0.45), y + 5.2, L(-2.1 - flap), y + 9.8 - flap * 0.7, L(-0.7 - flap * 0.6), y + 10.6 - flap * 0.4, L(0.5), y + 8.8, L(0.8), y + 4.1]), c: cloak, d: shade(cloak, 0.6), lx: -lx * 0.6, ly };
  const leg = (s) => { const ph = s * run; let kx, ky, fx, fy;
    if (air) { kx = 0.8 + s * 0.7; ky = y + 10.1; fx = s * 0.9 - 0.5; fy = y + 12.3 - (s > 0 ? 0.9 : 0); }
    else { kx = 0.45 + ph * 1.0; ky = y + 10.5; fx = ph * 1.7; fy = y + 12.75 - Math.max(0, -ph) * 0.9; }
    const back = s < 0;
    return [{ p: () => pCap(L(s * 0.3), y + 8.3, L(kx), ky, 0.8, 0.66), c: back ? pantsD : pants, d: back ? shade(pantsD, 0.8) : pantsD, lx, ly },
      { p: () => pCap(L(kx), ky, L(fx), fy - 0.25, 0.68, 0.58), c: back ? bootD : boot, d: bootD, lx, ly },
      { p: () => pEll(L(fx + 0.45), fy + 0.02, 0.85, 0.36), c: back ? bootD : boot, d: bootD, lx, ly }]; };
  const arm = (s) => { const sw = opt.slash ? (s > 0 ? -1.1 : 0.6) : air ? (s > 0 ? -0.5 : 0.9) : run * s * 0.6;
    const sx = s * 0.2, sy = y + 4.5, ex = sx + Math.sin(0.4 + sw) * 1.9, ey = sy + Math.cos(0.4 + sw) * 1.9, hx = ex + Math.sin(0.9 + sw) * 1.7, hy = ey + Math.cos(0.9 + sw) * 1.7;
    return { parts: [{ p: () => pCap(L(sx), sy, L(ex), ey, 0.62, 0.52), c: s < 0 ? jacketD : jacket, d: jacketD, lx, ly },
      { p: () => pCap(L(ex), ey, L(hx), hy, 0.52, 0.45), c: s < 0 ? jacketD : jacket, d: jacketD, lx, ly },
      { p: () => pEll(L(hx), hy, 0.5, 0.5), c: skin, d: skinD, lx, ly }], hx: L(hx), hy, sw }; };
  const bl = leg(-1), fl = leg(1), ba = arm(-1), fa = arm(1);
  renderParts([cloakP], PX);
  if (!opt.small) drawEmblem(troop, L(-1.3 - flap * 0.55), y + 6.9 - flap * 0.25, 0.85);
  // back arm + its blade, back leg
  drawBlade(ba.hx, ba.hy, f > 0 ? Math.PI * 0.85 - ba.sw * 0.3 : Math.PI * 0.15 + ba.sw * 0.3, 4.2, false);
  renderParts([...ba.parts, ...bl], PX);
  renderParts(fl, PX);
  // torso: short jacket over a white shirt, belt and harness
  renderParts([{ p: () => pBlob([L(-1.1), y + 4.0, L(1.2), y + 4.0, L(1.35), y + 6.3, L(1.0), y + 8.5, L(-1.0), y + 8.5, L(-1.3), y + 6.0]), c: jacket, d: jacketD, lx, ly }], PX);
  pPoly([L(0.25), y + 4.1, L(1.15), y + 4.1, L(0.75), y + 6.4]); g.fillStyle = "#f6f1e6"; g.fill();
  R(Math.min(L(-1.1), L(1.1)), y + 7.2, 2.2, PX * 2, "#3a2414");
  line(L(-0.9), y + 4.4, L(0.9), y + 7.1, "#3a2414", PX); line(L(-0.3), y + 8.6, L(0.6), y + 9.8, "#3a2414", PX);  // harness straps
  // ODM gear: gas tank behind the hip and the long blade box under it
  renderParts([{ p: () => pCap(L(-2.3), y + 9.7, L(0.9), y + 9.1, 0.55, 0.5), c: metal, d: metalD, lx, ly },
    { p: () => pCap(L(-1.9), y + 7.4, L(-0.6), y + 7.6, 0.6, 0.55), c: metal, d: metalD, lx, ly }], PX);
  R(Math.min(L(-1.6), L(0.4)), y + 9.4, 2.0, PX, "#c9d0d8");
  // head
  const hx = L(0.25), hy = y + 2.1;
  renderParts([{ p: () => pCap(L(0.15), y + 4.3, L(0.25), y + 3.4, 0.45, 0.45), c: skin, d: skinD, lx, ly },
    { p: () => pBlob([L(-1.45), hy - 0.2, L(-1.1), hy - 1.6, L(0.6), hy - 1.85, L(1.6), hy - 0.6, L(1.55), hy + 0.8, L(0.8), hy + 1.75, L(-0.6), hy + 1.5]), c: skin, d: skinD, lx, ly }], PX);
  // hair: back and top, spiky fringe toward the face
  const hc = hair || "#4a3020";
  renderParts([{ p: () => pPoly([L(-1.6), hy + 0.7, L(-1.7), hy - 0.6, L(-1.1), hy - 1.75, L(0.1), hy - 2.2, L(1.2), hy - 1.85, L(1.75), hy - 0.9, L(1.6), hy - 0.35, L(1.25), hy - 0.75, L(1.0), hy - 0.15, L(0.7), hy - 0.8, L(0.35), hy - 0.3, L(0.1), hy - 0.9, L(-0.4), hy - 0.1, L(-0.8), hy + 0.9]), c: hc, d: shade(hc, 0.6), lx, ly: -0.5 }], PX);
  // anime eye: white, coloured iris, a 1 pixel shine; a brow line
  pEll(L(0.95), hy + 0.35, 0.36, 0.48); g.fillStyle = "#ffffff"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke();
  pEll(L(1.05), hy + 0.42, 0.22, 0.36); g.fillStyle = "#2e3f5c"; g.fill(); R(L(1.0) - PX / 2, hy + 0.15, PX, PX, "#ffffff");
  line(L(0.6), hy - 0.25, L(1.3), hy - 0.3, INK, PX); line(L(1.0), hy + 1.25, L(1.35), hy + 1.2, "#8a4a3a", PX);
  // front arm + blade, and the slash arc
  renderParts(fa.parts, PX);
  if (opt.slash) { g.globalAlpha = 0.75; g.strokeStyle = "#ffffff"; g.lineWidth = 3 * PX; g.beginPath(); g.arc(x, y + 5, 6, f > 0 ? -1.2 : Math.PI - 0.9, f > 0 ? 0.9 : Math.PI + 1.2); g.stroke(); g.globalAlpha = 1; }
  drawBlade(fa.hx, fa.hy, f > 0 ? (opt.slash ? -0.5 : 0.35) : Math.PI - (opt.slash ? -0.5 : 0.35), 4.4, true);
}
// A civilian fleeing
function drawCivilian(x, y, c, t) {
  const run = Math.sin(t * 16), f = -1, L = (dx) => x + f * dx, lx = f * 0.5, ly = -0.3, cd = shade(c, 0.65);
  renderParts([{ p: () => pCap(L(0.2), y + 8.6, L(-run * 1.2), y + 12.6, 0.55, 0.5), c: "#5a4636", d: "#3a2c20", lx, ly },
    { p: () => pCap(L(-0.2), y + 8.6, L(run * 1.2), y + 12.6, 0.55, 0.5), c: "#6a5442", d: "#3a2c20", lx, ly }], PX);
  renderParts([{ p: () => pBlob([L(-1.1), y + 4.0, L(1.1), y + 4.0, L(1.5), y + 9.6, L(-1.5), y + 9.6]), c, d: cd, lx, ly },
    { p: () => pCap(L(0.2), y + 4.4, L(1.6 + run * 0.6), y + 6.5, 0.5, 0.4), c, d: cd, lx, ly },
    { p: () => pEll(L(0.2), y + 2.2, 1.45, 1.6), c: "#f2cfae", d: "#d4a283", lx, ly }], PX);
  renderParts([{ p: () => pBlob([L(-1.6), y + 2.6, L(-1.4), y + 0.6, L(0.2), y + 0.1, L(1.5), y + 0.9, L(0.9), y + 1.1, L(-0.4), y + 1.6, L(-0.6), y + 3.8]), c: "#e8dcc0", d: "#b9a988", lx, ly }], PX);
  R(L(0.85) - PX, y + 2.0, PX * 2, PX * 2, INK); line(L(0.6), y + 3.1, L(1.1), y + 3.2, "#7a3a2a", PX);
}

/* ---------------- titans */
const TK = {
  pure:     { leg: 6.6, torso: 8.4, chest: 2.6, waist: 2.4, head: 2.6, arm: 7.0, limb: 0.95 },
  attack:   { leg: 8.6, torso: 6.4, chest: 3.0, waist: 2.0, head: 2.05, arm: 7.4, limb: 1.12, hair: "#2a1d16", long: true, iris: "#3f9a5f", teeth: true, brow: true },
  female:   { leg: 8.8, torso: 6.2, chest: 2.5, waist: 1.6, head: 1.9, arm: 7.2, limb: 0.92, hair: "#f0cf6a", bob: true, iris: "#4a86c8", brow: true },
  armored:  { leg: 8.4, torso: 6.6, chest: 3.0, waist: 2.0, head: 2.1, arm: 7.4, limb: 1.15, armor: true, iris: "#fff6d0" },
  colossal: { leg: 8.6, torso: 6.4, chest: 3.2, waist: 2.2, head: 2.25, arm: 7.6, limb: 1.2, muscle: true, iris: "#fff3c0", teeth: true },
  beast:    { leg: 6.6, torso: 8.4, chest: 3.2, waist: 2.3, head: 2.2, arm: 10.6, limb: 1.1, fur: "#5e3f27", hunch: 1.3, iris: "#2a1d16", brow: true },
  jaw:      { leg: 6.8, torso: 7.0, chest: 2.4, waist: 1.6, head: 2.0, arm: 7.6, limb: 0.85, hunch: 1.5, jaw: true, hair: "#2a1d16", iris: "#c9a050", brow: true },
};
function drawTitan(e, t) {
  if (e.kind === "cart") return drawCart(e, t);
  const k = e.kind, C = TK[k] || TK.pure, u = e.h / 20, f = e.face || 1, X = e.x, B = GROUND;
  const fat = k === "pure" ? e.fat || 1 : 1, hk = k === "pure" ? e.headK || 1 : 1;
  const mx = (dx) => X + f * dx * u, my = (dy) => B - dy * u;
  const ph = t * (e.walkRate || 4) + (e.phase || 0), st = e.moving ? Math.sin(ph) : 0, ct = e.moving ? Math.cos(ph) : 0, bob = Math.abs(ct) * 0.2;
  let skin = e.skin || "#e8b896"; if (C.muscle) skin = "#b5432f"; if (C.armor) skin = "#b9644d"; if (C.fur) skin = "#c79a76";
  const dark = shade(skin, 0.68), backC = shade(skin, 0.78), backD = shade(skin, 0.55);
  const ol = clamp(u * 0.11, PX, 2 * PX), lk = Math.max(0.5, u * 0.45), lx = f * lk, ly = -0.55 * lk;
  const hipY = C.leg + bob, shY = C.leg + C.torso + bob, hunch = C.hunch || 0, sw = e.swing > 0 ? Math.sin((1 - e.swing) * Math.PI) : 0;
  const lim = C.limb * (k === "pure" ? 0.8 + fat * 0.25 : 1);
  const P = (fn, c, d) => ({ p: fn, c, d, lx, ly });
  const leg = (s, c, d) => { const p2 = s * st, lift = Math.max(0, -s * ct) * 0.9;
    const hx = s * 0.3 * C.waist, kx = hx + 0.8 + p2 * 1.2, ky = C.leg * 0.5 + lift * 0.5 + bob * 0.5, fx = p2 * 2.3, fy = lift;
    return [P(() => pCap(mx(hx), my(hipY), mx(kx), my(ky), 1.4 * lim * u * Math.sqrt(fat), 1.0 * lim * u), c, d),
      P(() => pCap(mx(kx), my(ky), mx(fx), my(fy + 0.6), 1.0 * lim * u, 0.68 * lim * u), c, d),
      P(() => pEll(mx(fx + 0.75), my(fy + 0.35), 1.3 * lim * u, 0.5 * u), c, d)]; };
  const arm = (s, c, d) => { const sx = s * 0.35 + hunch * 0.9 + (s > 0 ? 0.5 : -0.3), sy = shY - 0.9;
    let a = -s * st * 0.45; if (s > 0 && sw > 0) a = 0.2 + sw * 1.5; if (e.boulder) a = Math.PI * 0.9; if (hunch && !sw && !e.boulder) a += 0.35;
    const L1 = C.arm * 0.5, ex = sx + Math.sin(a) * L1, ey = sy - Math.cos(a) * L1;
    const a2 = a + (e.boulder ? 0.05 : s > 0 && sw > 0 ? 0.05 : 0.25), hx = ex + Math.sin(a2) * L1, hy = ey - Math.cos(a2) * L1;
    return { parts: [P(() => pCap(mx(sx), my(sy), mx(ex), my(ey), 1.1 * lim * u, 0.85 * lim * u), c, d),
      P(() => pCap(mx(ex), my(ey), mx(hx), my(hy), 0.85 * lim * u, 0.62 * lim * u), c, d),
      P(() => pEll(mx(hx + Math.sin(a2) * 0.45), my(hy - Math.cos(a2) * 0.45), 0.8 * lim * u, 0.95 * lim * u, a2), c, d)],
      ex, ey, hx, hy, a2 }; };
  const ch = C.chest * fat, wa = C.waist * (k === "pure" ? fat * 1.15 : 1);
  const torso = P(() => pBlob([mx(-wa * 0.9), my(hipY - 0.5), mx(-wa), my(hipY + C.torso * 0.45), mx(-ch * 0.85 + hunch * 0.3), my(shY - 0.5),
    mx(-0.6 + hunch), my(shY + 0.35), mx(0.9 + hunch), my(shY + 0.2), mx(ch + hunch * 0.6), my(shY - 1.6),
    mx(wa * (k === "pure" ? 1.3 : 1.0)), my(hipY + C.torso * 0.3), mx(wa * 0.7), my(hipY - 0.7)]), skin, dark);
  const hr = C.head * hk, hcx = 0.55 + hunch * 1.25, hcy = shY + hr * 0.85 - (hunch ? 0.9 : 0);
  const neck = P(() => pCap(mx(0.1 + hunch), my(shY - 0.4), mx(hcx - 0.25), my(hcy - hr * 0.35), 1.15 * u * (k === "pure" ? fat * 0.8 : 1), 0.9 * u), skin, dark);
  const fx = (dx) => mx(hcx + dx * hr), fy = (dy) => my(hcy + dy * hr);
  const head = P(() => pBlob([fx(-0.95), fy(0.1), fx(-0.75), fy(0.95), fx(0.35), fy(1.08), fx(1.02), fy(0.35), fx(1.0), fy(-0.5), fx(0.5), fy(-1.08), fx(-0.5), fy(-0.88)]), skin, dark);
  const ba = arm(-1, backC, backD), fa = arm(1, skin, dark);
  const all = [...ba.parts, ...leg(-1, backC, backD), ...leg(1, skin, dark), torso, neck, head, ...fa.parts];
  renderParts([...ba.parts, ...leg(-1, backC, backD)], ol);
  renderParts(leg(1, skin, dark), ol);
  renderParts([torso, neck, head], ol);
  const thin = Math.max(PX, ol * 0.6), soft = (fn) => { g.globalAlpha = 0.5; fn(); g.globalAlpha = 1; };
  // body detail: muscle lines, fibres, fur, armour
  if (!C.armor) soft(() => { curve(mx(-0.2 + hunch * 0.5), my(shY - 1.6), mx(ch * 0.6 + hunch * 0.5), my(shY - 2.8), mx(ch * 0.95 + hunch * 0.5), my(shY - 1.7), INK, thin);
    if (k !== "pure" || fat < 1.1) for (let i = 0; i < 3; i++) line(mx(wa * 0.55), my(hipY + 1 + i * 1.3), mx(wa * 0.9), my(hipY + 1 + i * 1.3), INK, thin);
    else curve(mx(-wa * 0.2), my(hipY + 0.6), mx(wa * 0.8), my(hipY - 0.4), mx(wa * 1.2), my(hipY + 2), INK, thin); });
  if (C.muscle) { g.globalAlpha = 0.85; for (let i = 0; i < 7; i++) curve(mx(-ch * 0.7 + i * 0.5), my(shY - 0.6), mx(-ch * 0.3 + i * 0.6), my(hipY + C.torso * 0.5), mx(-wa * 0.5 + i * 0.45), my(hipY + 0.2), "#f0a890", thin); g.globalAlpha = 1;
    R(mx(-0.2) - u * 0.3, my(shY - 1.2), u * 1.4, u * 0.5, "#f2e2d0"); }
  if (C.armor) { const plate = "#efe6cc", plateD = "#b9ab8a";
    renderParts([P(() => pBlob([mx(-ch * 0.7), my(shY - 0.6), mx(ch * 0.95 + hunch), my(shY - 0.9), mx(ch * 0.9), my(shY - 3.2), mx(-ch * 0.5), my(shY - 3.4)]), plate, plateD),
      P(() => pBlob([mx(-wa * 0.6), my(shY - 3.7), mx(wa * 0.95), my(shY - 3.6), mx(wa * 0.8), my(hipY + 0.8), mx(-wa * 0.6), my(hipY + 0.8)]), plate, plateD),
      P(() => pEll(mx(0.2), my(shY - 0.6), 1.6 * u, 1.1 * u), plate, plateD)], ol);
    line(mx(0.1), my(shY - 0.9), mx(0.1), my(hipY + 0.8), INK, thin); for (let i = 0; i < 3; i++) line(mx(-wa * 0.5), my(shY - 4.5 - i * 0.9), mx(wa * 0.85), my(shY - 4.5 - i * 0.9), INK, thin); }
  if (C.fur) { g.fillStyle = C.fur; const zig = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.3 + i * 0.1); zig.push(mx(hunch * 0.6 + Math.cos(a) * ch * 1.15 * (i % 2 ? 1.15 : 1)), my(shY - 1.6 + Math.sin(a) * 2.6 * (i % 2 ? 1.2 : 1))); }
    zig.push(mx(-ch), my(hipY + 2)); pPoly(zig); g.fill(); g.strokeStyle = INK; g.lineWidth = ol; g.stroke(); dither(mx(-ch) - (f > 0 ? 0 : ch * u * 2), my(shY + 1), ch * u * 2, 3 * u, shade(C.fur, 0.6), 1); }
  // head detail
  g.strokeStyle = INK; g.lineWidth = thin;
  if (!C.armor) { pEll(fx(-0.15), fy(0.05), 0.16 * hr * u, 0.28 * hr * u); g.fillStyle = dark; g.fill(); g.stroke(); }
  const hairC = C.hair || (k === "pure" ? e.hair : null);
  if (hairC) { const hd = shade(hairC.length === 7 ? hairC : "#3b2a1e", 0.6), back = C.long ? -1.25 : C.bob ? -0.75 : -0.35;
    renderParts([P(() => pPoly([fx(-1.08), fy(back), fx(-1.15), fy(0.5), fx(-0.6), fy(1.2), fx(0.4), fy(1.25), fx(1.12), fy(0.55), fx(0.95), fy(0.2), fx(0.75), fy(0.55), fx(0.5), fy(0.15), fx(0.2), fy(0.6), fx(-0.15), fy(0.2), fx(-0.5), fy(0.5), fx(-0.6), fy(back + 0.1)]), hairC, hd)], thin);
    soft(() => { for (let i = 0; i < 4; i++) curve(fx(-0.5 + i * 0.35), fy(1.05), fx(-0.7 + i * 0.3), fy(0.6), fx(-0.85 + i * 0.25), fy(back + 0.6), INK, thin); }); }
  if (C.armor) { renderParts([P(() => pBlob([fx(-0.95), fy(0.2), fx(-0.6), fy(1.1), fx(0.6), fy(1.1), fx(1.08), fy(0.3), fx(1.0), fy(-0.3), fx(0.6), fy(0.0), fx(0.3), fy(-0.2), fx(-0.2), fy(-0.1)]), "#efe6cc", "#b9ab8a")], thin);
    line(fx(0.25), fy(1.05), fx(0.35), fy(0.0), INK, thin); }
  if (C.fur) { g.fillStyle = C.fur; pBlob([fx(-1.1), fy(-0.4), fx(-1.15), fy(0.8), fx(-0.2), fy(1.35), fx(0.9), fy(1.0), fx(0.7), fy(0.6), fx(-0.2), fy(0.4), fx(-0.6), fy(-0.7)]); g.fill(); g.stroke(); }
  // eyes
  const glowing = C.armor || C.muscle, eyeW = glowing ? C.iris : "#fbf7ee";
  const eye = (dx, sz) => { const ex = fx(dx), ey = fy(0.18), rx = 0.17 * hr * u * sz, ry = 0.13 * hr * u * sz;
    if (C.armor) { pEll(ex, ey, rx * 1.4, ry * 1.4); g.fillStyle = "#3a2a20"; g.fill(); }
    pEll(ex, ey, rx, ry); g.fillStyle = eyeW; g.fill(); g.strokeStyle = INK; g.lineWidth = thin; g.stroke();
    if (!glowing) { pEll(ex + f * rx * 0.2, ey, rx * (k === "pure" ? 0.3 : 0.5), ry * (k === "pure" ? 0.4 : 0.75)); g.fillStyle = C.iris || "#1b1410"; g.fill();
      if (k !== "pure") { pEll(ex + f * rx * 0.2, ey, rx * 0.2, ry * 0.32); g.fillStyle = INK; g.fill(); } R(ex - PX, ey - ry * 0.5, PX, PX, "#ffffff"); }
    else { g.globalAlpha = 0.35; pEll(ex, ey, rx * 2.2, ry * 2.2); g.fillStyle = C.iris; g.fill(); g.globalAlpha = 1; } };
  eye(0.18, 0.8); eye(0.66, 1);
  if (C.brow) line(fx(0.0), fy(0.42), fx(0.9), fy(0.3), INK, thin * 1.6);
  line(fx(0.92), fy(0.08), fx(1.02), fy(-0.18), INK, thin);  // nose
  // mouths: the pure titans' wide grin; lipless rows of teeth on the Attack and Colossal; Jaw's armoured jaw
  if (k === "pure") { pBlob([fx(-0.05), fy(-0.42), fx(0.5), fy(-0.38), fx(0.98), fy(-0.32), fx(0.85), fy(-0.62), fx(0.45), fy(-0.72)]); g.fillStyle = "#f1e6d2"; g.fill(); g.lineWidth = thin; g.strokeStyle = INK; g.stroke();
    line(fx(0.02), fy(-0.5), fx(0.92), fy(-0.45), INK, thin); for (let i = 1; i < 7; i++) line(fx(i * 0.13), fy(-0.38), fx(i * 0.13), fy(-0.62), INK, thin); }
  else if (C.teeth) { const y0 = -0.34, y1 = -0.6; pPoly([fx(-0.3), fy(y0), fx(0.98), fy(y0 + 0.05), fx(0.9), fy(y1), fx(-0.25), fy(y1 + 0.05)]); g.fillStyle = "#f4ecd8"; g.fill(); g.stroke();
    line(fx(-0.28), fy((y0 + y1) / 2), fx(0.95), fy((y0 + y1) / 2), INK, thin); for (let i = 0; i < 10; i++) line(fx(-0.2 + i * 0.12), fy(y0), fx(-0.2 + i * 0.12), fy(y1), INK, thin); }
  else if (C.jaw) { renderParts([P(() => pBlob([fx(-0.1), fy(-0.2), fx(1.15), fy(-0.1), fx(1.05), fy(-0.85), fx(0.1), fy(-0.95)]), "#efe6cc", "#b9ab8a")], thin); for (let i = 0; i < 6; i++) line(fx(0.1 + i * 0.17), fy(-0.45), fx(0.1 + i * 0.17), fy(-0.7), INK, thin); }
  else line(fx(0.4), fy(-0.45), fx(0.92), fy(-0.42), INK, thin);
  if (C.muscle) for (let i = 0; i < 4; i++) curve(fx(-0.6), fy(0.9 - i * 0.4), fx(0.0), fy(1.0 - i * 0.4), fx(0.5), fy(0.95 - i * 0.45), "#f0a890", thin);
  // the front arm last, over the body
  renderParts(fa.parts, ol);
  if (C.armor) renderParts([P(() => pCap(mx(fa.ex), my(fa.ey), mx(fa.hx), my(fa.hy), 0.95 * lim * u, 0.75 * lim * u), "#efe6cc", "#b9ab8a")], ol);
  if (C.jaw || k === "female" && e.hardened > 0) { const cx = mx(fa.hx + Math.sin(fa.a2) * 0.9), cy = my(fa.hy - Math.cos(fa.a2) * 0.9); for (let i = -1; i <= 1; i++) { pPoly([cx - 0.3 * u, cy, cx + f * i * 0.4 * u, cy + 1.3 * u, cx + 0.3 * u, cy]); g.fillStyle = C.jaw ? "#efe6cc" : "#bfe6ff"; g.fill(); g.lineWidth = thin; g.stroke(); } }
  // states
  const n = napeBox(e);
  if (e.hardened > 0) { pPoly([n.x, n.y + n.h / 2, n.x + n.w / 2, n.y - 1, n.x + n.w, n.y + n.h / 2, n.x + n.w / 2, n.y + n.h + 1]); g.fillStyle = "#bfe6ff"; g.fill(); g.strokeStyle = "#5a8ab0"; g.lineWidth = PX; g.stroke(); dither(n.x, n.y, n.w, n.h, "#ffffff", 1); }
  if (e.boulder) { const bx = mx(hcx + 0.6), by = my(hcy + hr + 4.2); renderParts([{ p: () => pBlob([bx - 6.5 * u, by + 2 * u, bx - 5.5 * u, by - 3 * u, bx - 1 * u, by - 4.6 * u, bx + 5 * u, by - 3.4 * u, bx + 6.6 * u, by + 1 * u, bx + 3 * u, by + 4 * u, bx - 3 * u, by + 4.2 * u]), c: "#9a917e", d: "#615a4c", lx: 1.2 * u, ly: -1 * u }], ol);
    soft(() => { line(bx - 2 * u, by - 2 * u, bx + 1 * u, by + 1 * u, INK, thin); line(bx + 1 * u, by + 1 * u, bx + 3.5 * u, by + 0.5 * u, INK, thin); }); }
  if (e.flash > 0) { g.globalAlpha = 0.55; g.fillStyle = "#ffffff"; for (const q of all) { q.p(); g.fill(); } g.globalAlpha = 1; }
  if (C.muscle && Math.random() < 0.08) puff(mx(rand(-2, 2)), my(rand(hipY, shY + 3)), 1, "#f4f1ea", 8, 1.6);
}
// The Cart Titan walks on all fours with a cargo rig on its back.
function drawCart(e, t) {
  const u = e.h / 20, f = e.face || 1, X = e.x, B = GROUND, mx = (dx) => X + f * dx * u, my = (dy) => B - dy * u;
  const st = e.moving ? Math.sin(t * (e.walkRate || 4) + (e.phase || 0)) : 0, skin = e.skin || "#c99a78", dark = shade(skin, 0.68), bc = shade(skin, 0.78), bd = shade(skin, 0.55);
  const ol = clamp(u * 0.11, PX, 2 * PX), lx = f * u * 0.4, ly = -u * 0.25, P = (fn, c, d) => ({ p: fn, c, d, lx, ly });
  const limb = (x0, s, c, d) => [P(() => pCap(mx(x0), my(7), mx(x0 + 0.6 + s * st * 1.4), my(3.5), 1.1 * u, 0.85 * u), c, d), P(() => pCap(mx(x0 + 0.6 + s * st * 1.4), my(3.5), mx(x0 + s * st * 2), my(0.5), 0.85 * u, 0.7 * u), c, d)];
  renderParts([...limb(-6, -1, bc, bd), ...limb(5, 1, bc, bd)], ol);
  renderParts([P(() => pBlob([mx(-8.5), my(6.5), mx(-7.5), my(10), mx(0), my(10.6), mx(7.5), my(9.6), mx(8.5), my(6.2), mx(0), my(5.2)]), skin, dark)], ol);
  renderParts([...limb(-5, 1, skin, dark), ...limb(6, -1, skin, dark)], ol);
  const hx = 9.6, hy = 8.4;
  renderParts([P(() => pEll(mx(hx), my(hy), 2.6 * u, 2.2 * u), skin, dark)], ol);
  renderParts([P(() => pPoly([mx(hx - 2.7), my(hy - 0.4), mx(hx - 2.4), my(hy + 1.8), mx(hx + 0.5), my(hy + 2.5), mx(hx + 2.6), my(hy + 1.3), mx(hx + 1.6), my(hy + 0.8), mx(hx + 0.8), my(hy + 1.5), mx(hx - 0.2), my(hy + 0.8), mx(hx - 1.6), my(hy + 0.6)]), "#3a2a20", "#1f1610")], PX);
  pEll(mx(hx + 1.3), my(hy + 0.3), 0.35 * u, 0.28 * u); g.fillStyle = "#fbf7ee"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke(); R(mx(hx + 1.3) - PX, my(hy + 0.3) - PX, 2 * PX, 2 * PX, INK);
  line(mx(hx + 0.2), my(hy - 1.0), mx(hx + 2.3), my(hy - 0.9), INK, PX);
  renderParts([P(() => pPoly([mx(-6), my(10.4), mx(5), my(10.4), mx(5), my(12.6), mx(-6), my(12.6)]), "#7c7f84", "#4f5257"), P(() => pCap(mx(0), my(12.2), mx(6.5), my(13.6), 0.45 * u, 0.4 * u), "#3d4046", "#26282c")], ol);
  for (let i = 0; i < 4; i++) line(mx(-5 + i * 2.6), my(10.4), mx(-5 + i * 2.6), my(12.6), INK, PX);
}

// The back of the neck: where a titan must be cut.
function napeBox(e, bonus = 0) {
  const u = e.h / 20, ty = GROUND - 15 * u, hw = 4.4 * u, back = e.face > 0 ? e.x - hw / 2 - u : e.x;
  if (e.kind === "cart") { const bx = e.x - 8 * u, by = GROUND - 9 * u; return { x: (e.face > 0 ? bx + 9 * u : bx + 1 * u) - bonus, y: by - 2 * u - bonus, w: 6 * u + 2 * bonus, h: 3 * u + 2 * bonus }; }
  return { x: back - bonus, y: ty - 2.2 * u - bonus, w: hw / 2 + 1.5 * u + 2 * bonus, h: 3.4 * u + 2 * bonus };
}
function titanBody(e) { const u = e.h / 20; return e.kind === "cart" ? { x: e.x - 9 * u, y: GROUND - 12 * u, w: 18 * u, h: 12 * u } : { x: e.x - 3.5 * u, y: GROUND - e.h, w: 7 * u, h: e.h }; }

/* ================================================================ backgrounds */
function cloud(x, y, s) {
  const bl = [[0, 0, 1], [1.1, 0.25, 0.8], [-1.05, 0.3, 0.72], [0.45, -0.55, 0.78], [-0.45, -0.42, 0.62], [1.9, 0.5, 0.5], [-1.85, 0.55, 0.45]];
  g.fillStyle = "#b9cbe0"; for (const b of bl) { pEll(x + b[0] * s * 6, y + b[1] * s * 6 + 1.4 * s, b[2] * s * 6, b[2] * s * 4.2); g.fill(); }
  g.fillStyle = ditherPat("#ffffff", 1); for (const b of bl) { pEll(x + b[0] * s * 6, y + b[1] * s * 6 + 0.5 * s, b[2] * s * 5.8, b[2] * s * 4.0); g.fill(); }
  g.fillStyle = "#ffffff"; for (const b of bl) { pEll(x + b[0] * s * 6 - 0.4 * s, y + b[1] * s * 6 - 0.4 * s, b[2] * s * 5.4, b[2] * s * 3.7); g.fill(); }
}
function drawSky(night, t) {
  const gr = g.createLinearGradient(0, 0, 0, H);
  if (night) { gr.addColorStop(0, "#060914"); gr.addColorStop(0.55, "#151a35"); gr.addColorStop(1, "#2a2840"); }
  else { gr.addColorStop(0, "#3a72b4"); gr.addColorStop(0.5, "#86b5dd"); gr.addColorStop(0.85, "#d8dccb"); gr.addColorStop(1, "#ead9b6"); }
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // banded dither so the gradient reads as pixel art
  for (let i = 1; i < 6; i++) { g.globalAlpha = 0.12; dither(0, i * 18, W, 3, night ? "#000000" : "#ffffff", 1); } g.globalAlpha = 1;
  if (night) {
    for (let i = 0; i < 90; i++) { const tw = Math.sin(t * 2 + i) > 0.6; R((i * 97.3) % W, (i * 53.7) % 120, PX * (tw ? 2 : 1), PX * (tw ? 2 : 1), i % 4 ? "#c8c8e0" : "#ffffff"); }
    g.globalAlpha = 0.12; pEll(322, 30, 22, 22); g.fillStyle = "#f4ecd0"; g.fill(); g.globalAlpha = 0.22; pEll(322, 30, 13, 13); g.fill(); g.globalAlpha = 1;
    pEll(322, 30, 8, 8); g.fillStyle = "#f4ecd0"; g.fill(); g.fillStyle = "#d8cfae"; pEll(319, 28, 2, 1.6); g.fill(); pEll(325, 33, 1.4, 1.2); g.fill(); pEll(324, 26, 1, 1); g.fill();
  } else {
    g.globalAlpha = 0.25; pEll(52, 30, 16, 16); g.fillStyle = "#fff6d8"; g.fill(); g.globalAlpha = 1; pEll(52, 30, 7, 7); g.fillStyle = "#fff8e0"; g.fill();
    const d = (t * 1.5) % (W + 160);
    cloud(((70 + d) % (W + 160)) - 80, 34, 1.3); cloud(((250 + d * 0.8) % (W + 160)) - 80, 22, 0.9); cloud(((390 + d * 0.6) % (W + 160)) - 80, 52, 1.6);
  }
}
// A face of the Wall: huge dressed stone courses, a walkway on top, cannons.
function drawWallFace(x0, top, w, bot, off, night, cannons = true) {
  const gr = g.createLinearGradient(0, top, 0, bot);
  gr.addColorStop(0, night ? "#55556a" : "#d3c8ae"); gr.addColorStop(1, night ? "#2c2c3a" : "#958a72"); g.fillStyle = gr; g.fillRect(x0, top, w, bot - top);
  const mortar = night ? "#24242e" : "#7d735f", lite = night ? "#6a6a80" : "#e6dcc4";
  g.save(); g.beginPath(); g.rect(x0, top, w, bot - top); g.clip();
  let row = 0;
  for (let y = top + 6; y < bot + 7; y += 7, row++) {
    R(x0, y, w, PX, mortar); R(x0, y + PX, w, PX, lite);
    const sh = (row % 2) * 9; for (let x = x0 + ((((off + sh) % 18) + 18) % 18) - 18; x < x0 + w; x += 18) { R(x, y - 7 + PX, PX, 7 - PX, mortar); R(x + PX, y - 7 + PX, PX, 7 - PX, lite); }
  }
  g.globalAlpha = 0.35; for (let i = 0; i < 9; i++) { const sx = x0 + ((((i * 53 + off * 0.9) % w) + w) % w); dither(sx, top + 4, 3 + (i % 3) * 2, (bot - top) * (0.4 + (i % 4) * 0.15), mortar, 1); } g.globalAlpha = 1;
  g.restore();
  // walkway and parapet on top
  R(x0, top - 4, w, 4, night ? "#3a3a48" : "#a99d85"); R(x0, top - 4, w, PX, INK); R(x0, top, w, PX * 2, INK);
  for (let x = x0 + (((off % 12) + 12) % 12); x < x0 + w; x += 12) R(x, top - 6, 2, 2, night ? "#3a3a48" : "#a99d85");
  if (cannons) for (let x = x0 + (((off * 1.0 % 64) + 64) % 64) + 10; x < x0 + w; x += 64) { R(x, top - 7, 6, 3, "#2a2a2e"); R(x + 5, top - 7.5, 5, 1.5, "#1a1a1e"); pEll(x + 1.5, top - 4, 1.4, 1.4); g.fillStyle = "#4a3422"; g.fill(); }
}
function drawFarWall(cam, night) {
  drawWallFace(0, 66, W, 176, -cam * 0.2, night);
  // haze over the foot of the Wall, then the distant roofs of the district
  const hz = g.createLinearGradient(0, 120, 0, 176); hz.addColorStop(0, "rgba(220,214,196,0)"); hz.addColorStop(1, night ? "rgba(40,40,60,0.7)" : "rgba(220,214,196,0.75)"); g.fillStyle = hz; g.fillRect(0, 120, W, 56);
  const off = -(cam * 0.35), roofC = night ? "#2a2a3a" : "#9c958d", roofL = night ? "#343448" : "#b4ada3";
  for (let i = -2; i < 26; i++) { const x = (((i * 19 + off) % (W + 40)) + W + 40) % (W + 40) - 20, hh = 14 + ((i * 37) % 13), w = 14 + ((i * 11) % 8);
    pPoly([x, 176, x, 176 - hh, x + w / 2, 176 - hh - 7, x + w, 176 - hh, x + w, 176]); g.fillStyle = roofC; g.fill(); R(x + w / 2, 176 - hh - 6, PX * 2, hh + 6, roofL);
    if ((i * 7) % 5 === 0) { R(x + w * 0.3, 176 - hh - 12, 2, 8, roofC); pPoly([x + w * 0.3 - 1, 176 - hh - 12, x + w * 0.3 + 1, 176 - hh - 18, x + w * 0.3 + 3, 176 - hh - 12]); g.fill(); } }
}
function drawFarTrees(cam, night) {
  const off = -(cam * 0.3), c1 = night ? "#101a16" : "#46634a", c2 = night ? "#16241d" : "#5b7a55";
  for (let i = -2; i < 22; i++) { const x = (((i * 24 + off) % (W + 48)) + W + 48) % (W + 48) - 24, w = 10 + (i % 3) * 3;
    R(x, 0, w, GROUND, c1); R(x + w * 0.6, 0, PX * 2, GROUND, c2);
    g.fillStyle = c2; pEll(x + w / 2, 30 + (i % 4) * 14, 20, 9); g.fill(); g.fillStyle = c1; pEll(x + w / 2 + 3, 34 + (i % 4) * 14, 17, 6); g.fill(); }
  const hz = g.createLinearGradient(0, 0, 0, GROUND); hz.addColorStop(0, "rgba(160,190,170,0.1)"); hz.addColorStop(1, night ? "rgba(20,30,40,0.5)" : "rgba(200,215,190,0.45)"); g.fillStyle = hz; g.fillRect(0, 0, W, GROUND);
}
function drawGround(cam, night, forest) {
  const base = night ? "#2a2a32" : forest ? "#5a4a34" : "#6e6150", dk = night ? "#1c1c22" : forest ? "#3f3424" : "#4f4538", lt = night ? "#3a3a46" : forest ? "#6f5c40" : "#8d7f6a";
  R(0, GROUND, W, H - GROUND, base); R(0, GROUND, W, PX * 2, INK);
  if (forest) { for (let x = -(cam % 6); x < W; x += 6) { const k = ((x + cam) * 7) & 7; line(x, GROUND, x + 1, GROUND - 2 - (k % 3), night ? "#1e2e22" : "#4f7a3a", PX * 2); } dither(0, GROUND + 3, W, H - GROUND - 3, dk, 2); return; }
  for (let r = 0; r < 4; r++) { const y = GROUND + 2 + r * 3.6, sh = (r % 2) * 3; for (let x = -((cam + sh) % 6) - 6; x < W; x += 6) { R(x + PX, y, 5 - PX, 3 - PX, lt); R(x + PX, y + 2.2, 5 - PX, 0.8, dk); R(x, y, PX, 3, dk); } }
}
// A half-timbered house of the walled towns: stone ground floor, timber frame, shutters, tiled gable roof.
function drawBuilding(b, x, night) {
  const y = b.y, w = b.w, hg = GROUND - y, k = night ? 0.45 : 1;
  const pl = shade(b.wallC, k), plD = shade(b.wallC, 0.8 * k), beam = shade("#4e3420", k), beamL = shade("#6b4a30", k), stone = shade("#9a8e7a", k), stoneD = shade("#776c5a", k);
  const roof = shade(b.roof, k), roofD = shade(b.roof, 0.7 * k), roofL = shade(b.roof, 1.15 * k), seed = (b.x * 7) | 0;
  const shut = shade(["#3d6b4f", "#46637f", "#7a4a3a", "#5d5a3a"][seed % 4], k);
  R(x - PX, y - PX, w + 2 * PX, hg + PX, INK); R(x, y, w, hg, pl);
  R(x + w - 3, y, 3, hg, plD); dither(x + w - 5, y, 2, hg, plD, 1);
  // stone ground floor
  R(x, GROUND - 13, w, 13, stone); for (let yy = GROUND - 13; yy < GROUND; yy += 3.25) { R(x, yy, w, PX, stoneD); const o = ((yy / 3.25) | 0) % 2 ? 2.5 : 0; for (let xx = x + o; xx < x + w; xx += 5) R(xx, yy, PX, 3.25, stoneD); }
  R(x, GROUND - 13, w, PX * 2, beam);
  // arched door
  const dx = x + w / 2 - 3; pPoly([dx, GROUND, dx, GROUND - 7, dx + 1, GROUND - 9, dx + 5, GROUND - 9, dx + 6, GROUND - 7, dx + 6, GROUND]); g.fillStyle = beam; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke();
  R(dx + 2, GROUND - 8, PX, 8, beamL); R(dx + 4, GROUND - 8, PX, 8, beamL); R(dx + 4.6, GROUND - 4, PX * 2, PX * 2, "#d9b450");
  // timber frame floors
  for (let yy = y + 1; yy < GROUND - 14; yy += 14) {
    R(x, yy, w, 1.2, beam); R(x, yy, w, PX, beamL);
    for (let xx = x; xx <= x + w - 1.2; xx += 12) { R(xx, yy, 1.2, 14, beam); R(xx, yy, PX, 14, beamL);
      if (((xx - x + yy + seed) / 12 | 0) % 3 === 0 && xx + 12 < x + w) line(xx + 1, yy + 13, xx + 11, yy + 1.5, beam, 1); }
    for (let xx = x + 3.5; xx < x + w - 7; xx += 12) {  // window: frame, panes, shutters, sill
      const glass = night ? "#ffcf6a" : "#3b4a5e";
      R(xx - 1.6, yy + 3.6, 1.6, 6.4, shut); R(xx + 5, yy + 3.6, 1.6, 6.4, shut);
      R(xx - PX, yy + 3.6 - PX, 5 + 2 * PX, 6.4 + 2 * PX, INK); R(xx, yy + 3.6, 5, 6.4, glass);
      if (!night) { R(xx + 0.8, yy + 4.4, PX, 2.4, "#8fa6c0"); R(xx + 1.3, yy + 4.0, PX, 1.2, "#cbd8e6"); }
      else { g.globalAlpha = 0.18; pEll(xx + 2.5, yy + 6.8, 7, 6); g.fillStyle = "#ffcf6a"; g.fill(); g.globalAlpha = 1; }
      R(xx + 2.5 - PX / 2, yy + 3.6, PX, 6.4, beam); R(xx, yy + 6.6, 5, PX, beam); R(xx - 1, yy + 10, 7, 1, beamL);
    }
  }
  // gable roof with tile rows and a chimney
  const ap = Math.min(22, w * 0.42), rx0 = x - 3, rx1 = x + w + 3, cx = x + w / 2;
  if ((seed % 3) === 0) { R(x + w * 0.72, y - ap * 0.75, 3.5, ap * 0.6, stone); R(x + w * 0.72 - 0.5, y - ap * 0.75 - 1, 4.5, 1.2, stoneD); }
  g.save(); pPoly([rx0, y + 1, cx, y - ap, rx1, y + 1]); g.fillStyle = roof; g.fill(); g.clip();
  pPoly([cx, y - ap, rx1, y + 1, cx, y + 1]); g.fillStyle = roofD; g.fill(); dither(cx - 1.5, y - ap, 1.5, ap + 1, roofD, 1);
  for (let yy = y - ap + 2.2; yy < y + 1; yy += 2.2) { R(rx0, yy, rx1 - rx0, PX, shade(b.roof, 0.55 * k)); for (let xx = rx0 + (((yy * 3) | 0) % 3); xx < rx1; xx += 3) R(xx, yy - 2.2 + PX, PX, 2.2 - PX, shade(b.roof, 0.62 * k)); R(rx0, yy + PX, rx1 - rx0, PX, roofL); }
  g.restore(); pPoly([rx0, y + 1, cx, y - ap, rx1, y + 1]); g.strokeStyle = INK; g.lineWidth = PX * 1.5; g.stroke();
  R(rx0, y + 1, rx1 - rx0, 1.2, shade("#3a2414", k)); g.globalAlpha = 0.35; R(x, y + 2.2, w, 2, "#000000"); g.globalAlpha = 1;  // eave shadow
}
function drawRubble(x, w, night) {
  const k = night ? 0.45 : 1; for (let i = 0; i < w / 3; i++) { const bx = x + i * 3 + ((i * 7) % 3) - 1, bh = 3 + ((i * 13) % 6);
    pPoly([bx, GROUND, bx + 1, GROUND - bh, bx + 3.5, GROUND - bh + 1, bx + 4, GROUND]); g.fillStyle = shade(i % 3 ? "#9a8e7a" : "#8f3322", k); g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke(); }
  R(x + 2, GROUND - 8, 1, 8, shade("#4e3420", k)); line(x + 4, GROUND - 2, x + w * 0.6, GROUND - 9, shade("#4e3420", k), 1);
}
function drawGiantTree(x, seed, night) {
  const bark = night ? "#2e2016" : "#6a4a2e", barkD = night ? "#1c140d" : "#4a3220", barkL = night ? "#3c2a1e" : "#8a6440", leaf = night ? "#18281e" : "#3e6a34", leafD = night ? "#0f1a13" : "#2c4e26", leafL = night ? "#22382a" : "#5f8f44";
  R(x - PX, 0, 14 + 2 * PX, GROUND, INK); R(x, 0, 14, GROUND, bark); R(x + 9, 0, 5, GROUND, barkD); dither(x + 7.5, 0, 1.5, GROUND, barkD, 1); R(x + 2, 0, 1.5, GROUND, barkL);
  for (let i = 0; i < 10; i++) { const yy = (i * 23 + seed * 3) % GROUND; R(x + 3 + (i % 3) * 2.5, yy, PX, 8 + (i % 4) * 3, barkD); }
  pEll(x + 6, 110 + (seed % 40), 2, 3); g.fillStyle = barkD; g.fill();
  pPoly([x - 6, GROUND, x, GROUND - 14, x + 14, GROUND - 14, x + 21, GROUND]); g.fillStyle = bark; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke(); dither(x + 9, GROUND - 13, 10, 13, barkD, 1);
  for (const [oy, w2] of [[22, 40], [60, 32]]) { const cy = oy + (seed % 30);
    line(x + 12, cy + 12, x + 24, cy + 4, bark, 2);
    const bl = [[0, 0, 1], [-0.55, 0.25, 0.6], [0.55, 0.3, 0.65], [-0.25, -0.45, 0.55], [0.3, -0.4, 0.5], [-0.85, 0.5, 0.4], [0.9, 0.55, 0.42]];
    g.strokeStyle = INK; g.lineWidth = PX * 2; for (const b of bl) { pEll(x + 7 + b[0] * w2, cy + b[1] * 12, b[2] * w2 * 0.42, b[2] * 9); g.stroke(); }
    for (const [c, dy, k] of [[leafD, 1.5, 1], [leaf, 0, 0.88], [leafL, -1.6, 0.55]]) { g.fillStyle = c; for (const b of bl) { pEll(x + 7 + b[0] * w2 - (c === leafL ? 1.5 : 0), cy + b[1] * 12 + dy, b[2] * w2 * 0.42 * k, b[2] * 9 * k); g.fill(); } }
    dither(x + 7 - w2 * 0.6, cy + 4, w2 * 1.2, 5, leafD, 1); }
}
function drawCastle(b, x, night) {
  const st = night ? "#4a4a5c" : "#7d7c86", stD = night ? "#33333f" : "#5c5b66", stL = night ? "#5e5e72" : "#9c9ba6";
  R(x - PX, b.y - PX, b.w + 2 * PX, b.h + PX, INK); R(x, b.y, b.w, b.h, st); R(x + b.w - 8, b.y, 8, b.h, stD); dither(x + b.w - 10, b.y, 2, b.h, stD, 1);
  for (let yy = b.y + 5; yy < GROUND; yy += 5) { R(x, yy, b.w, PX, stD); const o = ((yy / 5) | 0) % 2 ? 4 : 0; for (let xx = x + o; xx < x + b.w; xx += 8) R(xx, yy - 5, PX, 5, stD); R(x, yy + PX, b.w, PX, stL); }
  for (let i = 0; i < 5; i++) { R(x + i * 13 - PX, b.y - 7, 7 + 2 * PX, 7, INK); R(x + i * 13, b.y - 6, 7, 6, st); }
  for (const [wx, wy] of [[24, 30], [24, 80], [10, 55], [40, 110]]) { pPoly([x + wx, b.y + wy + 12, x + wx, b.y + wy + 3, x + wx + 4, b.y + wy, x + wx + 8, b.y + wy + 3, x + wx + 8, b.y + wy + 12]); g.fillStyle = night ? "#ffcc66" : "#24242c"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke(); }
  R(x + b.w / 2 - 1, b.y - 22, PX * 2, 16, "#3a2a1c"); pPoly([x + b.w / 2, b.y - 22, x + b.w / 2 + 9, b.y - 19, x + b.w / 2, b.y - 16]); g.fillStyle = "#2f6b3a"; g.fill();
}
function drawGate(x, open, broken, night) {
  drawWallFace(x - 14, GROUND - 134, 88, GROUND, 0, night);
  R(x - 14 - PX, GROUND - 138, PX * 2, 138, INK); R(x + 74 - PX, GROUND - 138, PX * 2, 138, INK);
  const arch = [x - 2, GROUND, x - 2, GROUND - 52, x + 6, GROUND - 64, x + 25, GROUND - 70, x + 44, GROUND - 64, x + 52, GROUND - 52, x + 52, GROUND];
  pPoly(arch); g.fillStyle = "#16100c"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX * 2; g.stroke();
  for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + i / 8); R(x + 25 + Math.cos(a) * 29 - 2, GROUND - 52 + Math.sin(a) * 18 - 2, 4, 4, night ? "#6a6a80" : "#e0d6bd"); }
  if (!open && !broken) { R(x, GROUND - 60, 50, 60, "#5a3c24"); for (let xx = x; xx < x + 50; xx += 5) R(xx, GROUND - 60, PX, 60, "#3a2616"); for (const yy of [12, 30, 48]) R(x, GROUND - yy, 50, 2, "#3a3a40"); R(x + 25 - PX, GROUND - 60, PX * 2, 60, INK); }
  if (broken) { g.fillStyle = "#3a2616"; pPoly([x, GROUND, x + 4, GROUND - 20, x + 10, GROUND - 6]); g.fill(); pPoly([x + 50, GROUND, x + 44, GROUND - 26, x + 38, GROUND - 4]); g.fill(); }
}
function drawSupply(s, x, night) {
  drawBuilding({ x: s.x, y: s.y, w: s.w, wallC: "#c9a878", roof: "#5a4632" }, x, night);
  R(x + 4, s.y + 3, s.w - 8, 7, "#2f6b3a"); R(x + 4, s.y + 3, s.w - 8, PX, "#f0e6c8"); T("SUPPLY", x + s.w / 2, s.y + 4.6, { size: 3.4, align: "center", color: "#ffe9b0" });
  for (let i = 0; i < 3; i++) { pCap(x + s.w + 2 + i * 3.2, GROUND - 1, x + s.w + 2 + i * 3.2, GROUND - 6, 1.3, 1.3); g.fillStyle = "#8d939b"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke(); R(x + s.w + 1.5 + i * 3.2, GROUND - 6, PX * 2, 4, "#c9d0d8"); }
}
function drawBoats(cam, t) {
  const x = -cam; R(x, GROUND - 3, 56, 16, "#2f5f8e"); for (let i = 0; i < 8; i++) R(x + ((i * 9 + t * 6) % 56), GROUND - 1 + (i % 3) * 3, 4, PX, "#8fb8de");
  pPoly([x + 4, GROUND - 9, x + 44, GROUND - 9, x + 40, GROUND - 2, x + 8, GROUND - 2]); g.fillStyle = "#6b4a2e"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke();
  for (let yy = GROUND - 7; yy < GROUND - 2; yy += 2) R(x + 6, yy, 36, PX, "#4a3220");
  R(x + 23, GROUND - 26, 1, 17, "#4a3220"); pPoly([x + 24, GROUND - 25, x + 36, GROUND - 13, x + 24, GROUND - 12]); g.fillStyle = "#efe6cf"; g.fill(); g.stroke();
  T("BOATS", x + 24, GROUND - 34, { size: 3.6, align: "center", color: "#ffe9b0" });
}

/* ================================================================ particles */
let parts = [];
function puff(x, y, n = 8, c = "#f4f1ea", spread = 20, life = 1.2) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: rand(-spread, spread), vy: rand(-spread * 1.5, -5), life, t: 0, c, s: rand(2, 5) }); }
function sparks(x, y, n = 6) { for (let i = 0; i < n; i++) parts.push({ x, y, vx: rand(-80, 80), vy: rand(-80, 20), life: 0.3, t: 0, c: "#fff6c0", s: 1, g: 200, spark: true }); }
function updParts(dt) { for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += p.g * dt; } parts = parts.filter((p) => p.t < p.life); }
function drawParts(cam) {
  for (const p of parts) { const k = p.t / p.life;
    if (p.spark) { R(p.x - cam, p.y, 2 * PX, 2 * PX, p.c); continue; }
    const r = p.s * (0.6 + k * 1.2); g.globalAlpha = (1 - k) * 0.85; pEll(p.x - cam, p.y, r, r * 0.85); g.fillStyle = p.c; g.fill();
    g.globalAlpha = (1 - k) * 0.5; pEll(p.x - cam - r * 0.25, p.y - r * 0.25, r * 0.6, r * 0.5); g.fillStyle = "#ffffff"; g.fill(); }
  g.globalAlpha = 1;
}

/* ================================================================ scenes */
let scene = "title", sceneT = 0, sel = 0, menuMsg = "";
let L = null;  // the running level
function go(s) { scene = s; sceneT = 0; sel = 0; SFX.ui(); }

// menu helper: list of options, returns chosen index on confirm
function menu(opts, x, y, w, hh = 18, cols = 1) {
  if (pressed.ArrowDown || pressed.KeyS) { sel = (sel + cols) % opts.length; SFX.ui(); }
  if (pressed.ArrowUp || pressed.KeyW) { sel = (sel - cols + opts.length) % opts.length; SFX.ui(); }
  if (cols > 1 && (pressed.ArrowRight || pressed.KeyD)) { sel = (sel + 1) % opts.length; SFX.ui(); }
  if (cols > 1 && (pressed.ArrowLeft || pressed.KeyA)) { sel = (sel - 1 + opts.length) % opts.length; SFX.ui(); }
  let chosen = -1;
  opts.forEach((o, i) => {
    const cx = x + (i % cols) * (w + 6), cy = y + Math.floor(i / cols) * (hh + 4);
    const over = mouse.x >= cx && mouse.x < cx + w && mouse.y >= cy && mouse.y < cy + hh;
    if (over && (Math.abs(mouse.mx - mouse.x) > 0.01 || Math.abs(mouse.my - mouse.y) > 0.01)) sel = i;
    if (over && mouse.lp) { sel = i; chosen = i; }
    panelBox(cx, cy, w, hh, i === sel ? "#4a1f14" : "#241b13", i === sel ? "#e0b450" : "#6b5236");
    o.draw ? o.draw(cx, cy, i === sel) : T(o.label, cx + 6, cy + hh / 2 - 3, { size: 7, color: i === sel ? "#ffe9b0" : "#e6dcc6" });
  });
  if (pressed.Enter || pressed.Space) chosen = sel;
  if (chosen >= 0) SFX.ui();
  return chosen;
}

function sceneTitle(dt, t) {
  drawSky(false, t); drawFarWall(t * 20, false);
  R(0, GROUND - 10, W, 26, "#5d5244");
  // a colossal titan peeking over the wall
  const peek = clamp(t * 12, 0, 60);
  drawTitan({ x: 344, h: 200, face: -1, kind: "colossal", skin: "#a8322a", phase: 0, moving: false, swing: 0 }, t);
  R(0, 96 + 60 - peek, 0, 0, "#000");
  drawWallFace(0, 140, W, H, 0, false);
  if (Math.random() < 0.3) puff(rand(260, 340), rand(30, 70), 1, "#f4f1ea", 10, 2);
  drawParts(0);
  panelBox(70, 24, 244, 54, "#1b1410", "#8a6a46");
  T("ATTACK ON TITAN", W / 2, 32, { size: 14, align: "center", color: "#f3ead6" });
  T("HUMANITY'S LAST STAND", W / 2, 52, { size: 8, align: "center", color: "#e0b450" });
  T("story mode", W / 2, 64, { size: 6, align: "center", color: "#bfb197" });
  const opts = [{ label: "NEW STORY" }]; if (save) opts.push({ label: `CONTINUE: ${save.name}, ch.${Math.min(save.level + 1, 7)}` }); opts.push({ label: "HOW TO PLAY" });
  const c = menu(opts, 112, 100, 160, 18);
  if (c >= 0) { const lab = opts[c].label; if (lab === "NEW STORY") go("side"); else if (lab.startsWith("CONTINUE")) go("map"); else go("help"); }
}
function sceneHelp() {
  R(0, 0, W, H, "#1b1410"); panelBox(12, 10, W - 24, H - 20);
  T("HOW TO PLAY", W / 2, 18, { size: 9, align: "center", color: "#e0b450" });
  let y = 36;
  const line = (a, b) => { T(a, 24, y, { size: 6, color: "#e0b450" }); T(b, 120, y, { size: 6 }); y += 12; };
  T("AS A SOLDIER (ODM gear)", 24, y, { size: 7, color: "#9fc2d6" }); y += 13;
  line("A / D", "run, steer in the air"); line("W / SPACE", "jump; hold while hooked to reel in"); line("MOUSE LEFT", "hold to fire and keep the anchor hook");
  line("SHIFT", "gas boost   J or RIGHT CLICK: slash"); line("R  F  K", "new blades, signal flare, thunder spear"); line("", "Only a cut to the NAPE (back of the neck) kills.");
  y += 4; T("AS A TITAN", 24, y, { size: 7, color: "#e88a6a" }); y += 13;
  line("A / D  W", "walk, jump"); line("J / LEFT CLICK", "swipe (soldiers, buildings, gates)"); line("K / RIGHT CLICK", "your titan's special power");
  T("click or ENTER to go back", W / 2, H - 22, { size: 6, align: "center", color: "#bfb197" });
  if (anyConfirm() && sceneT > 0.2) go("title");
}
function sceneSide(dt, t) {
  drawSky(false, t); R(0, 140, W, 76, "#5d5244");
  T("CHOOSE YOUR SIDE", W / 2, 16, { size: 10, align: "center" });
  const c = menu([
    { draw: (x, y, on) => { drawSoldier(x + 20, y + 22, 1, "#2f6b3a", "#15110e", { t, run: on }); T("HUMANITY", x + 40, y + 12, { size: 8, color: on ? "#ffe9b0" : "#e6dcc6" }); TW("Join one of the four troops. Fly on ODM gear, cut napes.", x + 40, y + 26, 22, { size: 5, color: "#bfb197" }); } },
    { draw: (x, y, on) => { g.save(); g.translate(0, y + 80 - GROUND); drawTitan({ x: x + 22, h: 64, face: 1, kind: "armored", skin: "#d9c7a0", phase: 0, moving: on, swing: 0 }, t); g.restore(); T("THE TITANS", x + 44, y + 12, { size: 8, color: on ? "#ffb0a0" : "#e6dcc6" }); TW("Be one of Marley's Nine Titans. Break the Walls.", x + 44, y + 26, 22, { size: 5, color: "#bfb197" }); } },
  ], 16, 50, 170, 90, 2);
  if (c === 0) go("troop"); if (c === 1) go("titanpick");
  if (pressed.Escape) go("title");
}
let pickTroop = "survey";
function sceneTroop(dt, t) {
  R(0, 0, W, H, "#1b1410");
  T("CHOOSE YOUR TROOP", W / 2, 10, { size: 9, align: "center" });
  const keysT = Object.keys(TROOPS);
  const c = menu(keysT.map((k) => ({ draw: (x, y, on) => { const tr = TROOPS[k]; drawSoldier(x + 14, y + 10, 1, tr.cloak, "#4a3020", { t, run: on });
    T(tr.name, x + 28, y + 6, { size: 6, color: on ? "#ffe9b0" : "#e6dcc6" }); T(`emblem: ${tr.emblem}`, x + 28, y + 17, { size: 4.5, color: "#bfb197" }); TW(tr.blurb, x + 28, y + 26, 26, { size: 4.5, color: "#9f927a" }); } })), 10, 28, 178, 82, 2);
  if (c >= 0) { pickTroop = keysT[c]; go("char"); }
  if (pressed.Escape) go("side");
}
function sceneChar(dt, t) {
  R(0, 0, W, H, "#1b1410"); const tr = TROOPS[pickTroop];
  T(tr.name.toUpperCase(), W / 2, 8, { size: 8, align: "center", color: "#e0b450" });
  T("Your story starts at the bottom: Trainee. Each chapter earns a promotion.", W / 2, 20, { size: 4.5, align: "center", color: "#bfb197" });
  const list = CHARS[pickTroop];
  const c = menu(list.map((ch) => ({ draw: (x, y, on) => { drawSoldier(x + 10, y + 4, 1, tr.cloak, ch.hair, { t, run: on });
    T(ch.n, x + 22, y + 3, { size: 5.5, color: on ? "#ffe9b0" : "#e6dcc6" }); T(`In the anime: ${ch.pos}`, x + 22, y + 12, { size: 4, color: "#9fc2d6" }); T(ch.perk, x + 22, y + 19, { size: 4, color: "#bfb197" }); } })), 8, 30, 182, 26, 2);
  // rank ladder
  T("RANKS: " + RANKS.join(" > "), W / 2, H - 12, { size: 3.8, align: "center", color: "#8a7a62" });
  if (c >= 0) { save = newSoldier(pickTroop, c); writeSave(); go("story"); }
  if (pressed.Escape) go("troop");
}
function sceneTitanPick(dt, t) {
  R(0, 0, W, H, "#1b1410"); T("CHOOSE YOUR TITAN", W / 2, 8, { size: 9, align: "center", color: "#e88a6a" });
  T("Marley's Warriors. You start as a Warrior Candidate.", W / 2, 20, { size: 4.5, align: "center", color: "#bfb197" });
  const ks = Object.keys(TITANS);
  const c = menu(ks.map((k) => ({ draw: (x, y, on) => { const ti = TITANS[k];
    g.save(); g.translate(0, y + 28 - GROUND); drawTitan({ x: x + 14, h: 26, face: 1, kind: ti.kind, skin: ti.skin, hair: "#3b2a1e", fat: 1, headK: 1, phase: 0, moving: on, swing: 0, y: 0 }, t); g.restore();
    T(ti.n, x + 30, y + 4, { size: 5.5, color: on ? "#ffb0a0" : "#e6dcc6" }); T(ti.who, x + 30, y + 13, { size: 4, color: "#9fc2d6" }); T(ti.special, x + 30, y + 21, { size: 3.6, color: "#bfb197" }); } })), 8, 30, 182, 30, 2);
  if (c >= 0) { save = newTitan(ks[c]); writeSave(); go("story"); }
  if (pressed.Escape) go("side");
}

/* ---------------- storyboard: comic panels drawn in pixels */
let storyIdx = 0;
function drawVignette(kind, x, y, w, h, t) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const night = kind === "night" || kind === "castle";
  { const gr = g.createLinearGradient(0, y, 0, y + h * 0.7); gr.addColorStop(0, night ? "#070a18" : "#3f78b8"); gr.addColorStop(1, night ? "#24243a" : "#d6dccb"); g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (!night) { cloud(x + w * 0.25, y + 14, 0.6); cloud(x + w * 0.8, y + 24, 0.45); } else { pEll(x + w - 16, y + 14, 5, 5); g.fillStyle = "#f4ecd0"; g.fill(); }
    R(x, y + h * 0.7, w, h * 0.3, night ? "#2a2a32" : "#6e6150"); R(x, y + h * 0.7, w, PX * 2, INK); dither(x, y + h * 0.7 + 2, w, h * 0.3, night ? "#1c1c22" : "#4f4538", 2); }
  const cx = x + w / 2, gy = y + h * 0.7;
  const mini = (k, tx, hh, skin, face = -1) => { const save = GROUND; g.translate(0, gy - GROUND); drawTitan({ x: tx, h: hh, face, kind: k, skin, hair: "#3b2a1e", fat: 1, headK: 1, phase: tx, moving: true, swing: 0 }, t); g.translate(0, GROUND - gy); };
  const wall = (top = y + h * 0.3) => drawWallFace(x, top, w, gy, 0, night);
  const houses = () => { g.translate(0, gy - GROUND); for (let i = 0; i < 5; i++) { const bw = w / 5 - 5, hh = 20 + (i * 9) % 14; drawBuilding({ x: i * 31, y: GROUND - hh, w: bw, wallC: ["#e8dcc2", "#d9c7a3", "#cbb894"][i % 3], roof: ["#a63d2a", "#8f3322", "#b5532f"][i % 3] }, x + 4 + i * (w / 5), night); } g.translate(0, GROUND - gy); };
  switch (kind) {
    case "wall": wall(); houses(); break;
    case "colossal": mini("colossal", cx, h * 0.62, "#a8322a"); wall(y + h * 0.48); break;
    case "breach": wall(y + h * 0.35); R(cx - 10, y + h * 0.45, 20, gy - y - h * 0.45, "#3a2a1c"); mini("pure", cx - 25, 30, "#e8b896", 1); mini("pure", cx + 20, 22, "#d9a07c"); houses(); break;
    case "horde": houses(); for (let i = 0; i < 5; i++) mini("pure", x + 12 + i * (w / 5), 18 + (i * 9) % 16, ["#e8b896", "#d9a07c", "#f0c7a8"][i % 3], i % 2 ? 1 : -1); break;
    case "cadets": case "garrison": case "charge": houses(); for (let i = 0; i < 6; i++) { g.translate(0, gy - 13 - (kind === "charge" ? 20 + (i % 3) * 8 : 0) - y); drawSoldier(x + 14 + i * (w / 7), y, 1, kind === "garrison" ? "#8f2f26" : kind === "cadets" ? "#7a5a36" : "#2f6b3a", "#4a3020", { t: t + i, run: true, air: kind === "charge" }); g.translate(0, -(gy - 13 - (kind === "charge" ? 20 + (i % 3) * 8 : 0) - y)); } break;
    case "eren": houses(); mini("attack", cx, 40, "#b07a5a"); break;
    case "boulder": houses(); { const e = { x: cx, h: 40, face: 1, kind: "attack", skin: "#b07a5a", hair: "#3b2a1e", fat: 1, headK: 1, phase: 0, moving: true, swing: 0, boulder: true }; g.translate(0, gy - GROUND); drawTitan(e, t); g.translate(0, GROUND - gy); } break;
    case "forest": for (let i = 0; i < 5; i++) R(x + 6 + i * (w / 5), y, 10, h, "#5a3e25"); R(x, y, w, 12, "#3f5a30"); break;
    case "female": for (let i = 0; i < 3; i++) R(x + 6 + i * (w / 3), y, 9, h, "#5a3e25"); mini("female", cx, 46, "#e9c3a6"); break;
    case "city": houses(); break;
    case "castle": case "night": R(cx - 12, y + h * 0.2, 24, gy - y - h * 0.2, "#4a4a58"); R(cx - 14, y + h * 0.18, 28, 4, "#3a3a48"); R(x + w - 20, y + 8, 6, 6, "#f2ead0"); if (kind === "night") { mini("pure", cx - 30, 26, "#c98f6a", 1); mini("pure", cx + 30, 22, "#d9a07c"); } break;
    case "beast": wall(y + h * 0.5); mini("beast", cx + 20, 50, "#6b4a2f"); for (let i = 0; i < 4; i++) R(x + 10 + i * 12, y + 10 + i * 6, 4, 4, "#7a7266"); break;
    case "cannon": wall(y + h * 0.35); for (let i = 0; i < 4; i++) { R(x + 8 + i * (w / 4), y + h * 0.3, 10, 4, "#2a2a2a"); } mini("armored", cx, 40, "#d9c7a0"); break;
    case "ship": R(x, gy - 6, w, h, "#3d6f9e"); R(cx - 20, gy - 14, 40, 8, "#5a3e25"); R(cx - 1, gy - 34, 2, 20, "#3a2a1c"); R(cx, gy - 32, 14, 12, "#e8dcc2"); break;
    case "levi": houses(); g.translate(0, gy - 30 - y); drawSoldier(cx, y, 1, "#2f6b3a", "#15110e", { t, air: true, slash: Math.sin(t * 6) > 0 }); g.translate(0, -(gy - 30 - y)); break;
  }
  g.restore();
}
function sceneStory(dt, t) {
  const side = save.side, lv = LEVELS[save.level], panels = STORY[side][save.level];
  R(0, 0, W, H, "#120d09");
  T(`CHAPTER ${save.level + 1}: ${lv.name.toUpperCase()}`, W / 2, 6, { size: 7, align: "center", color: "#e0b450" });
  T(`${lv.year} · ${lv.place}`, W / 2, 17, { size: 5, align: "center", color: "#bfb197" });
  const pw = 116, ph = 110;
  panels.forEach((p, i) => {
    const x = 8 + i * (pw + 6), y = 30, shown = i <= storyIdx;
    panelBox(x, y, pw, ph + 40, "#1b1410", shown ? "#e8dcc2" : "#3a2e22");
    if (shown) { drawVignette(p[0], x + 3, y + 3, pw - 6, ph - 6, t); TW(p[1], x + 5, y + ph + 2, 22, { size: 4.6 }); }
  });
  const obj = lv[side];
  T(storyIdx >= panels.length - 1 ? `OBJECTIVE: ${obj.text}` : "click / ENTER for the next panel", W / 2, H - 12, { size: 4.6, align: "center", color: storyIdx >= panels.length - 1 ? "#ffe9b0" : "#8a7a62" });
  if (anyConfirm() && sceneT > 0.25) { sceneT = 0; if (storyIdx < panels.length - 1) { storyIdx++; SFX.ui(); } else { storyIdx = 0; startLevel(save.level); } }
  if (pressed.Escape) { storyIdx = 0; go("map"); }
}

/* ---------------- the map of the Walls, drawn the way the series shows it */
function sceneMap(dt, t) {
  R(0, 0, W, H, "#cdb98f"); dither(0, 0, W, H, "#bba679", 3);
  const cx = 192, cy = 106;
  const ring = (r, c, wdt) => { g.strokeStyle = c; g.lineWidth = wdt; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); };
  const fill = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); };
  fill(100, "#a7b37a"); fill(72, "#b6bf86"); fill(40, "#c6c896");
  // forests, rivers
  for (let i = 0; i < 26; i++) { const a = 2.3 + i * 0.03, r = 84 + (i % 4) * 3; R(cx + Math.cos(a) * r - 1, cy + Math.sin(a) * r - 1, 3, 3, "#4d6a32"); }
  g.strokeStyle = "#5d8aa8"; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 100, cy - 20); g.quadraticCurveTo(cx - 40, cy - 10, cx, cy); g.quadraticCurveTo(cx + 50, cy + 20, cx + 100, cy + 30); g.stroke();
  ring(100, "#5a4632", 4); ring(72, "#5a4632", 4); ring(40, "#5a4632", 4);
  // districts bulge out of the walls (N S E W on each)
  const bulge = (r, a, size) => { const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; g.fillStyle = "#d8cfae"; g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#5a4632"; g.lineWidth = 2; g.stroke(); };
  for (const [r, s] of [[100, 9], [72, 8], [40, 7]]) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) bulge(r, a, s);
  // labels
  T("WALL MARIA", cx + 68, cy - 82, { size: 4, color: "#3a2a1c", shadow: null }); T("WALL ROSE", cx - 64, cy - 50, { size: 4, color: "#3a2a1c", shadow: null }); T("WALL SINA", cx - 22, cy - 26, { size: 4, color: "#3a2a1c", shadow: null });
  T("Mitras", cx, cy - 3, { size: 3.6, align: "center", color: "#3a2a1c", shadow: null });
  T("Shiganshina", cx + 12, cy + 100, { size: 3.6, color: "#3a2a1c", shadow: null }); T("Trost", cx + 26, cy + 72, { size: 3.6, color: "#3a2a1c", shadow: null });
  T("Karanes", cx + 82, cy + 4, { size: 3.6, color: "#3a2a1c", shadow: null }); T("Stohess", cx + 50, cy + 4, { size: 3.6, color: "#3a2a1c", shadow: null });
  T("Forest of Giant Trees", cx - 184, cy + 46, { size: 3.6, color: "#2a3a1c", shadow: null }); T("Utgard Castle", cx + 10, cy - 54, { size: 3.6, color: "#3a2a1c", shadow: null });
  // chapter markers
  const cur = Math.min(save.level, LEVELS.length - 1);
  LEVELS.forEach((lv, i) => {
    const [mx, my] = lv.map, done = i < save.level, now = i === save.level;
    if (i > save.level) return;
    const off = (i === 6 ? 6 : 0) + (i === 2 ? 0 : 0);
    R(mx - 4 + off, my - 4, 9, 9, "#1b1410"); R(mx - 3 + off, my - 3, 7, 7, done ? "#5fbf7a" : now ? (Math.sin(t * 6) > 0 ? "#e0b450" : "#c0392b") : "#7a6d5a");
    T(String(i + 1), mx + off + 0.5, my - 2.5, { size: 3.6, align: "center", color: "#1b1410", shadow: null });
  });
  panelBox(4, 4, 150, 40, "#1b1410");
  const rankName = (save.side === "soldier" ? RANKS : TITAN_RANKS)[Math.min(save.rank, 6)];
  T(save.name, 9, 9, { size: 5.5, color: "#ffe9b0" });
  T(save.side === "soldier" ? TROOPS[save.troop].name : TITANS[save.tkey].n, 9, 19, { size: 4.2, color: "#9fc2d6" });
  T(`${rankName} · ${save.kills} kills`, 9, 28, { size: 4.2, color: "#bfb197" });
  T(save.upgrades.length ? save.upgrades.slice(-3).join(", ") : "no upgrades yet", 9, 36, { size: 3.4, color: "#8a7a62" });
  if (save.level >= LEVELS.length) { panelBox(240, 150, 140, 60, "#1b1410"); T("CAMPAIGN COMPLETE", 246, 156, { size: 5, color: "#e0b450" }); T("Press N for a new story", 246, 172, { size: 4, color: "#bfb197" }); if (pressed.KeyN) { save = null; localStorage.removeItem(SAVE_KEY); go("side"); } return; }
  const lv = LEVELS[cur];
  panelBox(234, 150, 146, 62, "#1b1410");
  T(`CH.${cur + 1} ${lv.name}`, 239, 155, { size: 4.6, color: "#e0b450" }); T(`${lv.year} · ${lv.place}`, 239, 165, { size: 3.8, color: "#bfb197" });
  TW(lv[save.side].text, 239, 175, 34, { size: 3.6, color: "#e6dcc6" });
  T("ENTER / click: deploy", 239, 203, { size: 3.8, color: Math.sin(t * 4) > 0 ? "#ffe9b0" : "#8a7a62" });
  if (anyConfirm() && sceneT > 0.3) go("story");
  if (pressed.Escape) go("title");
}

/* ================================================================ LEVEL: setup */
function buildCity(len, rngSeed, opts = {}) {
  const b = []; let x = 60;
  while (x < len - 140) { const w = 26 + ((x * 13 + rngSeed) % 30), h = 34 + ((x * 7 + rngSeed * 3) % 70); b.push({ x, y: GROUND - h, w, h, hp: 6, roof: pick(["#a63d2a", "#8f3322", "#b5532f"]), wallC: pick(["#e8dcc2", "#d9c7a3", "#cbb894"]) }); x += w + 6 + ((x * 3) % 24); }
  return b;
}
function startLevel(i) {
  const lv = LEVELS[i], side = save.side, obj = lv[side], st = save.st;
  const len = side === "titan" && obj.type === "breach" ? 900 : 1500;
  L = { i, lv, obj, side, t: 0, len, cam: 0, done: null, msg: "", msgT: 0, kills: 0, saved: 0, lost: 0, destroyed: 0, defeated: 0,
    blds: [], trees: [], titans: [], soldiers: [], civs: [], rocks: [], shots: [], spawnT: 1, eren: null, gate: null, tower: null, boss: null, waveKills: 0 };
  if (lv.bg === "city") L.blds = buildCity(len, i * 17 + 3);
  if (lv.bg === "forest") { for (let x = 40; x < len; x += 46 + (x % 30)) L.trees.push({ x, w: 14, y: -40, h: GROUND + 40 }); }
  if (lv.bg === "castle") { L.tower = { x: len / 2 - 30, y: GROUND - 150, w: 60, h: 150, hp: obj.hp || 999 }; L.blds.push({ x: L.tower.x, y: L.tower.y, w: 60, h: 150, hp: 999, roof: "#3a3a48", wallC: "#5a5a68", castle: true }); }
  if (side === "soldier") {
    L.p = { x: 80, y: GROUND - 13, vx: 0, vy: 0, f: 1, onG: true, hook: null, gas: st.gasMax, blades: st.bladesMax, dur: st.durMax, hp: Math.min(save.hp ?? st.hpMax, st.hpMax), inv: 0, slashT: 0,
      spears: st.spearsMax, flares: st.flaresMax, freeze: 0, killsSinceWind: 0 };
    if (lv.bg === "castle") { L.p.x = L.tower.x + 30; L.p.y = L.tower.y - 13; }
    L.supply = lv.bg === "city" ? { x: Math.round(len * 0.45), y: GROUND - 30, w: 40, h: 30 } : null;
    if (obj.type === "evacuate") { for (let k = 0; k < 18; k++) L.civs.push({ x: rand(200, len - 200), y: GROUND - 12, vx: 0, c: pick(["#7a5a8a", "#5a7a9a", "#9a6a4a", "#6a8a5a"]), state: "flee" }); L.boats = { x: 0, w: 50 }; }
    if (obj.type === "escort") L.eren = mkTitan("attack", 70, 120, { skin: "#b07a5a", hair: "#3b2a1e", speed: 14, hpE: 12, ally: true, boulder: true });
    if (obj.type === "boss") L.boss = mkTitan(obj.boss, obj.boss === "beast" ? 90 : 72, len - 120, { napeHP: obj.boss === "beast" ? 3 : 4, boss: true });
    if (obj.type === "survive" && obj.boss) { L.boss = mkTitan(obj.boss, 72, -60, { napeHP: 999, boss: true, chaser: true, speed: 30 }); L.boss.face = 1; }  // she comes from behind
    if (L.boss) L.titans.push(L.boss); if (L.eren) L.titans.push(L.eren);
    L.timeLeft = obj.time || 0;
  } else {
    const T0 = TITANS[save.tkey];
    L.p = mkTitan(T0.kind, st.h, 120, { skin: T0.skin, hair: "#3b2a1e", speed: st.speed, player: true });
    L.p.hp = Math.min(save.hp ?? st.hpMax, st.hpMax); L.p.cd = 0; L.p.inv = 0; L.p.vy = 0; L.p.yo = 0; L.p.shieldLeft = st.shield; L.p.dash = 0; L.p.regenT = 0;
    if (obj.type === "breach") L.blds = [];  // you start in the open fields outside the Wall
    if (obj.type === "breach" || obj.type === "escape") L.gate = { x: len - 70, y: GROUND - 120, w: 50, h: 120, hp: obj.gateHp || 1, open: obj.type === "escape" };
    if (obj.type === "tower") L.towerHp = obj.hp;
    if (obj.type === "levi") { L.levi = mkSoldierAI(len - 60, 60, { boss: true, hp: 5, speed: 300, name: "Captain Levi", hair: "#15110e", cloak: "#2f6b3a" }); L.soldiers.push(L.levi); }
    L.timeLeft = obj.time || 0;
  }
  save.hp = undefined; go("level");
}
function mkTitan(kind, h, x, o = {}) {
  return { kind, h, x, face: -1, skin: o.skin || pick(["#e8b896", "#d9a07c", "#f0c7a8", "#c98f6a", "#e2ad8c"]), hair: o.hair || pick(["#3b2a1e", "#1e1712", "#8a6a3a", "#5a4030", null]),
    fat: o.fat || rand(0.8, 1.4), headK: rand(0.9, 1.35), phase: rand(0, 7), speed: o.speed || rand(18, 38), napeHP: o.napeHP || 1, hpE: o.hpE || 0, hpMax: o.hpE || 0,
    stun: 0, swing: 0, grabCd: rand(0.5, 2), flash: 0, hardened: 0, hardenCd: 4, throwCd: 3, dead: false, moving: true, ally: !!o.ally, boss: !!o.boss, chaser: !!o.chaser,
    boulder: !!o.boulder, player: !!o.player, walkRate: o.player ? 5 : 3 + Math.random() * 2 };
}
function mkSoldierAI(x, y, o = {}) { return { x, y, vx: 0, vy: 0, f: -1, hp: o.hp || 1, boss: !!o.boss, speed: o.speed || rand(120, 190), state: "approach", t: rand(0, 2), hook: null, name: o.name, hair: o.hair || pick(["#4a3020", "#15110e", "#c9a56a", "#8a6a46"]), cloak: o.cloak || pick(["#2f6b3a", "#8f2f26", "#2e6f7a", "#7a5a36"]), cool: 0 }; }

function say(m, tt = 2.2) { L.msg = m; L.msgT = tt; }

/* ================================================================ LEVEL: soldier update */
function anchorAt(x, y) {
  if (y < -30) return null;
  for (const b of L.blds) if (x >= b.x && x <= b.x + b.w && y >= b.y - 4 && y <= GROUND) return { kind: "b" };
  for (const tr of L.trees) if (x >= tr.x && x <= tr.x + tr.w) return { kind: "tree" };
  for (const e of L.titans) if (!e.dead) { const b = titanBody(e); if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return { kind: "titan", e, ox: x - e.x, oy: y - GROUND }; }
  if (L.lv.wall && y > 96 && y < 140 && Math.random() < 0) return null;
  return null;
}
function updSoldier(dt) {
  const p = L.p, st = save.st, wx = mouse.x + L.cam, wy = mouse.y;
  p.inv = Math.max(0, p.inv - dt); p.slashT = Math.max(0, p.slashT - dt); p.freeze = Math.max(0, p.freeze - dt);
  const left = keys.KeyA || keys.ArrowLeft, right = keys.KeyD || keys.ArrowRight, up = keys.KeyW || keys.Space || keys.ArrowUp;
  const spd = 95 * st.speed;
  // hook
  if (mouse.lp && p.gas > 0) { const dx = wx - p.x, dy = wy - (p.y + 6), d = Math.hypot(dx, dy) || 1; p.hook = { st: "fly", x: p.x, y: p.y + 6, dx: dx / d, dy: dy / d, dist: 0, aim: d }; SFX.hook(); }
  if (!mouse.l && p.hook) p.hook = null;
  if (p.hook && p.hook.st === "fly") {
    for (let k = 0; k < 4; k++) {
      p.hook.x += p.hook.dx * 900 * dt / 4; p.hook.y += p.hook.dy * 900 * dt / 4; p.hook.dist += 900 * dt / 4;
      // the anchor bites where you clicked (a wall, a tree, a titan), or into a titan crossing the line on the way
      let a = anchorAt(p.hook.x, p.hook.y); if (a && a.kind !== "titan" && p.hook.dist < p.hook.aim - 2) a = null;
      if (a) { Object.assign(p.hook, { st: "on", a, len: Math.hypot(p.hook.x - p.x, p.hook.y - p.y - 6) }); p.gas -= 2 * st.gasUse; break; }
      if (p.hook.dist > st.hookLen || p.hook.y > GROUND) { p.hook = null; break; }
    }
  }
  if (p.hook && p.hook.st === "on" && p.hook.a.kind === "titan") { const e = p.hook.a.e; if (e.dead) p.hook = null; else { p.hook.x = e.x + p.hook.a.ox * (e.face === p.hook.a.face0 ? 1 : 1); p.hook.y = GROUND + p.hook.a.oy; } }
  const hooked = p.hook && p.hook.st === "on";
  // movement
  if (p.onG) { p.vx = left ? -spd : right ? spd : p.vx * 0.7; if (up && !hooked) { p.vy = -200; p.onG = false; } }
  else { if (left) p.vx -= 260 * dt; if (right) p.vx += 260 * dt; }
  if (left) p.f = -1; if (right) p.f = 1;
  if (keys.ShiftLeft || keys.ShiftRight) { if (p.gas > 0) { const dir = left ? -1 : right ? 1 : p.f; p.vx += dir * 520 * dt; p.vy -= 160 * dt; p.gas -= 22 * st.gasUse * dt; if (Math.random() < 0.6) puff(p.x - dir * 4, p.y + 8, 1, "#e8e8f0", 8, 0.4); } }
  p.vy += 560 * dt;
  if (hooked) {
    const ax = p.hook.x, ay = p.hook.y, dx = p.x - ax, dy = p.y + 6 - ay, d = Math.hypot(dx, dy) || 1;
    if (up && p.gas > 0) { p.hook.len = Math.max(8, p.hook.len - 220 * dt); p.vx -= dx / d * 520 * dt; p.vy -= dy / d * 520 * dt; p.gas -= 14 * st.gasUse * dt; if (Math.random() < 0.5) puff(p.x, p.y + 8, 1, "#e8e8f0", 6, 0.4); }
    if (d > p.hook.len) { const nx = dx / d, ny = dy / d; p.x = ax + nx * p.hook.len; p.y = ay + ny * p.hook.len - 6; const vr = p.vx * nx + p.vy * ny; if (vr > 0) { p.vx -= vr * nx; p.vy -= vr * ny; } }
    p.f = p.vx >= 0 ? 1 : -1; p.onG = false;
  }
  const sp = Math.hypot(p.vx, p.vy), mx = 430; if (sp > mx) { p.vx *= mx / sp; p.vy *= mx / sp; }
  p.x += p.vx * dt; p.y += p.vy * dt;
  // collide: ground and rooftops (land from above)
  p.onG = false;
  if (p.y + 13 >= GROUND) { p.y = GROUND - 13; p.vy = Math.min(0, p.vy); p.onG = true; }
  for (const b of L.blds) if (p.vy >= 0 && p.x > b.x && p.x < b.x + b.w && p.y + 13 >= b.y && p.y + 13 - p.vy * dt <= b.y + 2) { p.y = b.y - 13; p.vy = 0; p.onG = true; }
  if (L.gateWall) {} p.x = clamp(p.x, 4, L.len - 4); if (p.y < -60) { p.y = -60; p.vy = 0; }
  // slash
  if ((pressed.KeyJ || mouse.rp) && p.slashT <= 0) {
    p.slashT = 0.22;
    if (p.dur <= 0) { say(p.blades > 0 ? "Blades dull! Press R" : "No blades left! Resupply at the supply HQ"); }
    else { SFX.slash(); p.dur--; const reach = 14 * st.reach;
      const box = { x: p.f > 0 ? p.x - 3 : p.x - reach - 3, y: p.y - 6, w: reach + 6, h: 26 };
      for (const e of L.titans) { if (e.dead || e.ally) continue;
        if (hit(box, napeBox(e, st.napeBonus))) {
          if (e.hardened > 0) { sparks(p.x + p.f * 8, p.y + 4, 10); say("Crystal! Wait for the hardening to fade"); continue; }
          e.napeHP -= st.dmg; e.flash = 0.15; sparks(p.x + p.f * 8, p.y + 4); puff(e.x, GROUND - e.h * 0.75, 6);
          if (e.chaser) { e.stun = 2.5; say("Staggered her! Keep moving"); e.napeHP = 999; }
          else if (e.napeHP <= 0) killTitan(e);
          else say(`Nape cut! ${e.napeHP} more`);
        } else if (hit(box, titanBody(e))) { e.stun = Math.max(e.stun, 0.4); sparks(p.x + p.f * 8, p.y + 4, 3); }
      }
    }
  }
  if (pressed.KeyR) { if (p.blades > 0 && p.dur < st.durMax) { p.blades--; p.dur = st.durMax; say("Fresh blades"); SFX.ui(); } else if (p.blades <= 0) say("Out of blade sets: find the supply HQ"); }
  if (pressed.KeyF && p.flares > 0) { p.flares--; p.freeze = 2.5; for (let i = 0; i < 3; i++) L.shots.push({ x: p.x, y: p.y, vx: rand(-30, 30), vy: -260, flare: true, t: 0, c: pick(["#ff5a3a", "#5fbf7a", "#ffe066"]) }); say("Signal flare: titans hesitate"); }
  if (pressed.KeyK && p.spears > 0) { p.spears--; const dx = wx - p.x, dy = wy - p.y, d = Math.hypot(dx, dy) || 1; L.shots.push({ x: p.x, y: p.y + 4, vx: dx / d * 420, vy: dy / d * 420, spear: true, t: 0 }); SFX.hook(); }
  // supply HQ
  if (L.supply && hit({ x: p.x - 3, y: p.y, w: 6, h: 13 }, L.supply)) { if (p.gas < st.gasMax || p.blades < st.bladesMax) { p.gas = st.gasMax; p.blades = st.bladesMax; p.dur = st.durMax; say("Resupplied: gas and blades refilled"); SFX.up(); } }
  // evac boats
  if (L.boats && p.x < 40 && L.msgT <= 0) say("The boats: lead people here");
  L.cam = clamp(p.x - W / 2 + p.vx * 0.15, 0, L.len - W);
  p.gas = clamp(p.gas, 0, st.gasMax);
}
function killTitan(e) {
  e.dead = true; e.deadT = 0; L.kills++; save.kills++; SFX.kill(); puff(e.x, GROUND - e.h * 0.6, 26, "#f4f1ea", 40, 2.2);
  say(pick(["Clean cut!", "Nape severed!", "One down!", "For humanity!"]));
  const p = L.p; if (save.st.windKills && ++p.killsSinceWind >= save.st.windKills) { p.killsSinceWind = 0; if (p.hp < save.st.hpMax) { p.hp++; say("Second wind: +1 heart"); } }
}
function titansAI(dt) {
  const obj = L.obj, p = L.p;
  // spawns
  L.spawnT -= dt;
  const alive = L.titans.filter((e) => !e.dead && !e.ally && !e.boss).length;
  const cap = obj.type === "kill" ? 4 : obj.type === "evacuate" ? 4 : obj.horde ? 6 : obj.type === "escort" ? 4 : obj.type === "boss" ? 2 : obj.type === "survive" ? 2 : 0;
  if (L.spawnT <= 0 && alive < cap) { L.spawnT = rand(3, 6);
    const fromLeft = obj.horde ? Math.random() < 0.5 : false;
    const e = mkTitan("pure", rand(34, 66), fromLeft ? Math.max(-20, L.cam - 40) : Math.min(L.len + 20, L.cam + W + 40)); e.face = fromLeft ? 1 : -1; L.titans.push(e); }
  for (const e of L.titans) {
    if (e.dead) { e.deadT += dt; continue; }
    e.flash = Math.max(0, e.flash - dt); e.swing = Math.max(0, e.swing - dt * 2); e.stun = Math.max(0, e.stun - dt);
    if (e.ally) { // Eren carries the boulder to the gate
      e.moving = true; e.face = 1; e.x += e.speed * dt; continue;
    }
    // target: player, or civilians, or Eren
    let tx = p.x, prey = null;
    if (L.civs.length) { let best = Math.abs(p.x - e.x) < 120 ? null : null; for (const c of L.civs) if (c.state === "flee" && (!best || Math.abs(c.x - e.x) < Math.abs(best.x - e.x))) best = c; if (best && Math.abs(best.x - e.x) < Math.abs(p.x - e.x) + 40) { tx = best.x; prey = best; } }
    if (L.eren && !L.eren.dead && Math.abs(L.eren.x - e.x) < Math.abs(p.x - e.x) + 60) { tx = L.eren.x; prey = L.eren; }
    if (p.freeze > 0 || e.stun > 0) { e.moving = false; continue; }
    e.face = tx > e.x ? 1 : -1;
    const reachX = e.h * 0.35;
    if (Math.abs(tx - e.x) > reachX * 0.7) { e.moving = true; e.x += e.face * e.speed * (e.chaser ? 2.2 : 1) * dt; } else e.moving = false;
    // the Female Titan hardens; the Beast throws rock
    if (e.kind === "female") { e.hardenCd -= dt; if (e.hardened > 0) e.hardened -= dt; else if (e.hardenCd <= 0) { e.hardened = 2.2; e.hardenCd = rand(4, 6); } }
    if (e.kind === "beast") { e.moving = Math.abs(p.x - e.x) < 260 ? false : e.moving; e.throwCd -= dt; if (e.throwCd <= 0) { e.throwCd = rand(1.4, 2.4); e.swing = 1;
      for (let k = 0; k < 4; k++) { const tt = rand(0.7, 1.1), txp = p.x + rand(-40, 40); L.rocks.push({ x: e.x, y: GROUND - e.h * 0.8, vx: (txp - e.x) / tt, vy: -180 + rand(-40, 20), t: 0 }); } SFX.boom(); } }
    // grab
    e.grabCd -= dt;
    if (prey && prey !== p && Math.abs(prey.x - e.x) < reachX && e.grabCd <= 0) {
      e.swing = 1; e.grabCd = 1.6;
      if (prey === L.eren) { prey.hpE -= 1; prey.flash = 0.2; say("Eren is taking hits!"); }
      else { prey.state = "lost"; L.lost++; puff(prey.x, prey.y, 4, "#c0392b", 10, 0.6); }
    }
    const pb = { x: p.x - 3, y: p.y, w: 6, h: 13 };
    const grabZone = { x: e.face > 0 ? e.x : e.x - reachX, y: GROUND - e.h * 0.8, w: reachX, h: e.h * 0.7 };
    if (e.grabCd <= 0 && hit(pb, grabZone)) { e.swing = 1; e.grabCd = e.boss ? 1.1 : 1.8; if (p.inv <= 0) hurtSoldier(e.face); }
  }
  L.titans = L.titans.filter((e) => !e.dead || e.deadT < 2.5);
  // rocks
  for (const r of L.rocks) { r.t += dt; r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 300 * dt;
    if (!r.hit && p.inv <= 0 && Math.abs(r.x - p.x) < 6 && Math.abs(r.y - p.y - 6) < 9) { r.hit = true; hurtSoldier(r.vx > 0 ? 1 : -1); }
    if (r.y > GROUND) { r.hit = true; puff(r.x, GROUND - 2, 4, "#a99d85", 20, 0.6); } }
  L.rocks = L.rocks.filter((r) => !r.hit && r.t < 4);
}
function hurtSoldier(dir) {
  const p = L.p; p.hp--; p.inv = 1.4; p.vx = dir * 240; p.vy = -180; p.hook = null; SFX.hurt(); say(p.hp > 0 ? "Grabbed! You tore free" : "...");
}
function civsAI(dt) {
  for (const c of L.civs) {
    if (c.state !== "flee") continue;
    // civilians run for the boats, faster when the player is near (you lead them)
    const near = Math.abs(c.x - L.p.x) < 70; c.vx = -(near ? 60 : 18); c.x += c.vx * dt;
    if (c.x < 40) { c.state = "saved"; L.saved++; SFX.ui(); }
  }
}
function shotsUpd(dt) {
  for (const s of L.shots) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.flare) s.vy += 60 * dt;
    if (s.spear) { for (const e of L.titans) if (!e.dead && !e.ally && hit({ x: s.x - 2, y: s.y - 2, w: 4, h: 4 }, titanBody(e))) {
      s.done = true; SFX.boom(); puff(s.x, s.y, 16, "#ffb070", 40, 0.8);
      if (e.hardened > 0) { say("The crystal held!"); break; }
      e.napeHP -= e.boss ? 1 : 2; e.stun = 1.5; if (e.chaser) { e.napeHP = 999; e.stun = 3; } else if (e.napeHP <= 0) killTitan(e); break; } }
    if (s.cannon) { const p = L.p; const b = titanBody(p); if (hit({ x: s.x - 2, y: s.y - 2, w: 4, h: 4 }, b)) { s.done = true; SFX.boom(); puff(s.x, s.y, 10, "#c8c0b0", 30, 0.7); if (p.inv <= 0) { p.hp -= 0.5; p.inv = 0.4; } } }
    if (s.rock) { for (const so of L.soldiers) if (so.hp > 0 && Math.abs(so.x - s.x) < 6 && Math.abs(so.y - s.y) < 8) { downSoldier(so); s.done = true; } }
    if (s.y > GROUND) { if (s.rock) puff(s.x, GROUND - 2, 4, "#a99d85", 20, 0.6); s.done = true; } }
  L.shots = L.shots.filter((s) => !s.done && s.t < 4);
}

/* ================================================================ LEVEL: titan-player update */
function updTitanPlayer(dt) {
  const p = L.p, st = save.st, T0 = TITANS[save.tkey], obj = L.obj;
  p.inv = Math.max(0, p.inv - dt); p.cd = Math.max(0, p.cd - dt); p.swing = Math.max(0, p.swing - dt * 2.2); p.hardened = Math.max(0, p.hardened - dt); p.flash = Math.max(0, p.flash - dt); p.dash = Math.max(0, p.dash - dt);
  const left = keys.KeyA || keys.ArrowLeft, right = keys.KeyD || keys.ArrowRight;
  let v = 0; if (left) { v = -1; p.face = -1; } if (right) { v = 1; p.face = 1; }
  const sprint = save.tkey === "cart" && p.dash > 0 ? 2 : 1;
  p.moving = v !== 0; p.x += v * st.speed * sprint * dt;
  if (p.dash > 0 && save.tkey === "armored") { p.x += p.face * 260 * dt; smashAt(p.x + p.face * p.h * 0.2, 2 * st.dmg * dt * 6); }
  if (p.dash > 0 && save.tkey === "jaw") { p.x += p.face * 300 * dt; }
  // jump
  if ((pressed.KeyW || pressed.Space) && p.yo === 0) p.vy = -Math.sqrt(p.h) * 22;
  p.vy += 600 * dt; p.yo = Math.min(0, p.yo + p.vy * dt); if (p.yo === 0) p.vy = 0;
  p.x = clamp(p.x, 20, L.len - 20);
  if (L.gate && !L.gate.open) p.x = Math.min(p.x, L.gate.x - p.h * 0.15);
  // swipe
  if ((pressed.KeyJ || mouse.lp) && p.swing <= 0) { p.swing = 1; SFX.slash();
    const reach = p.h * 0.55 * st.reach, zone = { x: p.face > 0 ? p.x : p.x - reach, y: GROUND - p.h * 0.95, w: reach, h: p.h * 0.9 };
    for (const so of L.soldiers) if (so.hp > 0 && hit({ x: so.x - 4, y: so.y - 2, w: 8, h: 16 }, zone)) { so.hp -= so.boss ? 1 : st.dmg; if (so.hp <= 0) downSoldier(so); else { so.state = "flee"; so.t = 1.2; say(`Levi dodges! ${so.hp} left`); so.vx = p.face * 300; SFX.hurt(); } }
    smashAt(p.x + p.face * reach * 0.6, 2 * st.dmg);
  }
  // special
  if ((pressed.KeyK || mouse.rp) && p.cd <= 0) {
    p.cd = 6 * st.cdMul; SFX.boom();
    const k = save.tkey;
    if (k === "colossal") { puff(p.x, GROUND - p.h * 0.6, 40, "#f4f1ea", 90, 1.6); for (const so of L.soldiers) if (so.hp > 0 && Math.hypot(so.x - p.x, so.y - (GROUND - p.h * 0.6)) < p.h * 0.7) downSoldier(so); smashAt(p.x + p.face * 30, 8 * st.dmg); say("Steam blast!"); }
    if (k === "armored") { p.dash = 0.8; say("Charge!"); }
    if (k === "female") { p.hardened = 3; say("Nape hardened"); }
    if (k === "beast" || st.rocks) { const n = Math.max(st.rocks, k === "beast" ? 3 : 0); for (let i = 0; i < n; i++) { const tx = mouse.x + L.cam + rand(-20, 20), ty = mouse.y, sx = p.x, sy = GROUND - p.h * 0.85, tt = 0.6; L.shots.push({ x: sx, y: sy, vx: (tx - sx) / tt, vy: (ty - sy) / tt - 150 * tt, rock: true, t: 0 }); } if (k === "beast") say("Pitch!"); }
    if (k === "cart") { p.dash = 3; say("Sprint!"); }
    if (k === "jaw") { p.dash = 0.4; p.vy = -180; say("Bite leap!"); setTimeout(() => { if (!L) return; for (const so of L.soldiers) if (so.hp > 0 && Math.abs(so.x - p.x) < 40) downSoldier(so); }, 300); }
  }
  // regen
  if (st.regen) { p.regenT += dt; if (p.regenT > 20) { p.regenT = 0; if (p.hp < st.hpMax) { p.hp = Math.min(st.hpMax, p.hp + 1); say("Regenerated"); } } }
  L.cam = clamp(p.x - W / 2, 0, L.len - W);
}
function smashAt(x, dmg) {
  for (const b of L.blds) if (!b.down && !b.castle && x > b.x - 6 && x < b.x + b.w + 6) { b.hp -= dmg; puff(x, b.y + 10, 3, "#c9b79c", 20, 0.6); if (b.hp <= 0) { b.down = true; L.destroyed++; SFX.boom(); puff(b.x + b.w / 2, b.y + b.h / 2, 18, "#c9b79c", 40, 1.2); } }
  if (L.gate && !L.gate.open && x > L.gate.x - 30) { L.gate.hp -= dmg; puff(L.gate.x, GROUND - 40, 4, "#a99d85", 25, 0.7); if (L.gate.hp <= 0) { L.gate.open = true; SFX.boom(); puff(L.gate.x + 20, GROUND - 60, 40, "#c9b79c", 60, 2); } }
  if (L.tower && L.towerHp > 0 && x > L.tower.x - 10 && x < L.tower.x + L.tower.w + 10) { L.towerHp -= dmg; puff(x, L.tower.y + 60, 3, "#8a8a98", 20, 0.6); if (L.towerHp <= 0) { SFX.boom(); puff(L.tower.x + 30, L.tower.y + 60, 40, "#8a8a98", 60, 2); L.blds = L.blds.filter((b) => !b.castle); } }
}
function downSoldier(so) { so.hp = 0; so.downT = 0; L.defeated++; save.kills++; SFX.kill(); sparks(so.x, so.y, 6); }
function soldiersAI(dt) {
  const p = L.p, obj = L.obj;
  L.spawnT -= dt;
  const alive = L.soldiers.filter((s) => s.hp > 0 && !s.boss).length, cap = obj.type === "levi" ? 2 : obj.type === "defeat" ? 5 : 6;
  if (L.spawnT <= 0 && alive < cap) { L.spawnT = rand(1.2, 2.6); const sx = p.x + pick([-1, 1]) * rand(200, 260); L.soldiers.push(mkSoldierAI(clamp(sx, 10, L.len - 10), rand(30, 120))); }
  const nape = napeBox(p), nx = nape.x + nape.w / 2, ny = nape.y + nape.h / 2 + p.yo;
  for (const s of L.soldiers) {
    if (s.hp <= 0) { s.downT += dt; s.vy += 400 * dt; s.y = Math.min(GROUND - 12, s.y + s.vy * dt); continue; }
    s.t -= dt; s.cool = Math.max(0, s.cool - dt);
    let tx, ty;
    if (s.state === "flee") { tx = s.x + (s.x > p.x ? 120 : -120); ty = 40; if (s.t <= 0) s.state = "approach"; }
    else { const side = -p.face; tx = nx + side * 14 + Math.sin(L.t * 3 + s.t) * 10; ty = ny - 10 + Math.cos(L.t * 2 + s.t) * 8; // circle in from behind
      if (Math.hypot(s.x - nx, s.y - ny) < (s.boss ? 30 : 22) && s.cool <= 0) s.state = "attack"; }
    if (s.state === "attack") { tx = nx; ty = ny; if (Math.hypot(s.x - nx, s.y - ny) < 6) {
      s.state = "flee"; s.t = s.boss ? 1 : 1.6; s.cool = 2;
      if (p.hardened > 0) { sparks(nx, ny, 10); say("The crystal held!"); }
      else if (p.shieldLeft > 0) { p.shieldLeft--; sparks(nx, ny, 10); say("Crystal nape blocked a cut"); }
      else if (p.inv <= 0) { p.hp -= s.boss ? 1 : 0.5; p.inv = 0.6; p.flash = 0.2; SFX.hurt(); say(s.boss ? "Levi cut your nape!" : "A blade bit into your nape!"); } } }
    const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy) || 1;
    s.vx += dx / d * s.speed * 3 * dt; s.vy += dy / d * s.speed * 3 * dt;
    const sp = Math.hypot(s.vx, s.vy); if (sp > s.speed) { s.vx *= s.speed / sp; s.vy *= s.speed / sp; }
    s.x += s.vx * dt; s.y += s.vy * dt; s.y = Math.min(s.y, GROUND - 13); s.f = s.vx >= 0 ? 1 : -1;
    // ODM anchor line toward the nearest roof or the titan's body
    s.anchor = { x: s.x + s.f * 30, y: Math.max(0, s.y - 40) };
  }
  L.soldiers = L.soldiers.filter((s) => s.hp > 0 || s.downT < 1.5);
  // Garrison cannons on the wall-top during the breach
  if (obj.type === "breach") { L.cannonT = (L.cannonT || 2) - dt; if (L.cannonT <= 0 && L.gate && !L.gate.open) { L.cannonT = rand(1.2, 2.2); const sx = L.gate.x + 10, sy = GROUND - 122, tt = 0.9, tx = p.x + rand(-10, 10), ty = GROUND - p.h * 0.6;
    L.shots.push({ x: sx, y: sy, vx: (tx - sx) / tt, vy: (ty - sy) / tt - 100 * tt * 0, cannon: true, t: 0 }); beep(90, 0.15, "square", 0.04); } }
}

/* ================================================================ LEVEL: rules, win/lose */
function checkLevel(dt) {
  const o = L.obj, p = L.p;
  if (L.side === "soldier") {
    if (p.hp <= 0) return lose("You were grabbed. The Walls need you: try again.");
    if (o.type === "evacuate") { if (L.saved >= o.need) return win(); if (L.lost > o.allowLost) return lose("Too many civilians lost."); if (!L.civs.some((c) => c.state === "flee") && L.saved < o.need) return lose("Not enough people reached the boats."); }
    if (o.type === "kill" && L.kills >= o.need) return win();
    if (o.type === "escort") { if (L.eren.hpE <= 0) return lose("Eren went down. The gate stays open."); if (L.eren.x >= L.len - 120) { L.eren.boulder = false; puff(L.eren.x + 20, GROUND - 60, 40, "#c9b79c", 60, 2); return win(); } }
    if (o.type === "survive") { L.timeLeft -= dt; if (L.timeLeft <= 0) return win(); }
    if (o.type === "boss" && L.boss.dead) return win();
  } else {
    if (p.hp <= 0) return lose("Your nape was cut. The Warrior falls.");
    if (o.type === "breach" && L.gate.open) return win();
    if (o.type === "destroy" && L.destroyed >= o.need) return win();
    if (o.type === "survive") { L.timeLeft -= dt; if (L.timeLeft <= 0) return win(); }
    if (o.type === "defeat" && L.defeated >= o.need) return win();
    if (o.type === "escape" && p.x >= L.len - 60) return win();
    if (o.type === "tower" && L.towerHp <= 0) return win();
    if (o.type === "levi" && L.levi.hp <= 0) return win();
  }
}
function win() { L.done = "win"; L.doneT = 0; SFX.up(); }
function lose(why) { L.done = "lose"; L.why = why; L.doneT = 0; SFX.hurt(); }

/* ================================================================ LEVEL: draw */
function drawLevel(t) {
  const cam = Math.round(L.cam), night = !!L.lv.night;
  drawSky(night, t);
  if (L.lv.wall) drawFarWall(cam, night);
  if (L.lv.bg === "forest" || L.lv.bg === "castle") drawFarTrees(cam, night);
  drawGround(cam, night, L.lv.bg === "forest" || L.lv.bg === "castle");
  for (const b of L.blds) { const x = b.x - cam; if (x < -b.w - 30 || x > W + 30) continue; if (b.down) drawRubble(x, b.w, night); else if (b.castle) drawCastle(b, x, night); else drawBuilding(b, x, night); }
  for (const tr of L.trees) { const x = tr.x - cam; if (x < -40 || x > W + 40) continue; drawGiantTree(x, tr.x | 0, night); }
  if (L.supply) drawSupply(L.supply, L.supply.x - cam, night);
  if (L.boats) drawBoats(cam, t);
  if (L.gate) drawGate(L.gate.x - cam, L.gate.open, false, night);
  if (L.obj.type === "escort") { drawGate(L.len - 120 - cam + 36, false, true, night); T("THE BREACHED GATE", L.len - 120 - cam + 61, GROUND - 146, { size: 4, align: "center" }); }
  g.save(); g.translate(-cam, 0);
  // titans
  for (const e of L.titans) { if (e.dead) { g.globalAlpha = Math.max(0, 1 - e.deadT / 2.5); const sv = e.h; e.h = sv * Math.max(0.3, 1 - e.deadT / 3); drawTitan(e, t); e.h = sv; g.globalAlpha = 1; if (Math.random() < 0.5) puff(e.x, GROUND - e.h * 0.4 * (1 - e.deadT / 3), 1, "#f4f1ea", 15, 1.4); } else drawTitan(e, t); }
  if (L.side === "titan") { const p = L.p; g.translate(0, p.yo); drawTitan(p, t); if (p.inv > 0 && Math.sin(t * 40) > 0) { g.globalAlpha = 0.3; R(p.x - p.h * 0.2, GROUND - p.h, p.h * 0.4, p.h, "#fff"); g.globalAlpha = 1; } g.translate(0, -p.yo); }
  // civilians
  for (const c of L.civs) if (c.state === "flee") drawCivilian(c.x, c.y, c.c, t + c.x);
  // soldiers (AI)
  for (const s of L.soldiers) { if (s.hp > 0) { g.strokeStyle = "#2a2a2a"; g.lineWidth = PX; g.beginPath(); g.moveTo(s.x, s.y + 6); g.lineTo(s.anchor.x, s.anchor.y); g.stroke(); }
    g.globalAlpha = s.hp > 0 ? 1 : Math.max(0, 1 - s.downT / 1.5); drawSoldier(s.x, s.y, s.f, s.cloak, s.hair, { t: t + s.t, air: true, slash: s.state === "attack" }); g.globalAlpha = 1;
    if (s.boss && s.hp > 0) T("LEVI", s.x - cam, s.y - 8, { size: 3.6, align: "center", color: "#ffe9b0" }); }
  // player soldier
  if (L.side === "soldier") { const p = L.p;
    if (p.hook) { g.strokeStyle = "#1b1410"; g.lineWidth = PX * 1.5; g.beginPath(); g.moveTo(p.x, p.y + 7); g.lineTo(p.hook.x, p.hook.y); g.stroke(); R(p.hook.x - 0.8, p.hook.y - 0.8, 1.6, 1.6, "#cfd8e8"); }
    if (!(p.inv > 0 && Math.sin(t * 40) > 0)) drawSoldier(p.x, p.y, p.f, save.side === "soldier" ? TROOPS[save.troop].cloak : "#2f6b3a", CHARS[save.troop][save.ci].hair, { t, run: p.onG && Math.abs(p.vx) > 10, air: !p.onG, slash: p.slashT > 0.08 });
    // nape hint on the nearest titan
    let near = null; for (const e of L.titans) if (!e.dead && !e.ally && (!near || Math.abs(e.x - p.x) < Math.abs(near.x - p.x))) near = e;
    if (near && Math.abs(near.x - p.x) < 140) { const n = napeBox(near, save.st.napeBonus); if (Math.sin(t * 8) > 0) { g.lineWidth = PX * 2; g.strokeStyle = near.hardened > 0 ? "#bfe6ff" : "#ffe066"; g.strokeRect(n.x - 0.5, n.y - 0.5, n.w + 1, n.h + 1); } }
  }
  // rocks, shots
  const rock = (x, y, r) => renderParts([{ p: () => pBlob([x - r, y, x - r * 0.6, y - r, x + r * 0.5, y - r * 0.9, x + r, y + r * 0.1, x + r * 0.4, y + r, x - r * 0.5, y + r * 0.8]), c: "#9a917e", d: "#5e5749", lx: r * 0.3, ly: -r * 0.3 }], PX);
  for (const r of L.rocks) rock(r.x, r.y, 3);
  for (const s of L.shots) { if (s.flare) { g.globalAlpha = 0.3; pEll(s.x, s.y, 4, 4); g.fillStyle = s.c; g.fill(); g.globalAlpha = 1; pEll(s.x, s.y, 1.4, 1.4); g.fill(); puff(s.x, s.y, 1, s.c, 4, 0.5); } else if (s.spear) { const a = Math.atan2(s.vy, s.vx); pCap(s.x - Math.cos(a) * 3, s.y - Math.sin(a) * 3, s.x + Math.cos(a) * 2, s.y + Math.sin(a) * 2, 0.6, 0.9); g.fillStyle = "#8d939b"; g.fill(); g.strokeStyle = INK; g.lineWidth = PX; g.stroke(); R(s.x + Math.cos(a) * 2 - 0.5, s.y + Math.sin(a) * 2 - 0.5, 1, 1, "#ffb070"); puff(s.x - Math.cos(a) * 3, s.y - Math.sin(a) * 3, 1, "#d8d0c0", 4, 0.4); }
    else if (s.cannon) { pEll(s.x, s.y, 2, 2); g.fillStyle = "#26262a"; g.fill(); R(s.x - 1, s.y - 1, PX * 2, PX * 2, "#8a8a96"); } else if (s.rock) rock(s.x, s.y, 3); }
  g.restore();
  drawParts(cam);
  if (night) { g.globalAlpha = 0.25; R(0, 0, W, H, "#0a0a20"); g.globalAlpha = 1; }
  drawHUD(t);
}
function drawHUD(t) {
  const p = L.p, st = save.st;
  panelBox(2, 2, 160, 30, "#1b1410");
  for (let i = 0; i < st.hpMax; i++) { const full = p.hp >= i + 1, half = !full && p.hp > i; R(7 + i * 9, 7, 7, 6, full ? "#c0392b" : half ? "#7a2a20" : "#3a2a22"); R(8 + i * 9, 6, 2, 1, full ? "#c0392b" : "#3a2a22"); R(11 + i * 9, 6, 2, 1, full ? "#c0392b" : "#3a2a22"); }
  if (L.side === "soldier") {
    R(7, 16, 60, 4, "#3a2a22"); R(7, 16, 60 * p.gas / st.gasMax, 4, "#9fc2d6"); T("GAS", 70, 15, { size: 3.6, color: "#9fc2d6" });
    R(7, 23, 60, 4, "#3a2a22"); R(7, 23, 60 * p.dur / st.durMax, 4, "#e8f0ff"); T(`BLADES x${p.blades}`, 70, 22, { size: 3.6 });
    T(`SPEAR ${p.spears}  FLARE ${p.flares}`, 108, 15, { size: 3.4, color: "#bfb197" });
  } else {
    R(7, 18, 60, 4, "#3a2a22"); R(7, 18, 60 * (1 - p.cd / (6 * st.cdMul)), 4, "#e88a6a"); T(p.cd <= 0 ? "SPECIAL READY (K)" : "special", 70, 17, { size: 3.6, color: "#e88a6a" });
    if (p.shieldLeft) T(`crystal x${p.shieldLeft}`, 70, 25, { size: 3.4, color: "#bfe6ff" });
  }
  // objective
  const o = L.obj; let s = "";
  if (o.type === "evacuate") s = `Saved ${L.saved}/${o.need} · lost ${L.lost}/${o.allowLost + 1}`;
  if (o.type === "kill") s = `Titans killed ${L.kills}/${o.need}`;
  if (o.type === "escort") s = `Eren ${Math.max(0, L.eren.hpE)}/${L.eren.hpMax} · gate ${Math.max(0, Math.round((L.len - 120 - L.eren.x) / 10))}m`;
  if (o.type === "survive") s = `Hold on: ${Math.ceil(L.timeLeft)}s`;
  if (o.type === "boss") s = `${L.boss.kind === "female" ? "Female" : "Beast"} Titan nape: ${Math.max(0, L.boss.napeHP)}`;
  if (o.type === "breach") s = `Gate ${Math.max(0, Math.round(L.gate.hp))}/${o.gateHp}`;
  if (o.type === "destroy") s = `Buildings ${L.destroyed}/${o.need}`;
  if (o.type === "defeat") s = `Scouts down ${L.defeated}/${o.need}`;
  if (o.type === "escape") s = `Reach the Wall: ${Math.max(0, Math.round((L.len - 60 - p.x) / 10))}m`;
  if (o.type === "tower") s = `Tower ${Math.max(0, Math.round(L.towerHp))}/${o.hp}`;
  if (o.type === "levi") s = `Levi: ${L.levi.hp} hits left`;
  panelBox(W - 154, 2, 152, 18, "#1b1410"); T(s, W - 148, 8, { size: 4.2, color: "#ffe9b0" });
  T(`CH.${L.i + 1} ${L.lv.name}`, W / 2, 4, { size: 3.6, align: "center", color: "#bfb197" });
  if (L.msgT > 0) T(L.msg, W / 2, 40, { size: 5.5, align: "center", color: "#ffe9b0" });
  if (L.t < 4) TW(o.text, 60, 60, 44, { size: 4.6, color: "#f3ead6" });
  if (L.done) {
    g.globalAlpha = 0.6; R(0, 0, W, H, "#000"); g.globalAlpha = 1;
    panelBox(92, 66, 200, 80, "#1b1410", L.done === "win" ? "#5fbf7a" : "#c0392b");
    T(L.done === "win" ? "CHAPTER CLEAR" : "DEFEATED", W / 2, 76, { size: 9, align: "center", color: L.done === "win" ? "#5fbf7a" : "#e88a6a" });
    if (L.done === "lose") TW(L.why, 100, 96, 30, { size: 4.6 }); else T(L.side === "soldier" ? "Shinzou wo sasageyo!" : "For Marley.", W / 2, 98, { size: 5, align: "center", color: "#e0b450" });
    T("click / ENTER", W / 2, 130, { size: 4.2, align: "center", color: "#bfb197" });
  }
}

function sceneLevel(dt, t) {
  if (!L.done) {
    L.t += dt; L.msgT -= dt;
    if (pressed.Escape) { L = null; go("map"); return; }
    if (L.side === "soldier") { updSoldier(dt); titansAI(dt); civsAI(dt); }
    else { updTitanPlayer(dt); soldiersAI(dt); }
    shotsUpd(dt); updParts(dt); checkLevel(dt);
  } else { L.doneT += dt; updParts(dt); }
  drawLevel(t);
  if (L.done && L.doneT > 0.6 && anyConfirm()) {
    if (L.done === "win") { save.level = L.i + 1; save.rank = Math.min(save.rank + 1, 6); writeSave(); upPhase = 0; upOpts = null; go("promote"); }
    else { const i = L.i; startLevel(i); }
  }
}

/* ---------------- promotion + choose your upgrades */
let upPhase = 0, upOpts = null;
function scenePromote(dt, t) {
  R(0, 0, W, H, "#120d09");
  const ranks = save.side === "soldier" ? RANKS : TITAN_RANKS;
  T("PROMOTION", W / 2, 14, { size: 9, align: "center", color: "#e0b450" });
  ranks.forEach((r, i) => { const x = 18 + i * 51, on = i === save.rank, past = i < save.rank; panelBox(x, 40, 48, 28, on ? "#4a1f14" : "#1b1410", on ? "#e0b450" : past ? "#5fbf7a" : "#3a2e22"); TW(r, x + 4, 45, 9, { size: 3.4, color: on ? "#ffe9b0" : past ? "#a8d8b0" : "#6a5e4a" }); });
  T(`${save.name} is now ${ranks[save.rank]}.`, W / 2, 84, { size: 5.5, align: "center" });
  if (save.side === "soldier") { const p = save.st; if (p.heal) save.hp = undefined; }
  if (save.side === "soldier") { g.save(); g.translate(W / 2, 100); g.scale(3, 3); drawSoldier(0, 0, 1, TROOPS[save.troop].cloak, CHARS[save.troop][save.ci].hair, { t, run: true }); g.restore();
    T(`${TROOPS[save.troop].name} · emblem: ${TROOPS[save.troop].emblem}`, W / 2, 150, { size: 4.2, align: "center", color: "#9fc2d6" }); }
  else drawTitan({ x: W / 2, h: 90, face: 1, kind: TITANS[save.tkey].kind, skin: TITANS[save.tkey].skin, hair: "#3b2a1e", fat: 1, headK: 1, phase: 0, moving: true, swing: 0 }, t);
  T("click / ENTER: choose your upgrades", W / 2, H - 14, { size: 4.4, align: "center", color: "#bfb197" });
  if (anyConfirm() && sceneT > 0.4) go("upgrade");
}
function sceneUpgrade(dt, t) {
  R(0, 0, W, H, "#1b1410");
  const sol = save.side === "soldier";
  if (!upOpts) { const pool = upPhase === 0 ? (sol ? SOLDIER_WEAPONS : TITAN_WEAPONS) : (sol ? SOLDIER_TRAITS : TITAN_TRAITS); upOpts = pool.slice().sort(() => Math.random() - 0.5).slice(0, 3); }
  T(upPhase === 0 ? "CHOOSE A WEAPON UPGRADE" : "CHOOSE A CHARACTER UPGRADE", W / 2, 20, { size: 7, align: "center", color: upPhase === 0 ? "#9fc2d6" : "#e88a6a" });
  T(`step ${upPhase + 1} of 2`, W / 2, 34, { size: 4, align: "center", color: "#8a7a62" });
  const c = menu(upOpts.map((u) => ({ draw: (x, y, on) => { T(u.n, x + 6, y + 8, { size: 5, color: on ? "#ffe9b0" : "#e6dcc6" }); TW(u.d, x + 6, y + 22, 18, { size: 4, color: "#bfb197" }); upIcon(x + 57, y + 66, on, t); } })), 14, 60, 114, 90, 3);
  if (c >= 0) { const u = upOpts[c]; u.f(save.st); save.upgrades.push(u.n); SFX.up(); upOpts = null; sel = 0;
    if (upPhase === 0) { upPhase = 1; } else { if (save.side === "soldier" && save.st.heal) save.hp = undefined; writeSave(); go(save.level >= LEVELS.length ? "end" : "map"); } }
}
function upIcon(cx, cy, on, t) {  // a small pixel picture on each upgrade card
  const bob = on ? Math.round(Math.sin(t * 6)) : 0, sol = save.side === "soldier"; cy += bob;
  if (upPhase === 0 && sol) { for (const d of [-1, 1]) for (let i = 0; i < 18; i++) R(cx + d * (i - 9) - 1, cy - 9 + i, 2, 2, i < 4 ? "#5a3e25" : "#dfe6ee"); R(cx - 3, cy - 3, 6, 6, "#6f6a62"); }
  else if (upPhase === 0) { R(cx - 8, cy - 6, 16, 12, "#e8b896"); for (let i = 0; i < 4; i++) R(cx - 8 + i * 4, cy - 9, 3, 4, "#d9a07c"); R(cx - 10, cy - 2, 3, 6, "#d9a07c"); }
  else { R(cx - 7, cy - 6, 6, 6, "#c0392b"); R(cx + 1, cy - 6, 6, 6, "#c0392b"); R(cx - 7, cy - 2, 14, 5, "#c0392b"); R(cx - 5, cy + 3, 10, 3, "#c0392b"); R(cx - 2, cy + 6, 4, 2, "#c0392b"); R(cx - 5, cy - 5, 2, 2, "#ff8a7a"); }
}
function sceneEnd(dt, t) {
  drawSky(false, t); drawFarWall(t * 10, false); R(0, GROUND - 10, W, 30, "#5d5244");
  panelBox(60, 30, 264, 120, "#1b1410", "#e0b450");
  T("THE END OF THIS STORY", W / 2, 40, { size: 8, align: "center", color: "#e0b450" });
  const ranks = save.side === "soldier" ? RANKS : TITAN_RANKS;
  T(`${save.name} · ${ranks[save.rank]}`, W / 2, 62, { size: 5.5, align: "center" });
  T(`${save.kills} ${save.side === "soldier" ? "titans killed" : "soldiers defeated"}`, W / 2, 76, { size: 5, align: "center", color: "#bfb197" });
  TW(save.upgrades.join(" · "), 70, 92, 46, { size: 3.6, color: "#9fc2d6" });
  T("click: back to the map", W / 2, 136, { size: 4.2, align: "center", color: "#bfb197" });
  if (anyConfirm() && sceneT > 0.6) go("map");
}

/* ================================================================ main loop */
let last = performance.now(), T0 = last;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000), t = (now - T0) / 1000; last = now; sceneT += dt;
  g.setTransform(Q, 0, 0, Q, 0, 0); g.imageSmoothingEnabled = false; g.globalAlpha = 1;
  R(0, 0, W, H, "#120d09");
  switch (scene) {
    case "title": sceneTitle(dt, t); break; case "help": sceneHelp(dt, t); break; case "side": sceneSide(dt, t); break;
    case "troop": sceneTroop(dt, t); break; case "char": sceneChar(dt, t); break; case "titanpick": sceneTitanPick(dt, t); break;
    case "story": sceneStory(dt, t); break; case "map": sceneMap(dt, t); break; case "level": sceneLevel(dt, t); break;
    case "promote": scenePromote(dt, t); break; case "upgrade": sceneUpgrade(dt, t); break; case "end": sceneEnd(dt, t); break;
  }
  if (scene !== "level") updParts(dt);
  ctx.imageSmoothingEnabled = false; ctx.fillStyle = "#120d09"; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(buf, OX, OY, W * S, H * S);
  flushText();
  for (const k in pressed) delete pressed[k]; mouse.lp = mouse.rp = false; mouse.mx = mouse.x; mouse.my = mouse.y;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__game = { get L() { return L; }, get scene() { return scene; }, get save() { return save; }, startLevel, go };
