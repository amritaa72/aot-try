// Play as a soldier inside the 3D district: pick your troop and character, then fly the streets on ODM gear.
// Hold the left mouse button to fire an anchor where the crosshair points (a house, the Wall, a titan),
// Space reels in with gas, Shift is a gas boost, right click slashes. Only a cut to the nape kills.
import * as THREE from "three";
import { makeTitan, makeSoldier, toV, inPoly } from "./city3d.js";
import { CRESTS } from "./pixelart.js";

// a name tag that stays readable at any distance and shows through houses
function nameTag(name, col) {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 44; const g = cv.getContext("2d");
  g.font = "bold 26px sans-serif"; const w = Math.min(250, g.measureText(name).width + 34);
  g.fillStyle = "rgba(27,20,16,.85)"; g.fillRect((256 - w) / 2, 4, w, 36); g.fillStyle = col; g.fillRect((256 - w) / 2 + 6, 14, 14, 16);
  g.fillStyle = "#f3ead6"; g.textBaseline = "middle"; g.fillText(name, (256 - w) / 2 + 26, 23);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false, transparent: true }));
  sp.scale.set(0.19, 0.0327, 1); sp.position.y = 12; sp.renderOrder = 30; return sp;
}

// Original playable soldiers. Each look is drawn as a pixel sprite by pixelart.js.
// [name, rank, hair colour, perk text, perk stats, look]
const L = (skin, hair, style, eye, extra = {}) => ({ skin, hair, style, eye, ...extra });
export const TROOPS = {
  survey: { name: "Survey Corps", emblem: CRESTS.survey.name, cloak: 0x2f6b3a, chars: [
    ["Rowan Vale", "Captain", 0xd8d8d0, "Fastest blade in the corps: faster, double damage", { speed: 1.25, dmg: 2 }, L(0xf0c9a8, 0xd8d8d0, "spiky", 0x6a2a8a, { extras: ["scar"], stern: true })],
    ["Ilse Marrow", "Squad Leader", 0xb8392e, "Fierce: double damage", { dmg: 2 }, L(0xf3d2b3, 0xb8392e, "braid", 0x3f6b3a, { tie: 0xe2b43a, extras: ["freckles"] })],
    ["Teo Brandt", "Soldier", 0x6b4226, "Stubborn: +1 heart", { hp: 1 }, L(0xc98e66, 0x6b4226, "curly", 0x4a3a2a, { smile: true, build: "broad" })],
    ["Nadia Corve", "Section Commander", 0x5a3a7a, "Engineer: long anchor wire", { range: 1.3 }, L(0xe7b48f, 0x5a3a7a, "ponytail", 0x2f5d8a, { extras: ["glasses"], smile: true, tie: 0xe2b43a })]] },
  cadets: { name: "104th Cadet Corps", emblem: CRESTS.cadets.name, cloak: 0x7a5a36, chars: [
    ["Pim Hollis", "Cadet", 0xd8742a, "Quick feet: faster", { speed: 1.15 }, L(0xf3d2b3, 0xd8742a, "spiky", 0x3f6b3a, { extras: ["freckles"], smile: true })],
    ["Greta Lund", "Cadet", 0xf0d27a, "Careful flier: gas lasts 30% longer", { gas: 1.3 }, L(0xf3d2b3, 0xf0d27a, "buns", 0x2f5d8a, { smile: true })],
    ["Oskar Fenn", "Squad Leader", 0x1e1712, "Top of the class: +1 heart", { hp: 1 }, L(0x6e4529, 0x1e1712, "buzz", 0x4a3a2a, { build: "broad", stern: true })],
    ["Mila Soren", "Cadet", 0x2a8a8a, "Sharp eyes: longer anchor wire", { range: 1.25 }, L(0xe7b48f, 0x2a8a8a, "bob", 0x5a4a3a, {})]] },
  garrison: { name: "Garrison Regiment", emblem: CRESTS.garrison.name, cloak: 0x8f2f26, chars: [
    ["Bertold Kray", "Commander", 0xb8b8b0, "Old wall hand: +1 heart", { hp: 1 }, L(0xe7b48f, 0xb8b8b0, "bald", 0x4a3a2a, { extras: ["beard"], beard: 0xb8b8b0, build: "broad", smile: true })],
    ["Hedda Stroem", "Squad Leader", 0xeeeeee, "Elite: faster reel", { reel: 1.25 }, L(0xf3d2b3, 0xeeeeee, "pixie", 0x2f5d8a, { stern: true })],
    ["Lukas Ebert", "Soldier", 0x5a4030, "Supply man: more blade sets", { blades: 2 }, L(0xc98e66, 0x5a4030, "bandana", 0x4a3a2a, { extras: ["stubble"], tie: 0x2f5d8a, smile: true })],
    ["Rosa Kint", "Soldier", 0x2a1e18, "Tactician: gas lasts 20% longer", { gas: 1.2 }, L(0x9a6440, 0x2a1e18, "afro", 0x4a3a2a, { smile: true })]] },
  police: { name: "Military Police", emblem: CRESTS.police.name, cloak: 0x2e6f7a, chars: [
    ["Viktor Haas", "Commander", 0x1e1712, "Brigade chief: +1 heart", { hp: 1 }, L(0xf0c9a8, 0x1e1712, "slick", 0x4a3a2a, { extras: ["moustache"], stern: true, build: "broad" })],
    ["Liesl Varga", "Soldier", 0x8a3a22, "Idealist: faster", { speed: 1.15 }, L(0xf3d2b3, 0x8a3a22, "sidebob", 0x3f6b3a, {})],
    ["Felix Dorn", "Soldier", 0xe8c766, "Sharp: longer anchor wire", { range: 1.25 }, L(0xf3d2b3, 0xe8c766, "wavy", 0x2f5d8a, { smile: true })],
    ["Sabine Aue", "Squad Leader", 0x15110e, "Close-quarters expert: double damage", { dmg: 2 }, L(0xe7b48f, 0x15110e, "hat", 0x5a4a3a, { hat: 0x2c5e4a, extras: ["eyepatch"], stern: true })]] },
};
for (const [k, t] of Object.entries(TROOPS)) for (const c of t.chars) Object.assign(c[5], { cloak: t.cloak, crest: k });

const GRAV = 34, RANGE = 260, RUN = 26;

export class ODMPlayer {
  constructor(city, ui) { this.city = city; this.ui = ui; this.active = false; this.keys = {}; this.ray = new THREE.Raycaster(); this.titans = []; this.puffs = []; }

  // ---------------------------------------------------------------- start / stop
  start(troopKey, ci) {
    const city = this.city, tr = TROOPS[troopKey], ch = tr.chars[ci], perk = ch[4];
    this.troop = troopKey; this.char = ch; this.ci = ci;
    this.st = { hpMax: 3 + (perk.hp || 0), speed: perk.speed || 1, dmg: perk.dmg || 1, gasMax: 100 * (perk.gas || 1), range: RANGE * (perk.range || 1), reel: perk.reel || 1, bladesMax: 4 + (perk.blades || 0) };
    this.hp = this.st.hpMax; this.gas = this.st.gasMax; this.blades = this.st.bladesMax; this.edge = 8; this.kills = 0; this.inv = 0; this.slashT = 0; this.msg = ""; this.msgT = 0;
    // spawn on the main road near the inner gate, facing the outer gate
    const b = city.data.boundary, ys = b.map((p) => p[1]), xs = b.map((p) => p[0]);
    const start = [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) + 260];
    this.pos = toV(start, 0); this.vel = new THREE.Vector3(); this.onG = true; this.hook = null;
    this.yaw = Math.PI; this.pitch = -0.12;
    this.fig = makeSoldier(tr.cloak, ch[2], ch[5]); this.fig.scale.setScalar(0.55); city.scene.add(this.fig);
    const rg = new THREE.BoxGeometry(0.45, 0.45, 1); rg.translate(0, 0, 0.5);
    this.rope = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xe8eef5 }));
    this.rope.add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x1b1410, side: THREE.BackSide })).translateX(0)); this.rope.children[0].scale.set(1.8, 1.8, 1);
    this.rope.visible = false; city.scene.add(this.rope);
    this.anchor = new THREE.Mesh(new THREE.SphereGeometry(0.8, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffe066 })); this.anchor.visible = false; city.scene.add(this.anchor);
    this.titans.forEach((t) => city.scene.remove(t.g)); this.titans = [];
    for (let i = 0; i < 6; i++) this.spawnTitan();
    this.supplies = city.data.facilities.filter((f) => f.type === "WAREHOUSE" || f.type === "EMERGENCY_STATION").map((f) => toV(f.p, 0));
    this.shelters = city.data.facilities.filter((f) => f.type === "SHELTER").map((f) => ({ v: toV(f.p, 0), name: f.name }));
    this.spawnSquad();
    this.buildGrid();
    city.follow = null; city.fly = null; city.playMode = true; city.controls.enabled = false; city.onTick = (dt, t) => this.tick(dt, t);
    this.active = true; this.say(`${ch[0]}, ${ch[1]} of the ${tr.name}. Arrow keys aim, hold E to anchor (or click to use the mouse).`, 5);
    this.bind();
  }
  stop() {
    const city = this.city; if (!this.active) return;
    this.active = false; city.playMode = false; city.controls.enabled = true; city.onTick = null;
    for (const o of [this.fig, this.rope, this.anchor, ...(this.squad || []).flatMap((m) => [m.g, m.rope]), ...this.titans.map((t) => t.g), ...this.puffs.map((p) => p.m)]) city.scene.remove(o);
    this.titans = []; this.puffs = []; this.squad = [];
    if (document.pointerLockElement) document.exitPointerLock();
    this.unbind(); this.ui.hud(null);
    city.flyTo([this.pos.x + 1800, -this.pos.z + 1800], 900, 0.9);
  }

  // ---------------------------------------------------------------- input
  bind() {
    const el = this.city.renderer.domElement;
    this.h = {
      down: (e) => { if (!this.active) return; if (document.pointerLockElement !== el) { el.requestPointerLock?.(); return; }
        if (e.button === 0) this.fireHook(); if (e.button === 2) this.slash(); },
      up: (e) => { if (e.button === 0) this.releaseHook(); },
      move: (e) => { if (document.pointerLockElement !== el) return; this.yaw -= e.movementX * 0.0025; this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0025, -1.2, 0.9); },
      kd: (e) => { if (!this.active || ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return; this.keys[e.code] = true;
        if ((e.code === "KeyE" || e.code === "KeyQ") && !e.repeat) this.fireHook();
        if (e.code === "KeyR") this.newBlades(); if (e.code === "KeyF") this.slash(); if (e.code === "Escape") this.stop();
        if (["Space", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "KeyE", "KeyQ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault(); },
      ku: (e) => { this.keys[e.code] = false; if (e.code === "KeyE" || e.code === "KeyQ") this.releaseHook(); },
      ctx: (e) => { if (this.active) e.preventDefault(); },
    };
    el.addEventListener("mousedown", this.h.down); addEventListener("mouseup", this.h.up); addEventListener("mousemove", this.h.move);
    addEventListener("keydown", this.h.kd); addEventListener("keyup", this.h.ku); el.addEventListener("contextmenu", this.h.ctx);
  }
  unbind() {
    const el = this.city.renderer.domElement; if (!this.h) return;
    el.removeEventListener("mousedown", this.h.down); removeEventListener("mouseup", this.h.up); removeEventListener("mousemove", this.h.move);
    removeEventListener("keydown", this.h.kd); removeEventListener("keyup", this.h.ku); el.removeEventListener("contextmenu", this.h.ctx); this.keys = {};
  }
  say(m, t = 2.5) { this.msg = m; this.msgT = t; }

  // ---------------------------------------------------------------- world helpers
  buildGrid() {  // buildings as boxes in a 60 m grid for collisions
    this.grid = new Map();
    for (const b of this.city.blds) {
      const c = toV(b.p, 0), box = { x0: c.x - b.w / 2, x1: c.x + b.w / 2, z0: c.z - b.d / 2, z1: c.z + b.d / 2, top: b.h + b.rh * 0.45 };
      for (let gx = Math.floor(box.x0 / 60); gx <= Math.floor(box.x1 / 60); gx++) for (let gz = Math.floor(box.z0 / 60); gz <= Math.floor(box.z1 / 60); gz++) {
        const k = gx + "," + gz; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(box); }
    }
  }
  boxesAt(x, z) { return this.grid.get(Math.floor(x / 60) + "," + Math.floor(z / 60)) || []; }
  local(v) { return [v.x + 1800, -v.z + 1800]; }
  spawnTitan() {
    const ang = Math.random() * Math.PI * 2, d = 280 + Math.random() * 380;
    let p = this.pos.clone().add(new THREE.Vector3(Math.cos(ang) * d, 0, Math.sin(ang) * d));
    if (!inPoly(this.local(p), this.city.data.boundary)) p = this.pos.clone().add(new THREE.Vector3(-Math.cos(ang) * d * 0.6, 0, -Math.sin(ang) * d * 0.6));
    const h = 26 + Math.random() * 28, g = makeTitan("pure", h, Math.floor(Math.random() * 9999)); g.position.copy(p); this.city.scene.add(g);
    this.titans.push({ g, h, speed: 5 + Math.random() * 5, grab: 1 + Math.random(), dead: 0, napeHP: 1, phase: Math.random() * 7 });
  }
  nape(t) { const f = new THREE.Vector3(Math.sin(t.g.rotation.y), 0, Math.cos(t.g.rotation.y)); return t.g.position.clone().add(new THREE.Vector3(0, t.h * 0.8, 0)).addScaledVector(f, -t.h * 0.1); }
  puff(p, n = 6, size = 4, color = 0xf4f1ea) {
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(size, 6, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
      m.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * size * 2, (Math.random() - 0.5) * size, (Math.random() - 0.5) * size * 2)); this.city.scene.add(m);
      this.puffs.push({ m, t: 0, life: 1.2 + Math.random(), v: new THREE.Vector3((Math.random() - 0.5) * 6, 4 + Math.random() * 8, (Math.random() - 0.5) * 6) }); }
  }

  // ---------------------------------------------------------------- actions
  fireHook() {
    if (this.gas <= 0) { this.say("Out of gas! Get to a supply post (📦 or ⚔️)"); return; }
    const hit = this.aimHit();
    if (!hit) { this.say("Nothing to anchor to in range"); return; }
    let titan = null; for (const t of this.titans) { let o = hit.object; while (o) { if (o === t.g) titan = t; o = o.parent; } }
    this.hook = { p: hit.point.clone(), titan, off: titan ? hit.point.clone().sub(titan.g.position) : null, len: hit.point.distanceTo(this.pos.clone().setY(this.pos.y + 3)) };
    this.gas -= 1.5;
  }
  // centre of the screen first, then a small ring around it (aim assist)
  aimHit() {
    const city = this.city; this.ray.far = 2000;
    const targets = [city.bldMesh, city.roofMesh, ...(city.wallMeshes || []), ...this.titans.filter((t) => !t.dead).map((t) => t.g)];
    const offs = [[0, 0]]; for (const r of [0.04, 0.08]) for (let k = 0; k < 8; k++) offs.push([Math.cos(k * Math.PI / 4) * r * 0.6, Math.sin(k * Math.PI / 4) * r]);
    for (const [x, y] of offs) {
      this.ray.setFromCamera(new THREE.Vector2(x, y), city.camera);
      const h = this.ray.intersectObjects(targets, true).find((h) => h.point.distanceTo(this.pos) < this.st.range);
      if (h) return h;
    }
    return null;
  }
  releaseHook() { this.hook = null; }
  face(ex, t) { this.exName = ex; this.exT = t; }
  slash() {
    if (this.slashT > 0) return; this.slashT = 0.3; this.face("fight", 0.7);
    if (this.edge <= 0) { this.say(this.blades > 0 ? "Blades are dull: press R" : "No blades left: find a supply post"); return; }
    this.edge--;
    let hitAny = false;
    for (const t of this.titans) { if (t.dead) continue;
      const n = this.nape(t), me = this.pos.clone().setY(this.pos.y + 3);
      if (me.distanceTo(n) < 10 + t.h * 0.06) { t.napeHP -= this.st.dmg; hitAny = true; this.puff(n, 5, 2, 0xb02a20);
        if (t.napeHP <= 0) { t.dead = 0.01; this.kills++; this.say(["Clean cut!", "Nape severed!", "One down!", "For humanity!"][this.kills % 4]); this.face("joy", 1.8); this.puff(n, 14, 6); setTimeout(() => this.active && this.spawnTitan(), 4000); } }
      else if (me.distanceTo(t.g.position.clone().setY(Math.min(me.y, t.h * 0.7))) < t.h * 0.3) { hitAny = true; this.say("That's not the nape! Get behind the neck"); }
    }
    if (!hitAny) this.say("Swing... nothing in reach", 0.8);
  }
  newBlades() { if (this.blades > 0) { this.blades--; this.edge = 8; this.say("Fresh blades"); } else this.say("No blade sets left: find a supply post"); }

  // ---------------------------------------------------------------- simulation
  // the rest of your troop patrols near you, and now and then takes down a titan
  spawnSquad() {
    const tr = TROOPS[this.troop]; this.squad = [];
    const col = "#" + new THREE.Color(tr.cloak).getHexString();
    tr.chars.forEach((c, i) => { if (i === this.ci) return;
      const g = makeSoldier(tr.cloak, c[2], c[5]); g.scale.setScalar(0.55);
      const a = (this.squad.length / 3) * Math.PI * 2, p = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 30, 0, Math.sin(a) * 30));
      g.position.copy(p); g.add(nameTag(c[0], col)); this.city.scene.add(g);
      const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x1b1410 }));
      rope.visible = false; this.city.scene.add(rope);
      this.squad.push({ g, rope, name: c[0], rank: c[1], look: c[5], mode: "rest", wait: 0.5 + i * 0.7, fight: null, ex: 0 });
    });
  }
  // a rooftop near you, preferring ones in front of the camera so you see your squad fly
  pickRoof(from) {
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); let best = null, bs = -1e9;
    if (!this.nearB || performance.now() - this.nearBT > 2000) { this.nearBT = performance.now();
      this.nearB = (this.city.blds || []).filter((b) => { const v = toV(b.p, 0); return Math.abs(v.x - this.pos.x) < 280 && Math.abs(v.z - this.pos.z) < 280; }); }
    const blds = this.nearB;
    for (let k = 0; k < 40; k++) { const b = blds[Math.floor(Math.random() * blds.length)]; if (!b) break;
      const v = toV(b.p, b.h + (b.rh || 0) * 0.55), d = v.clone().setY(0).distanceTo(this.pos.clone().setY(0)); if (d < 40 || d > 260) continue;
      const hop = v.distanceTo(from); if (hop > 220 || hop < 25) continue;
      const sc = v.clone().sub(this.pos).setY(0).normalize().dot(fwd) * 2 - d / 200 + Math.random() * 0.5; if (sc > bs) { bs = sc; best = v; } }
    if (!best) { const a = Math.random() * 7; best = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 60, 0, Math.sin(a) * 60)).setY(0); }
    return best;
  }
  flyTo(m, to, anchor) {
    m.mode = "fly"; m.p0 = m.g.position.clone(); m.p1 = to.clone(); m.anc = anchor || to.clone().add(new THREE.Vector3(0, 6, 0));
    const d = m.p0.distanceTo(m.p1); m.dur = Math.max(0.8, d / 48); m.t = 0; m.arc = Math.min(16, 3 + d * 0.09);
  }
  tickSquad(dt) {
    for (const m of this.squad || []) {
      const g = m.g;
      m.ex -= dt; if (m.ex <= 0) g.userData.pixExpr = m.mode === "fly" && m.fight ? "fight" : null;
      if (m.fight && m.fight.dead && m.mode !== "fly") m.fight = null;
      if (m.mode === "fly") {
        if (m.fight && !m.fight.dead) { m.p1.copy(this.nape(m.fight)).add(new THREE.Vector3(0, 1.5, 0)); m.anc.copy(this.nape(m.fight)).add(new THREE.Vector3(0, m.fight.h * 0.12, 0)); }
        g.userData.pixFrame = 3; m.t += dt / m.dur; const t = Math.min(1, m.t), prev = g.position.clone();
        g.position.lerpVectors(m.p0, m.p1, t); g.position.y += Math.sin(Math.PI * t) * m.arc;
        const dv = g.position.clone().sub(prev); if (dv.lengthSq() > 1e-4) g.rotation.y = Math.atan2(dv.x, dv.z);
        m.rope.visible = t < 0.75; if (m.rope.visible) { const a = m.rope.geometry.attributes.position; a.setXYZ(0, g.position.x, g.position.y + 3, g.position.z); a.setXYZ(1, m.anc.x, m.anc.y, m.anc.z); a.needsUpdate = true; }
        if (Math.random() < dt * 6) this.puff(g.position.clone().setY(g.position.y + 2), 1, 1);
        if (t >= 1) { m.rope.visible = false;
          if (m.fight && !m.fight.dead) { m.mode = "strike"; m.wait = 0.8 + Math.random() * 0.8; g.userData.pixExpr = "fight"; m.ex = 1.5; }
          else { m.mode = "rest"; m.wait = 0.6 + Math.random() * 1.6; } }
        continue;
      }
      if (m.mode === "strike") { const ti = m.fight; m.wait -= dt;
        if (!ti || ti.dead) { m.fight = null; m.mode = "rest"; m.wait = 0.3; continue; }
        g.userData.pixFrame = 3; g.position.copy(this.nape(ti)).add(new THREE.Vector3(0, 1.5, 0)); g.rotation.y = ti.g.rotation.y;
        if (m.wait <= 0) { ti.dead = 0.01; this.say(`${m.name} took down a titan!`, 2.5); this.puff(this.nape(ti), 14, 6); g.userData.pixExpr = "joy"; m.ex = 1.8; m.fight = null;
          m.mode = "rest"; m.wait = 0.4; setTimeout(() => this.active && this.spawnTitan(), 5000); }
        continue; }
      g.userData.pixFrame = m.mode === "strike" ? 3 : 0;
      // resting on a roof: look around, then pick the next hop or a titan to hunt
      m.wait -= dt;
      if (m.wait <= 0) {
        const prey = this.titans.find((ti) => !ti.dead && !this.squad.some((o) => o.fight === ti) && ti.g.position.distanceTo(g.position) < 140 && Math.random() < 0.5);
        if (prey) { m.fight = prey; this.flyTo(m, this.nape(prey), this.nape(prey)); g.userData.pixExpr = "fight"; m.ex = 9; }
        else this.flyTo(m, this.pickRoof(g.position));
      } else { const to = this.pos.clone().sub(g.position); g.rotation.y = Math.atan2(to.x, to.z); }
    }
  }
  drawMap() {
    const cv = this.ui.mapCanvas && this.ui.mapCanvas(); if (!cv) return;
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, R = 420, k = (W / 2 - 8) / R;
    const fwd = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }, rt = { x: -fwd.z, z: fwd.x };
    const P = (v) => { const dx = v.x - this.pos.x, dz = v.z - this.pos.z; return [cx + (dx * rt.x + dz * rt.z) * k, cy - (dx * fwd.x + dz * fwd.z) * k]; };
    const clampP = (xy) => { const dx = xy[0] - cx, dy = xy[1] - cy, d = Math.hypot(dx, dy), m = W / 2 - 9; return d > m ? [cx + dx / d * m, cy + dy / d * m, true] : [xy[0], xy[1], false]; };
    g.clearRect(0, 0, W, H); g.save(); g.beginPath(); g.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = "#cdbb92"; g.fillRect(0, 0, W, H);
    // the district wall
    g.beginPath(); this.city.data.boundary.forEach((p, i) => { const xy = P(toV(p, 0)); i ? g.lineTo(...xy) : g.moveTo(...xy); }); g.closePath();
    g.fillStyle = "#d9caa4"; g.fill(); g.lineWidth = 4; g.strokeStyle = "#6b5a44"; g.stroke();
    // houses nearby, as small blocks
    g.fillStyle = "#a8794f"; for (const b of this.city.blds || []) { const v = toV(b.p, 0); if (Math.abs(v.x - this.pos.x) > R || Math.abs(v.z - this.pos.z) > R) continue; const [x, y] = P(v); g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    const icon = (v, draw, edge) => { const [x, y, out] = clampP(P(v)); if (out && !edge) return; g.save(); g.translate(Math.round(x), Math.round(y)); if (out) g.globalAlpha = 0.75; draw(); g.restore(); };
    const nearOf = (arr, f) => { let b = null, bd = 1e9; for (const a of arr) { const d = f(a).distanceTo(this.pos.clone().setY(0)); if (d < bd) { bd = d; b = a; } } return b; };
    const nS = nearOf(this.shelters, (x) => x.v), nP = nearOf(this.supplies, (x) => x);
    for (const s of this.shelters) icon(s.v, () => { g.fillStyle = "#1b1410"; g.fillRect(-6, -6, 12, 12); g.fillStyle = "#3d7bd9"; g.fillRect(-5, -5, 10, 10); g.fillStyle = "#fff"; g.fillRect(-1, -3, 2, 6); g.fillRect(-3, -1, 6, 2); }, s === nS);
    for (const s of this.supplies) icon(s, () => { g.fillStyle = "#1b1410"; g.fillRect(-6, -6, 12, 12); g.fillStyle = "#e0912f"; g.fillRect(-5, -5, 10, 10); g.fillStyle = "#7a4a1a"; g.fillRect(-5, -1, 10, 2); g.fillRect(-1, -5, 2, 10); }, s === nP);
    for (const ti of this.titans) if (!ti.dead) icon(ti.g.position, () => { g.fillStyle = "#1b1410"; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); g.fillStyle = "#d8443a"; g.beginPath(); g.arc(0, 0, 4.5, 0, 7); g.fill(); }, false);
    const col = "#" + new THREE.Color(TROOPS[this.troop].cloak).getHexString();
    for (const m of this.squad) icon(m.g.position, () => { g.fillStyle = "#1b1410"; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(0, 0, 5.5, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.font = "bold 9px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(m.name[0], 0, 0.5); }, true);
    g.restore();
    // you: an arrow pointing up (the way you face)
    g.fillStyle = "#1b1410"; g.beginPath(); g.moveTo(cx, cy - 10); g.lineTo(cx + 7, cy + 7); g.lineTo(cx, cy + 3); g.lineTo(cx - 7, cy + 7); g.closePath(); g.fill();
    g.fillStyle = "#ffe066"; g.beginPath(); g.moveTo(cx, cy - 7); g.lineTo(cx + 4.5, cy + 5); g.lineTo(cx, cy + 2); g.lineTo(cx - 4.5, cy + 5); g.closePath(); g.fill();
    g.lineWidth = 3; g.strokeStyle = "#1b1410"; g.beginPath(); g.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); g.stroke();
    // nearest teammate, shelter and supply post
    const near = (arr, f) => { let b = null, bd = 1e9; for (const a of arr) { const d = f(a).distanceTo(this.pos.clone().setY(0)); if (d < bd) { bd = d; b = a; } } return b ? [b, Math.round(bd)] : null; };
    const nm = near(this.squad, (m) => m.g.position.clone().setY(0)), ns = near(this.shelters, (s) => s.v), np = near(this.supplies, (s) => s);
    this.ui.mapInfo && this.ui.mapInfo({ mate: nm && `${nm[0].name} (${nm[0].rank}) ${nm[1]} m`, shelter: ns && `${ns[0].name} ${ns[1]} m`, supply: np && `${np[1]} m` });
  }
  tick(dt, t) {
    if (!this.active) return;
    dt = Math.min(dt, 0.05);
    const k = this.keys, st = this.st, cam = this.city.camera;
    this.inv = Math.max(0, this.inv - dt); this.slashT = Math.max(0, this.slashT - dt); this.msgT -= dt;
    { const k = this.keys; if (k.ArrowLeft) this.yaw += 2.4 * dt; if (k.ArrowRight) this.yaw -= 2.4 * dt;   // keyboard look
      if (k.ArrowUp) this.pitch = Math.min(0.9, this.pitch + 1.5 * dt); if (k.ArrowDown) this.pitch = Math.max(-1.2, this.pitch - 1.5 * dt); }
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const want = new THREE.Vector3(); if (k.KeyW) want.add(fwd); if (k.KeyS) want.sub(fwd); if (k.KeyD) want.add(right); if (k.KeyA) want.sub(right); if (want.lengthSq()) want.normalize();
    const v = this.vel;
    // hook follows a moving titan
    if (this.hook?.titan) { if (this.hook.titan.dead) this.hook = null; else this.hook.p.copy(this.hook.titan.g.position).add(this.hook.off); }
    if (this.onG && !this.hook) { v.x = want.x * RUN * st.speed; v.z = want.z * RUN * st.speed; if (k.Space) { v.y = 16; this.onG = false; } }
    else { v.addScaledVector(want, 22 * dt); }
    // gas boost
    if ((k.ShiftLeft || k.ShiftRight) && this.gas > 0) { const dir = want.lengthSq() ? want.clone() : fwd.clone(); dir.y = 0.35; v.addScaledVector(dir.normalize(), 70 * dt); this.gas -= 9 * dt / (st.gasMax / 100); if (Math.random() < 0.5) this.puff(this.pos.clone().setY(this.pos.y + 2), 1, 1.2); this.onG = false; }
    v.y -= GRAV * dt;
    // the wire: reel in with Space, pendulum constraint otherwise
    const hip = this.pos.clone().setY(this.pos.y + 3);
    if (this.hook) {
      const to = this.hook.p.clone().sub(hip), d = to.length(); to.normalize();
      if (k.Space && this.gas > 0) { v.addScaledVector(to, 95 * st.reel * dt); this.hook.len = Math.max(4, Math.min(this.hook.len, d) - 40 * st.reel * dt); this.gas -= 6 * dt / (st.gasMax / 100); if (Math.random() < 0.4) this.puff(hip, 1, 1); }
      if (d > this.hook.len) { const vr = v.dot(to); if (vr < 0) v.addScaledVector(to, -vr); this.pos.addScaledVector(to, d - this.hook.len); }
      this.onG = false;
    }
    if (v.length() > 95) v.setLength(95);
    const prev = this.pos.clone(); this.pos.addScaledVector(v, dt);
    // collide: ground, roofs (land from above), walls of houses (push out)
    this.onG = false;
    if (this.pos.y <= 0) { this.pos.y = 0; if (v.y < 0) v.y = 0; this.onG = true; }
    for (const b of this.boxesAt(this.pos.x, this.pos.z)) {
      if (this.pos.x < b.x0 || this.pos.x > b.x1 || this.pos.z < b.z0 || this.pos.z > b.z1 || this.pos.y >= b.top) continue;
      if (prev.y >= b.top - 0.5) { this.pos.y = b.top; if (v.y < 0) v.y = 0; this.onG = true; continue; }
      const dx0 = this.pos.x - b.x0, dx1 = b.x1 - this.pos.x, dz0 = this.pos.z - b.z0, dz1 = b.z1 - this.pos.z, mn = Math.min(dx0, dx1, dz0, dz1);
      if (mn === dx0) { this.pos.x = b.x0; v.x = Math.min(0, v.x); } else if (mn === dx1) { this.pos.x = b.x1; v.x = Math.max(0, v.x); }
      else if (mn === dz0) { this.pos.z = b.z0; v.z = Math.min(0, v.z); } else { this.pos.z = b.z1; v.z = Math.max(0, v.z); }
    }
    if (!inPoly(this.local(this.pos), this.city.data.boundary) && this.pos.y < 62) { this.pos.x = prev.x; this.pos.z = prev.z; v.x *= -0.2; v.z *= -0.2; }
    if (this.pos.y > 400) { this.pos.y = 400; v.y = Math.min(v.y, 0); }
    this.gas = Math.max(0, this.gas);
    // supply posts refill gas and blades
    if (this.onG && this.supplies.some((s) => s.distanceTo(this.pos.clone().setY(0)) < 40) && (this.gas < st.gasMax - 1 || this.blades < st.bladesMax)) {
      this.gas = st.gasMax; this.blades = st.bladesMax; this.edge = 8; this.say("Resupplied: gas and blades refilled");
    }
    // titans walk at you and grab
    for (const ti of this.titans) {
      const g = ti.g, tt = g.userData.titan;
      if (ti.dead) { ti.dead += dt; g.rotation.x = Math.min(Math.PI / 2, ti.dead * 1.2); g.userData.pixTilt = -Math.min(Math.PI / 2, ti.dead * 1.2); g.position.y = -ti.dead * 2; if (Math.random() < 0.3) this.puff(g.position.clone().setY(ti.h * 0.3), 1, 5); continue; }
      const to = this.pos.clone().sub(g.position); to.y = 0; const dist = to.length();
      g.rotation.y = Math.atan2(to.x, to.z);
      const walk = dist > ti.h * 0.35; if (walk) g.position.addScaledVector(to.normalize(), ti.speed * dt);
      const w = Math.sin(t * 2.2 + ti.phase) * (walk ? 1 : 0.2); tt.legL.rotation.x = 0.4 * w; tt.legR.rotation.x = -0.4 * w; tt.armL.rotation.x = -0.5 * w; tt.armR.rotation.x = 0.5 * w;
      ti.grab -= dt;
      if (ti.grab <= 0 && dist < ti.h * 0.4 && this.pos.y < ti.h * 0.95) { ti.grab = 1.8; tt.armR.rotation.x = -2.2; g.userData.pixFrame = 3; setTimeout(() => { g.userData.pixFrame = null; }, 700);
        if (this.inv <= 0) { this.hp--; this.inv = 1.5; this.hook = null; v.copy(this.pos.clone().sub(g.position).setY(0).normalize().multiplyScalar(40)).setY(22); this.say(this.hp > 0 ? "Grabbed! You tore free" : "Eaten..."); this.face("hurt", 1.6); } }
    }
    const gone = this.titans.filter((x) => x.dead > 3); gone.forEach((x) => this.city.scene.remove(x.g)); this.titans = this.titans.filter((x) => !(x.dead > 3));
    if (this.hp <= 0) { this.say(`You fell after ${this.kills} kills. Respawning at the inner gate.`, 4); this.hp = st.hpMax; this.gas = st.gasMax; this.blades = st.bladesMax; this.edge = 8;
      const b = this.city.data.boundary, ys = b.map((p) => p[1]), xs = b.map((p) => p[0]); this.pos = toV([(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys) + 260], 0); v.set(0, 0, 0); this.inv = 3; }
    // steam puffs
    for (const p of this.puffs) { p.t += dt; p.m.position.addScaledVector(p.v, dt); p.m.material.opacity = 0.7 * (1 - p.t / p.life); p.m.scale.setScalar(1 + p.t); }
    this.puffs.filter((p) => p.t >= p.life).forEach((p) => { this.city.scene.remove(p.m); p.m.geometry.dispose(); }); this.puffs = this.puffs.filter((p) => p.t < p.life);
    // figure, wire and camera
    this.fig.position.copy(this.pos); const hv = Math.hypot(v.x, v.z);
    this.fig.rotation.y = hv > 2 ? Math.atan2(v.x, v.z) : this.yaw; this.fig.rotation.x = this.onG ? 0 : Math.min(0.5, hv / 160);
    this.fig.visible = !(this.inv > 0 && Math.sin(t * 30) > 0);
    this.rope.visible = this.anchor.visible = !!this.hook;
    if (this.hook) { this.rope.position.copy(hip); this.rope.lookAt(this.hook.p); this.rope.scale.set(1, 1, hip.distanceTo(this.hook.p)); this.anchor.position.copy(this.hook.p); this.anchor.scale.setScalar(2.2); }
    const camDir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const head = this.pos.clone().add(new THREE.Vector3(0, 6, 0));
    let back = 22; this.camRay ||= new THREE.Raycaster(); this.camRay.set(head, camDir.clone().negate()); this.camRay.far = 22;
    const ch = this.camRay.intersectObjects([this.city.bldMesh, this.city.roofMesh, ...(this.city.wallMeshes || [])], false)[0];
    if (ch) back = Math.max(2.5, ch.distance - 1.5);   // pull the camera in front of houses and the Wall
    const eye = head.clone().addScaledVector(camDir, -back);
    eye.y = Math.max(eye.y, 1.5);
    cam.position.lerp(eye, ch ? 1 : Math.min(1, dt * 12)); cam.lookAt(this.pos.clone().add(new THREE.Vector3(0, 5, 0)).addScaledVector(camDir, 30));
    if (!this.hook) { this.aimT = (this.aimT || 0) - dt; if (this.aimT <= 0) { this.aimT = 0.15; this.canHook = !!this.aimHit(); } }
    // nearest titan's nape: show distance
    let near = null, nd = 1e9; for (const ti of this.titans) if (!ti.dead) { const d = this.nape(ti).distanceTo(hip); if (d < nd) { nd = d; near = ti; } }
    this.exT = (this.exT || 0) - dt;
    this.fig.userData.pixExpr = this.exT > 0 ? this.exName : (this.hook && this.vel.length() > 35 ? "fight" : null);
    this.fig.userData.pixFrame = this.onG ? null : 3;
    this.tickSquad(dt); this.mapT = (this.mapT || 0) - dt; if (this.mapT <= 0) { this.mapT = 0.1; this.drawMap(); }
    this.ui.hud({ hp: this.hp, hpMax: st.hpMax, gas: this.gas / st.gasMax, edge: this.edge / 8, blades: this.blades, kills: this.kills, msg: this.msgT > 0 ? this.msg : "",
      nape: near ? Math.round(nd) : null, inReach: near && nd < 10 + near.h * 0.06, hooked: !!this.hook, canHook: !this.hook && this.canHook, locked: document.pointerLockElement === this.city.renderer.domElement,
      name: this.char[0], rank: this.char[1], look: this.char[5], expr: this.fig.userData.pixExpr, troop: TROOPS[this.troop].name });
  }
}
