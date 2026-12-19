// Paradis in 3D: a walled Attack on Titan district built from the backend's real GIS data.
// Local metres: x east, y north, mapped to three.js X = x - C, Z = -(y - C).
// Titans and soldiers are drawn about 2-4x life size so they read from the sky.
import * as THREE from "three";
import { soldierSprite, titanSprite, titanLook, defaultLook, spriteLight } from "./pixelart.js";
import { OrbitControls } from "three/addons/OrbitControls.js";

const C = 1800;
export const toV = (p, h = 0) => new THREE.Vector3(p[0] - C, h, -(p[1] - C));
export const fromV = (v) => [v.x + C, -v.z + C];

// Each district gets its own look. roof = roof tiles, bld = plaster/timber walls.
export const PALETTES = {
  "TROST": { name: "Trost (Wall Rose)", ground: 0x6f8a3c, land: 0x9c8b6c, road: 0x5d5244, avenue: 0x7a6d5a, water: 0x3d6f8a,
    bld: [0xe8dcc2, 0xd9c7a3, 0xcbb894, 0xefe5d0, 0xbfa883], roof: [0xa63d2a, 0x8f3322, 0xb5532f, 0x7d2e22], accent: 0xc0392b, win: 0xffc46b,
    sky: { day: 0xa9c6d9, dusk: 0xe9a46c, night: 0x141c2b }, fog: 0x9fb0b8, tree: 0x3f6b2e, wall: 0xb8ad97 },
  "STOHESS": { name: "Stohess (Wall Sina)", ground: 0x6c8a45, land: 0xb3aa98, road: 0x6b665c, avenue: 0x8b8578, water: 0x4a7fa0,
    bld: [0xf2eee4, 0xe4ddcc, 0xfaf6ec, 0xd8d0bd, 0xece3cf], roof: [0x3d5a80, 0x2f4a6b, 0x4f6d8f, 0x5b5b6b], accent: 0x2e86c1, win: 0xfff1c1,
    sky: { day: 0xb7d3e6, dusk: 0xf2b07a, night: 0x111a2c }, fog: 0xaebfc9, tree: 0x46733a, wall: 0xc4bba8 },
  "KARANES": { name: "Karanes (Wall Rose)", ground: 0x76873b, land: 0xa39472, road: 0x5f5546, avenue: 0x7d705b, water: 0x41708a,
    bld: [0xdcc9a0, 0xcab68b, 0xe6d8b6, 0xbca67c, 0xd3c093], roof: [0x6b4a2b, 0x7f5a33, 0x5a3e25, 0x8c6a3a], accent: 0xb7950b, win: 0xffd27a,
    sky: { day: 0xb4c9d1, dusk: 0xe3955a, night: 0x16182a }, fog: 0xa8b2ad, tree: 0x4a6a2c, wall: 0xb2a68d },
  "SHIGANSHINA": { name: "Shiganshina (Wall Maria)", ground: 0x7d7f45, land: 0x8f7f62, road: 0x564b3e, avenue: 0x6e624f, water: 0x3a6377,
    bld: [0xcdbb98, 0xb9a682, 0xd8c7a5, 0xa8946f, 0xc4b08a], roof: [0x8a4a2a, 0x6e3b22, 0x9a5a33, 0x5c4033], accent: 0x27ae60, win: 0xffb85c,
    sky: { day: 0xc2bfa8, dusk: 0xd9824f, night: 0x1a1720 }, fog: 0xb3aa92, tree: 0x4d5e2a, wall: 0xa99d85 },
};

function seeded(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507), h = Math.imul(h ^ (h >>> 13), 3266489909), (h ^= h >>> 16) >>> 0) / 4294967296);
}
export function inPoly(p, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function textSprite(text, { size = 64, color = "#fff", stroke = "#000", bg = null, font = "Cinzel", pad = 14, scale = 1 } = {}) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  g.font = `700 ${size}px ${font}, Georgia, serif`;
  const w = Math.ceil(g.measureText(text).width) + pad * 2, h = size + pad * 2;
  c.width = w; c.height = h;
  g.font = `700 ${size}px ${font}, Georgia, serif`;
  if (bg) { g.fillStyle = bg; g.strokeStyle = "#000"; g.lineWidth = 6; g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, 10); g.fill(); g.stroke(); }
  g.textBaseline = "middle"; g.lineWidth = 8; g.strokeStyle = stroke; g.strokeText(text, pad, h / 2 + 2);
  g.fillStyle = color; g.fillText(text, pad, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set((w / h) * 40 * scale, 40 * scale, 1); sp.renderOrder = 10;
  return sp;
}
export function badgeSprite(initials, ring, label) {
  // A troop crest: a shield in the troop colour with the soldier's initials, name banner below.
  const c = document.createElement("canvas"); c.width = 256; c.height = 300; const g = c.getContext("2d");
  const shield = (inset, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(28 + inset, 14 + inset); g.lineTo(228 - inset, 14 + inset);
    g.lineTo(228 - inset, 120); g.quadraticCurveTo(228 - inset, 196 - inset / 2, 128, 232 - inset); g.quadraticCurveTo(28 + inset, 196 - inset / 2, 28 + inset, 120); g.closePath(); g.fill(); };
  shield(0, "#1b1410"); shield(9, ring); shield(22, "#f3ead6");
  g.fillStyle = "rgba(0,0,0,.12)"; for (let i = 0; i < 2; i++) { g.beginPath(); g.ellipse(98 + i * 60, 118, 46, 20, i ? -0.6 : 0.6, 0, 7); g.fill(); } // faint wings
  g.font = "700 86px Cinzel, Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 7; g.strokeStyle = "#1b1410";
  g.strokeText(initials, 128, 116); g.fillStyle = ring; g.fillText(initials, 128, 116);
  g.font = "700 30px Cinzel, Georgia, serif"; g.fillStyle = "#1b1410"; g.fillRect(6, 244, 244, 50); g.fillStyle = "#f3ead6"; g.fillText(label.slice(0, 17), 128, 270);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false })); sp.scale.set(64, 75, 1); sp.renderOrder = 20;
  return sp;
}

// ------------------------------------------------------------- figurines
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const INK = new THREE.MeshBasicMaterial({ color: 0x1b1410, side: THREE.BackSide });
function inked(mesh, k = 1.06) { const o = new THREE.Mesh(mesh.geometry, INK); o.scale.setScalar(k); mesh.add(o); return mesh; }
function part(geo, mat, x, y, z) { const m = inked(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); return m; }

// A titan built from simple shapes. kind: pure | colossal | armored | female | beast. h = height in scene metres.
export function makeTitan(kind = "pure", h = 30, seed = 1) {
  const rnd = (() => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })();
  const skins = [0xe8b896, 0xd9a07c, 0xf0c7a8, 0xc98f6a, 0xe2ad8c];
  const skin = kind === "colossal" ? 0xa8322a : kind === "armored" ? 0xd9c7a0 : kind === "beast" ? 0x6b4a2f : kind === "female" ? 0xe9c3a6 : skins[Math.floor(rnd() * skins.length)];
  const mat = lam(skin, kind === "colossal" ? { emissive: 0x401008 } : {});
  const g = new THREE.Group(); const u = h / 10;  // 10 body units tall
  const fat = kind === "pure" ? 0.8 + rnd() * 0.7 : 1;
  const legL = part(new THREE.CylinderGeometry(0.45 * u, 0.35 * u, 4 * u, 8), mat, -0.6 * u, 2 * u, 0);
  const legR = part(new THREE.CylinderGeometry(0.45 * u, 0.35 * u, 4 * u, 8), mat, 0.6 * u, 2 * u, 0);
  const torso = part(new THREE.CylinderGeometry(1.2 * u * fat, 1.0 * u * fat, 3.6 * u, 10), mat, 0, 5.8 * u, 0);
  const armLen = kind === "beast" ? 4.8 * u : 3.4 * u;
  const armL = new THREE.Group(), armR = new THREE.Group();
  for (const [arm, sx] of [[armL, -1], [armR, 1]]) {
    const a = part(new THREE.CylinderGeometry(0.32 * u, 0.26 * u, armLen, 8), mat, 0, -armLen / 2, 0); arm.add(a);
    arm.position.set(sx * 1.45 * u * fat, 7.4 * u, 0); g.add(arm);
  }
  const head = part(new THREE.SphereGeometry(kind === "pure" ? (0.9 + rnd() * 0.5) * u : 0.95 * u, 14, 10), mat, 0, 8.6 * u, 0);
  g.add(legL, legR, torso, head);
  // face: eyes and the grin
  const eyeM = new THREE.MeshBasicMaterial({ color: kind === "colossal" ? 0xfff2c0 : 0x1b1410 });
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.13 * u, 6, 6), eyeM); e.position.set(sx * 0.32 * u, 0.15 * u, 0.85 * u); head.add(e); }
  const grin = new THREE.Mesh(new THREE.BoxGeometry(0.9 * u, 0.08 * u, 0.1 * u), new THREE.MeshBasicMaterial({ color: kind === "colossal" ? 0xffffff : 0x5a1e14 }));
  grin.position.set(0, -0.35 * u, 0.85 * u); head.add(grin);
  if (kind === "colossal") {  // skinless: pale muscle bands, no hair
    const band = lam(0xf2d7c4);
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.1 * u, 0.12 * u, 0.2 * u), band); b.position.set(0, 4.6 * u + i * 0.55 * u, 1.05 * u); g.add(b); }
  } else if (kind === "armored") {  // plates on chest, shoulders and head
    const pm = lam(0xf4ecd8);
    const chest = part(new THREE.BoxGeometry(2.4 * u, 2.2 * u, 0.5 * u), pm, 0, 6.2 * u, 0.95 * u); g.add(chest);
    for (const sx of [-1, 1]) g.add(part(new THREE.SphereGeometry(0.6 * u, 8, 6), pm, sx * 1.4 * u, 7.5 * u, 0));
    head.add(part(new THREE.BoxGeometry(1.6 * u, 0.6 * u, 1.7 * u), pm, 0, 0.55 * u, 0));
  } else if (kind === "female") {  // blond hair bun
    const hair = lam(0xe8c766); head.add(part(new THREE.SphereGeometry(1.0 * u, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 0.1 * u, -0.08 * u));
    head.add(part(new THREE.SphereGeometry(0.42 * u, 8, 6), hair, 0, 0.5 * u, -0.9 * u));
  } else if (kind === "beast") {  // fur: a darker shaggy coat over the torso and head
    const fur = lam(0x4a3220);
    g.add(part(new THREE.SphereGeometry(1.5 * u, 10, 8), fur, 0, 6.6 * u, 0));
    head.add(part(new THREE.SphereGeometry(1.05 * u, 10, 8), fur, 0, 0.25 * u, -0.25 * u));
  } else if (rnd() < 0.7) {  // pure titans: random hair
    head.add(part(new THREE.SphereGeometry((0.95 + rnd() * 0.2) * u, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2.3), lam([0x3b2a1e, 0x1e1712, 0x8a6a3a, 0x5a4030][Math.floor(rnd() * 4)]), 0, 0.15 * u, -0.05 * u));
  }
  g.userData.titan = { legL, legR, armL, armR, u, phase: rnd() * 7 };
  // drawn as a pixel-art sprite; the hidden 3D body stays as the hit volume for anchors
  g.traverse((m) => { if (m.isMesh) m.visible = false; });
  const look = titanLook(kind, rnd); g.userData.look = look;
  g.add(titanSprite(look, h * 1.04));
  return g;
}

// A Survey Corps-style soldier: cloak in the troop colour, ODM gear blades. ~2.6 m figurine drawn at 4x.
export function makeSoldier(cloak = 0x2f6b3a, hair = 0x3b2a1e, look = null) {
  const g = new THREE.Group();
  const legs = part(new THREE.CylinderGeometry(0.9, 0.7, 4, 6), lam(0xefe6d2), 0, 2, 0);
  const body = part(new THREE.CylinderGeometry(1.1, 1.0, 3.4, 8), lam(0x8a5a35), 0, 5.6, 0);
  const cape = part(new THREE.ConeGeometry(2.0, 4.6, 10, 1, true), lam(cloak, { side: THREE.DoubleSide }), 0, 5.4, -0.4);
  const head = part(new THREE.SphereGeometry(1.0, 10, 8), lam(0xf0c9a8), 0, 8.2, 0);
  head.add(part(new THREE.SphereGeometry(1.05, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), lam(hair), 0, 0.1, -0.1));
  const steel = lam(0xd9dde3, { emissive: 0x333a40 });
  for (const sx of [-1, 1]) { const bl = part(new THREE.BoxGeometry(0.25, 0.4, 4.2), steel, sx * 1.6, 4.6, 1.4); bl.rotation.x = -0.4; g.add(bl);
    g.add(part(new THREE.BoxGeometry(0.8, 1.2, 1.6), lam(0x6f6a62), sx * 1.4, 3.8, -0.6)); }  // gas canisters
  g.add(legs, body, cape, head); g.scale.setScalar(4);
  g.traverse((m) => { if (m.isMesh) m.visible = false; });
  g.add(soldierSprite(look || defaultLook(cloak, hair, (hair * 7 + cloak) % 9973), 9.6));
  return g;
}

const HAIR = [["Levi", 0x15110e], ["Mikasa", 0x15110e], ["Armin", 0xe8c766], ["Historia", 0xe8c766], ["Hitch", 0xc9a56a], ["Hange", 0x5a3a24],
  ["Rico", 0xd8d8d8], ["Hannes", 0xc9a56a], ["Nile", 0x2a2a2a], ["Jean", 0x8a6a46], ["Sasha", 0x6b4226], ["Connie", 0x3a3a3a], ["Marlo", 0x2a2018]];
const hairOf = (name) => (HAIR.find(([k]) => name.includes(k)) || [0, 0x4a3220])[1];

export const SFX = { WALL_BREACH: "THE WALL IS BREACHED!", TITAN_SWARM: "TITANS!!", STRUCTURE_COLLAPSE: "CRASH!", SIGNAL_BLACKOUT: "LIGHTS OUT!", GATE_FAILURE: "THE GATE!" };

// House types per quarter: [kind, share]. hut | small | town (narrow, tall) | big (manor, guild hall)
const KINDS = { D01: [["small", 0.45], ["town", 0.3], ["big", 0.1], ["hut", 0.15]], D02: [["town", 0.6], ["big", 0.22], ["small", 0.18]],
  D03: [["big", 0.45], ["small", 0.4], ["hut", 0.15]], D04: [["big", 0.35], ["small", 0.4], ["hut", 0.25]], D05: [["town", 0.4], ["small", 0.4], ["big", 0.2]],
  D06: [["hut", 0.5], ["small", 0.4], ["big", 0.1]] };

export class City3D {
  constructor(el) {
    this.el = el;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(el.clientWidth, el.clientHeight);
    this.renderer.toneMapping = THREE.NoToneMapping;
    el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, el.clientWidth / el.clientHeight, 0.5, 30000);
    this.camera.position.set(0, 2200, 2600);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI * 0.49; this.controls.minDistance = 30; this.controls.maxDistance = 6000;
    this.clock = new THREE.Clock();
    this.uniforms = { uNight: { value: 0 }, uTime: { value: 0 }, uWin: { value: new THREE.Color(0xffc46b) } };
    this.hour = 6; this.follow = null; this.fly = null; this.dyn = {}; this.pickables = [];
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2); this.scene.add(this.sun);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x302040, 1.1); this.scene.add(this.hemi);
    this.scene.fog = new THREE.Fog(0x9fb0b8, 3500, 15000);
    addEventListener("resize", () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }
  // Retro pixel look: render the same 3D scene at low resolution and scale it up with hard edges.
  setPixel(on, ratio) {
    this.pixel = on; if (ratio) this.pixelRatio = ratio;
    this.renderer.domElement.style.imageRendering = on ? "pixelated" : "auto";
    this.resize();
  }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    this.renderer.setPixelRatio(this.pixel ? (this.pixelRatio || 0.75) : Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // --------------------------------------------------------------- build
  build(scene) {
    if (this.root) this.scene.remove(this.root);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.data = scene; this.pal = PALETTES[scene.universe.id];
    this.uniforms.uWin.value.set(this.pal.win);
    this.pickables = []; this.wallMeshes = []; this.bigLabels = []; this.dyn = {}; this._zeroKey = null; this.zeroVeh = {}; this.incObjs = {}; this.heroObjs = {}; this.facObjs = {};
    const P = this.pal;
    // ground + land + river
    const g = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshLambertMaterial({ color: P.ground }));
    g.rotation.x = -Math.PI / 2; g.position.y = -2; this.root.add(g); this.ground = g;
    const shape = (ring) => new THREE.Shape(ring.map((p) => new THREE.Vector2(p[0] - C, p[1] - C)));
    const flat = (ring, color, y, mat) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape(ring)), mat || new THREE.MeshLambertMaterial({ color }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; this.root.add(m); return m;
    };
    flat(scene.boundary, P.land, -1);
    this.waterMat = new THREE.MeshLambertMaterial({ color: P.water, emissive: P.water, emissiveIntensity: 0.25 });
    flat(scene.river, 0, 0.5, this.waterMat);
    // cobblestone grain on the town ground
    const dots = document.createElement("canvas"); dots.width = dots.height = 64; const dg = dots.getContext("2d");
    for (let i = 0; i < 40; i++) { dg.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},0.07)`; dg.fillRect(Math.random() * 64, Math.random() * 64, 6 + Math.random() * 8, 4 + Math.random() * 6); }
    const dt = new THREE.CanvasTexture(dots); dt.wrapS = dt.wrapT = THREE.RepeatWrapping; dt.repeat.set(120, 120);
    flat(scene.boundary, 0, -0.5, new THREE.MeshBasicMaterial({ map: dt, transparent: true, depthWrite: false }));
    this.buildWall(scene);
    // district borders + floating names
    for (const d of scene.districts) {
      const pts = d.ring.map((p) => toV(p, 1.5));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: P.accent }));
      this.root.add(line);
      const s = textSprite(d.name.toUpperCase(), { size: 60, color: "#f3ead6", stroke: "#1b1410", scale: 3.0 }); s.position.copy(toV(d.center, 260));
      s.userData = { kind: "district", id: d.id }; this.root.add(s); this.bigLabels.push(s);
    }
    this.buildRoads(scene); this.buildBuildings(scene); this.buildFacilities(scene);
    // dynamic groups
    for (const k of ["zones", "flows", "heroes", "routes", "hotspots", "fx", "zero"]) { this.dyn[k] = new THREE.Group(); this.root.add(this.dyn[k]); }
    this.flyTo([1800, 1600], 2300, 0.85);
  }

  // The 50 m Wall around the district, with the outer gate (north, titan land) and the inner gate (south),
  // cannons on the wall-top and the Forest of Giant Trees beyond.
  buildWall(scene) {
    const P = this.pal, ring = scene.boundary, H = 60, T = 22;
    const stone = lam(P.wall), top = lam(0x8d8371), dark = new THREE.MeshBasicMaterial({ color: 0x1b1410 });
    const courseMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 });
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const north = Math.max(...ys), south = Math.min(...ys), midX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cannonGeo = new THREE.CylinderGeometry(2.2, 2.8, 16, 8); cannonGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < ring.length - 1; i++) {
      const a = toV(ring[i], 0), b = toV(ring[i + 1], 0), len = a.distanceTo(b); if (len < 1) continue;
      const mid = a.clone().add(b).multiplyScalar(0.5), ang = Math.atan2(b.x - a.x, b.z - a.z);
      const w = new THREE.Mesh(new THREE.BoxGeometry(T, H, len + T), stone); w.position.set(mid.x, H / 2, mid.z); w.rotation.y = ang; this.root.add(w); (this.wallMeshes ||= []).push(w);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(T + 6, 4, len + T + 6), top); cap.position.set(mid.x, H + 2, mid.z); cap.rotation.y = ang; this.root.add(cap);
      for (let k = 0; k < 6; k++) { const course = new THREE.Mesh(new THREE.BoxGeometry(T + 0.6, 0.8, len + T), courseMat); course.position.set(mid.x, 8 + k * 9, mid.z); course.rotation.y = ang; this.root.add(course); }
      const n = Math.floor(len / 260);
      for (let k = 1; k <= n; k++) { const c = new THREE.Mesh(cannonGeo, dark); c.position.copy(a.clone().lerp(b, k / (n + 1))); c.position.y = H + 8; c.rotation.y = ang + Math.PI / 2; this.root.add(c); }
    }
    for (const [y, label, out] of [[north, "OUTER GATE", 1], [south, "INNER GATE", -1]]) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(70, 42, T + 4), dark); g.position.copy(toV([midX, y], 21)); this.root.add(g);
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(35, 35, T + 4, 16, 1, false, 0, Math.PI), dark); arch.rotation.z = Math.PI / 2; arch.rotation.y = Math.PI / 2; arch.position.copy(toV([midX, y], 42)); this.root.add(arch);
      const t = textSprite(label, { size: 44, color: "#f3ead6", bg: "#3a2a1c", scale: 1.0 }); t.position.copy(toV([midX, y + out * 10], H + 70)); this.root.add(t); this.bigLabels.push(t);
    }
    // forest beyond the wall
    const rnd = seeded(scene.universe.id + "forest"), trees = [];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let i = 0; i < 900; i++) {
      const p = [x0 - 1600 + rnd() * (x1 - x0 + 3200), y0 - 1600 + rnd() * (y1 - y0 + 3200)];
      const out = Math.max(x0 - p[0], p[0] - x1, y0 - p[1], p[1] - y1);
      if (out > 120 && !(Math.abs(p[0] - midX) < 160 && (p[1] > y1 || p[1] < y0))) trees.push([p, 0.8 + rnd() * 1.6]);
    }
    const tg = new THREE.ConeGeometry(14, 60, 6); tg.translate(0, 38, 0);
    const trunk = new THREE.CylinderGeometry(3, 4, 12, 5); trunk.translate(0, 6, 0);
    const tm = new THREE.InstancedMesh(tg, lam(P.tree), trees.length), tk = new THREE.InstancedMesh(trunk, lam(0x5a3e25), trees.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    trees.forEach(([p, k], i) => { m.compose(toV(p, 0), q, s.set(k, k, k)); tm.setMatrixAt(i, m); tk.setMatrixAt(i, m); });
    this.root.add(tm, tk);
    this.buildMountains(scene);
  }

  // Rolling hills and a ring of snow-capped mountains on the horizon, like the land outside the Walls.
  buildMountains(scene) {
    const rnd = seeded(scene.universe.id + "mountains"), P = this.pal;
    const rock = new THREE.MeshLambertMaterial({ color: 0x7b7668, flatShading: true }), rockD = new THREE.MeshLambertMaterial({ color: 0x5f5b50, flatShading: true });
    const snow = new THREE.MeshLambertMaterial({ color: 0xf4f6f8, flatShading: true }), hill = new THREE.MeshLambertMaterial({ color: P.ground, flatShading: true });
    const hillD = new THREE.MeshLambertMaterial({ color: new THREE.Color(P.ground).multiplyScalar(0.82), flatShading: true });
    for (let i = 0; i < 70; i++) {  // hills between the forest and the mountains
      const a = rnd() * Math.PI * 2, d = 3600 + rnd() * 2200, r = 500 + rnd() * 700, h = 120 + rnd() * 260;
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), i % 3 ? hill : hillD);
      m.scale.set(r, h, r * (0.7 + rnd() * 0.6)); m.position.set(Math.cos(a) * d, -4, Math.sin(a) * d); m.rotation.y = rnd() * 6; this.root.add(m);
    }
    for (let i = 0; i < 64; i++) {  // the mountain ring
      const a = (i / 64) * Math.PI * 2 + rnd() * 0.08, d = 6500 + rnd() * 3000, r = 700 + rnd() * 1100, h = 900 + rnd() * 1700;
      const g = new THREE.ConeGeometry(r, h, 6 + Math.floor(rnd() * 3), 3); const pos = g.attributes.position;
      for (let k = 0; k < pos.count; k++) if (pos.getY(k) < h / 2 - 1) { pos.setX(k, pos.getX(k) * (0.8 + rnd() * 0.4)); pos.setZ(k, pos.getZ(k) * (0.8 + rnd() * 0.4)); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, rnd() < 0.5 ? rock : rockD); m.position.set(Math.cos(a) * d, h / 2 - 20, Math.sin(a) * d); m.rotation.y = rnd() * 6; this.root.add(m);
      if (h > 1300) { const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, h * 0.3, 6), snow); cap.position.set(0, h * 0.35 + 2, 0); m.add(cap); }
    }
  }

  buildRoads(scene) {
    const P = this.pal, pos = [], col = [], idx = {};
    const cBase = new THREE.Color(P.road), cAve = new THREE.Color(P.avenue), cBridge = new THREE.Color(P.wall);
    scene.roads.forEach((r, i) => {
      const a = toV(r.a, 0), b = toV(r.b, 0); const w = r.t === "avenue" ? 22 : r.t === "bridge" ? 24 : 14;
      const dir = new THREE.Vector3().subVectors(b, a).normalize(); const n = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(w / 2);
      const y = r.t === "bridge" ? 6 : 0.8;
      const q = [a.clone().add(n), a.clone().sub(n), b.clone().add(n), b.clone().sub(n)].map((v) => (v.y = y, v));
      for (const v of [q[0], q[1], q[2], q[2], q[1], q[3]]) pos.push(v.x, v.y, v.z);
      const c = r.t === "bridge" ? cBridge : r.t === "avenue" ? cAve : cBase;
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
      idx[r.id] = { i, base: c.clone() };
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    this.roadMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.root.add(this.roadMesh); this.roadIdx = idx;
    // spatial hash for building placement
    this.roadHash = new Map();
    for (const r of scene.roads) {
      const k = `${Math.floor((r.a[0] + r.b[0]) / 2 / 200)},${Math.floor((r.a[1] + r.b[1]) / 2 / 200)}`;
      (this.roadHash.get(k) || this.roadHash.set(k, []).get(k)).push(r);
    }
  }
  nearRoad(p, d) {
    const cx = Math.floor(p[0] / 200), cy = Math.floor(p[1] / 200);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of this.roadHash.get(`${cx + i},${cy + j}`) || []) if (segDist(p, r.a, r.b) < d) return true;
    return false;
  }

  buildBuildings(scene) {
    const P = this.pal;
    // low medieval town: 2-5 storey timber and plaster houses; church towers in the market and chapel quarters
    const PROFILE = { D01: [9, 18, 0.8], D02: [11, 26, 0.75], D03: [7, 13, 0.55], D04: [8, 16, 0.6], D05: [9, 20, 0.6], D06: [6, 10, 0.45] };
    const list = [], trees = [];
    const facPts = scene.facilities.map((f) => f.p);
    for (const cell of scene.cells) {
      const rnd = seeded(scene.universe.id + cell.id);
      const [hmin, hmax, fill] = PROFILE[cell.d];
      const xs = cell.ring.map((p) => p[0]), ys = cell.ring.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const target = Math.round((cell.area / 1700) * fill) + 3;
      let placed = 0;
      for (let t = 0; t < target * 10 && placed < target; t++) {
        const fw = 24 + rnd() * (cell.d === "D03" ? 55 : 34), fd = 24 + rnd() * 32;
        const p = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
        if (!inPoly(p, cell.ring) || this.nearRoad(p, Math.max(fw, fd) / 2 + 9)) continue;
        if (facPts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 45)) continue;
        if (list.some((b) => b.cell === cell.id && Math.abs(b.p[0] - p[0]) < (b.w + fw) / 2 + 3 && Math.abs(b.p[1] - p[1]) < (b.d + fd) / 2 + 3)) continue;
        // what kind of house: huts at the edge of town, narrow tall townhouses in the market, big manors, small cottages
        const mix = KINDS[cell.d] || KINDS.D01; let kind = "small", rr = rnd();
        for (const [k, pr] of mix) { if (rr < pr) { kind = k; break; } rr -= pr; }
        const tower = (cell.d === "D02" || cell.d === "D05") && rnd() < 0.05;
        let bw, bd, h, rh, c = P.bld[Math.floor(rnd() * P.bld.length)], roof = P.roof[Math.floor(rnd() * P.roof.length)];
        if (tower) { kind = "tower"; bw = bd = 16; h = 42 + rnd() * 16; rh = 26; }
        else if (kind === "hut") { bw = 10 + rnd() * 6; bd = 9 + rnd() * 5; h = 4 + rnd() * 2; rh = Math.min(bw, bd) * 0.75; roof = [0xb8944e, 0xa8844a, 0xc4a25e][Math.floor(rnd() * 3)]; c = [0x9a7a52, 0x8a6a46, 0xb09068][Math.floor(rnd() * 3)]; }
        else if (kind === "town") { bw = 12 + rnd() * 6; bd = 20 + rnd() * 10; h = 14 + rnd() * 12 * (0.6 + Math.min(cell.pop / 1500, 0.8)); rh = Math.min(bw, bd) * (0.6 + rnd() * 0.25); }
        else if (kind === "big") { bw = 34 + rnd() * 18; bd = 26 + rnd() * 12; h = 12 + rnd() * 7; rh = Math.min(bw, bd) * (0.4 + rnd() * 0.15); }
        else { bw = 14 + rnd() * 9; bd = 13 + rnd() * 9; h = 7 + rnd() * 5; rh = Math.min(bw, bd) * (0.45 + rnd() * 0.2); }
        if (list.some((b) => b.cell === cell.id && Math.abs(b.p[0] - p[0]) < (b.w + bw) / 2 + 3 && Math.abs(b.p[1] - p[1]) < (b.d + bd) / 2 + 3)) continue;
        list.push({ cell: cell.id, p, w: bw, d: bd, h, c, r: (rnd() - 0.5) * 0.25, roof, rh, kind });
        placed++;
      }
      if (cell.d === "D06" || rnd() < 0.15) for (let k = 0; k < 4; k++) {
        const p = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
        if (inPoly(p, cell.ring) && !this.nearRoad(p, 14)) trees.push(p);
      }
    }
    this.blds = list;
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const U = this.uniforms;
    const powerAttr = new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1), 1);
    geo.setAttribute("aPower", powerAttr);
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aPower; varying vec3 vWP; varying vec3 vWN; varying float vPow;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvec4 wpp = modelMatrix * instanceMatrix * vec4(transformed,1.0); vWP = wpp.xyz; vWN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vPow = aPower;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight; uniform float uTime; uniform vec3 uWin; varying vec3 vWP; varying vec3 vWN; varying float vPow;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float side = 1.0 - step(0.9, abs(vWN.y));
          vec2 uvw = vec2(abs(vWN.x) > 0.5 ? vWP.z : vWP.x, vWP.y);
          vec2 cellw = fract(uvw / vec2(7.0, 6.0));
          float win = side * step(0.25, cellw.x) * step(cellw.x, 0.75) * step(0.3, cellw.y) * step(cellw.y, 0.8) * step(4.0, vWP.y);
          float lit = step(0.42, fract(sin(dot(floor(uvw / vec2(7.0, 6.0)), vec2(12.9898, 78.233))) * 43758.5453));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, win);
          float beam = side * max(step(fract(vWP.y / 6.0), 0.08), step(fract(uvw.x / 7.0), 0.07)) * step(3.6, vWP.y) * (1.0 - win);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.20, 0.12), beam * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.55, 0.50) * (0.85 + 0.15 * step(0.5, fract(vWP.y / 1.2 + step(0.5, fract(uvw.x / 3.0)) * 0.5))), side * step(vWP.y, 3.4));
          totalEmissiveRadiance += uWin * win * lit * uNight * vPow * 1.6;
          float roofLine = step(0.92, abs(vWN.y)) * 0.0;
          diffuseColor.rgb *= 1.0 - 0.18 * step(0.5, fract(vWP.y / 3.0 + 0.0)) * side * 0.4;`);
    };
    this.bldMesh = new THREE.InstancedMesh(geo, mat, list.length);
    const outline = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide });
    outline.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += normal * vec3(0.06, 0.02, 0.06);"); };
    this.bldOutline = new THREE.InstancedMesh(geo, outline, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.cellBlds = {};
    list.forEach((b, i) => {
      q.setFromAxisAngle(up, b.r); s.set(b.w, b.h, b.d);
      m.compose(toV(b.p, 0), q, s); this.bldMesh.setMatrixAt(i, m); this.bldOutline.setMatrixAt(i, m);
      this.bldMesh.setColorAt(i, new THREE.Color(b.c)); (this.cellBlds[b.cell] ||= []).push(i);
    });
    this.bldMesh.instanceColor.needsUpdate = true;
    this.root.add(this.bldOutline, this.bldMesh);
    // pitched roofs (gable prism, ridge along the building's long side)
    const rg = new THREE.BufferGeometry();
    const A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], Cc = [0.5, 0, 0.5], D = [-0.5, 0, 0.5], E = [0, 1, -0.5], F = [0, 1, 0.5];
    rg.setAttribute("position", new THREE.Float32BufferAttribute([...A, ...D, ...F, ...A, ...F, ...E, ...B, ...E, ...F, ...B, ...F, ...Cc, ...A, ...E, ...B, ...D, ...Cc, ...F], 3));
    rg.computeVertexNormals();
    this.roofMesh = new THREE.InstancedMesh(rg, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), list.length);
    list.forEach((b, i) => { this.setRoof(i, b, 1); this.roofMesh.setColorAt(i, new THREE.Color(b.roof)); });
    this.roofMesh.instanceColor.needsUpdate = true; this.root.add(this.roofMesh);
    // chimneys on cottages and townhouses
    const chim = list.map((b, i) => [b, i]).filter(([b]) => b.kind === "small" || b.kind === "town");
    const cg = new THREE.BoxGeometry(2.2, 6, 2.2); cg.translate(0, 3, 0);
    const cm = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial({ color: 0x8a7f6c }), chim.length);
    chim.forEach(([b], k) => { const off = new THREE.Vector3(b.w * 0.25, 0, 0).applyAxisAngle(up, b.r); const v = toV(b.p, b.h + b.rh * 0.35).add(off); m.compose(v, q.identity(), s.set(1, 1, 1)); cm.setMatrixAt(k, m); });
    this.root.add(cm);
    // trees: cartoon cones
    const tg = new THREE.ConeGeometry(7, 22, 6); tg.translate(0, 13, 0);
    const tm = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial({ color: P.tree }), trees.length);
    trees.forEach((p, i) => { m.compose(toV(p, 0), q.identity(), s.set(1, 0.8 + (i % 5) * 0.12, 1)); tm.setMatrixAt(i, m); });
    this.root.add(tm);
  }

  setRoof(i, b, crushed) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.r + (b.w > b.d ? Math.PI / 2 : 0) + (crushed < 1 ? 0.08 : 0));
    const sw = b.w > b.d ? b.d : b.w, sd = b.w > b.d ? b.w : b.d;
    m.compose(toV(b.p, b.h * crushed), q, new THREE.Vector3(sw + 2, crushed < 1 ? 0.01 : b.rh, sd + 2)); this.roofMesh.setMatrixAt(i, m);
  }

  buildFacilities(scene) {
    const P = this.pal;
    const ICON = { HOSPITAL: "🏥", SHELTER: "⛺", WAREHOUSE: "📦", MEDICAL_CENTRE: "⚕️", EMERGENCY_STATION: "⚔️" };
    for (const f of scene.facilities) {
      const grp = new THREE.Group(); grp.position.copy(toV(f.p, 0));
      let body;
      if (f.type === "HOSPITAL") { body = new THREE.Mesh(new THREE.BoxGeometry(40, 34, 40), new THREE.MeshLambertMaterial({ color: 0xf2ead8 })); body.position.y = 17;
        const cr = new THREE.Mesh(new THREE.BoxGeometry(26, 2, 8), new THREE.MeshBasicMaterial({ color: 0xff2e3e })); cr.position.y = 35; const cr2 = cr.clone(); cr2.rotation.y = Math.PI / 2; grp.add(cr, cr2); }
      else if (f.type === "SHELTER") { body = new THREE.Mesh(new THREE.CylinderGeometry(4, 30, 34, 8), new THREE.MeshLambertMaterial({ color: 0xcdb98f })); body.position.y = 17; }  // canvas refugee tent
      else if (f.type === "WAREHOUSE") { body = new THREE.Mesh(new THREE.BoxGeometry(56, 18, 30), new THREE.MeshLambertMaterial({ color: 0x9a6a3c })); body.position.y = 9; }  // timber granary
      else if (f.type === "MEDICAL_CENTRE") { body = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 20, 12), new THREE.MeshLambertMaterial({ color: 0xe0fbfc })); body.position.y = 10; }
      else { body = new THREE.Mesh(new THREE.CylinderGeometry(14, 18, 40, 6), new THREE.MeshLambertMaterial({ color: 0x6f6658 })); body.position.y = 20; }  // garrison watch-tower
      const ol = new THREE.Mesh(body.geometry, new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide })); ol.scale.setScalar(1.08); body.add(ol);
      grp.add(body);
      const ring = new THREE.Mesh(new THREE.RingGeometry(30, 36, 32), new THREE.MeshBasicMaterial({ color: 0x3ddc97, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 1.2; grp.add(ring);
      const icon = textSprite(ICON[f.type], { size: 60, font: "sans-serif", pad: 8, scale: 0.9 }); icon.position.y = 70; grp.add(icon);
      body.userData = icon.userData = { kind: "facility", id: f.id };
      this.pickables.push(body, icon); this.root.add(grp);
      this.facObjs[f.id] = { grp, ring, body };
    }
  }

  // -------------------------------------------------------------- updates
  update(st) {
    this.st = st;
    this.setHour(st.hour);
    // roads
    const col = this.roadMesh.geometry.attributes.color;
    for (const [rid, o] of Object.entries(this.roadIdx)) {
      const s = st.roads[rid]?.[0] || "OPEN";
      const c = s === "BLOCKED" ? new THREE.Color(0xff1a1a) : s === "DAMAGED" ? new THREE.Color(0xff8c42) : o.base;
      for (let k = 0; k < 6; k++) col.setXYZ(o.i * 6 + k, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
    // buildings: damage tint, collapse, blackout
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const power = this.bldMesh.geometry.attributes.aPower;
    const blackout = st.incidents.filter((i) => i.status !== "RESOLVED" && i.event_type === "SIGNAL_BLACKOUT");  // lamps go dark
    for (const [cid, ids] of Object.entries(this.cellBlds)) {
      const c = st.cells[cid]; const inten = c ? c[2] : 0;
      for (const i of ids) {
        const b = this.blds[i];
        const col2 = new THREE.Color(b.c);
        if (c && c[1] === "UNSAFE") col2.lerp(new THREE.Color(0xc0392b), 0.55);
        else if (c && c[1] === "CAUTION") col2.lerp(new THREE.Color(0xe0a030), 0.3);
        this.bldMesh.setColorAt(i, col2);
        const crushed = inten > 0.62 ? 0.35 + (1 - inten) * 0.5 : 1;
        q.setFromAxisAngle(up, b.r + (crushed < 1 ? 0.08 : 0)); s.set(b.w, b.h * crushed, b.d);
        m.compose(toV(b.p, 0), q, s); this.bldMesh.setMatrixAt(i, m); this.bldOutline.setMatrixAt(i, m);
        this.setRoof(i, b, crushed);
        power.setX(i, blackout.some((z) => Math.hypot(z.p[0] - b.p[0], z.p[1] - b.p[1]) < z.radius_km * 1000) ? 0 : 1);
      }
    }
    this.bldMesh.instanceColor.needsUpdate = true; this.bldMesh.instanceMatrix.needsUpdate = true;
    this.bldOutline.instanceMatrix.needsUpdate = true; power.needsUpdate = true; this.roofMesh.instanceMatrix.needsUpdate = true;
    // facilities status rings
    for (const [fid, o] of Object.entries(this.facObjs)) {
      const f = st.facilities[fid]; if (!f) continue;
      o.ring.material.color.set(f.status === "OFFLINE" ? 0xff2e3e : f.status === "DEGRADED" ? 0xffd23f : 0x3ddc97);
      o.body.material.emissive?.set(f.status === "OFFLINE" ? 0x550000 : 0x000000);
    }
    this.updateIncidents(st); this.updateFlows(st); this.updateHeroes(st); this.updateHotspots(st); this.updateZero(st.zero_hour);
  }

  updateIncidents(st) {
    const live = new Set();
    for (const inc of st.incidents) {
      if (inc.status === "RESOLVED") continue;
      live.add(inc.event_id);
      let o = this.incObjs[inc.event_id];
      if (!o) { o = this.incObjs[inc.event_id] = this.makeIncident(inc); this.dyn.zones.add(o.grp); }
      o.grp.userData.status = inc.status;
      o.dome.material.color.set(inc.status === "CONTAINED" ? 0xe0a030 : inc.fake ? 0x7d5ba6 : 0xc0392b);
    }
    for (const [id, o] of Object.entries(this.incObjs)) if (!live.has(id)) { this.dyn.zones.remove(o.grp); delete this.incObjs[id]; }
  }

  makeIncident(inc) {
    const grp = new THREE.Group(); grp.position.copy(toV(inc.p, 0));
    const r = inc.radius_km * 1000;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xc0392b, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
    const wire = new THREE.Mesh(dome.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.08 }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 10, r, 64), new THREE.MeshBasicMaterial({ color: 0xc0392b, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 2;
    grp.add(dome, wire, ring);
    const fx = new THREE.Group(); grp.add(fx);
    const t = inc.event_type, V = (inc.villain || "").toLowerCase();
    const seedN = [...inc.event_id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const titan = (kind, h, x, z, walk = 0) => {
      const ti = makeTitan(kind, h, seedN + fx.children.length * 7); ti.position.set(x, 0, z); ti.rotation.y = Math.random() * 7;
      if (walk) ti.userData.orbit = { r: Math.hypot(x, z), a: Math.atan2(z, x), s: walk, h: 0, walk: true };
      fx.add(ti); return ti;
    };
    const rubble = (n, spread, col = 0x8a8170) => { for (let i = 0; i < n; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(6 + Math.random() * 14, 4 + Math.random() * 10, 6 + Math.random() * 14), lam(col));
      d.position.set((Math.random() - 0.5) * spread, Math.random() * 6, (Math.random() - 0.5) * spread); d.rotation.set(Math.random(), Math.random(), Math.random()); fx.add(d); } };
    const steam = (n, y0, spread) => { for (let i = 0; i < n; i++) {
      const st = new THREE.Mesh(new THREE.SphereGeometry(18 + Math.random() * 24, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf4f1ea, transparent: true, opacity: 0.2, depthWrite: false }));
      st.position.set((Math.random() - 0.5) * spread, y0 + Math.random() * 60, (Math.random() - 0.5) * spread); st.userData.steam = { y0, k: Math.random() }; fx.add(st); } };
    if (t === "WALL_BREACH") {  // the Colossal Titan looms over the breach in a cloud of steam, pure titans pour in
      if (!V || V.includes("colossal")) { titan("colossal", 220, 0, 0); steam(12, 200, 260); }
      for (let i = 0; i < 5; i++) titan("pure", 40 + Math.random() * 30, (Math.random() - 0.5) * r * 1.2, (Math.random() - 0.5) * r * 1.2, 0.08 + Math.random() * 0.08);
      rubble(30, r * 0.7, 0xa99d85);
      const l = new THREE.PointLight(0xffb070, 3, 900, 1.2); l.position.y = 240; fx.add(l);
    } else if (t === "TITAN_SWARM") {  // a horde of mindless titans wandering the streets
      for (let i = 0; i < 10; i++) titan("pure", 36 + Math.random() * 44, (Math.random() - 0.5) * r * 1.4, (Math.random() - 0.5) * r * 1.4, 0.06 + Math.random() * 0.1);
    } else if (t === "STRUCTURE_COLLAPSE") {
      if (V.includes("female")) { titan("female", 70, 0, 0); steam(3, 70, 90); }
      rubble(40, r * 1.4, 0x8a7f6c);
      for (let i = 0; i < 8; i++) { const dust = new THREE.Mesh(new THREE.SphereGeometry(30 + Math.random() * 30, 8, 6), new THREE.MeshBasicMaterial({ color: 0xc9b79c, transparent: true, opacity: 0.25 }));
        dust.position.set((Math.random() - 0.5) * r, 20 + Math.random() * 40, (Math.random() - 0.5) * r); dust.userData.dust = true; fx.add(dust); }
    } else if (t === "SIGNAL_BLACKOUT") {  // the Beast Titan's rock barrage: boulders fall, smoke rises where lamps and flare towers were
      if (!V || V.includes("beast")) titan("beast", 84, r * 0.8, 0);
      for (let i = 0; i < 10; i++) { const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(5 + Math.random() * 8), lam(0x7a7266));
        rock.userData.fall = { x: (Math.random() - 0.5) * r * 1.5, z: (Math.random() - 0.5) * r * 1.5, k: Math.random() }; fx.add(rock); }
      for (let i = 0; i < 5; i++) { const sm = new THREE.Mesh(new THREE.CylinderGeometry(10, 26, 160, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x2b2622, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
        sm.position.set((Math.random() - 0.5) * r, 80, (Math.random() - 0.5) * r); fx.add(sm); }
    } else if (t === "GATE_FAILURE") {  // the Armored Titan smashes through
      if (!V || V.includes("armored")) { titan("armored", 72, 0, 0); steam(3, 75, 90); }
      rubble(30, r * 1.0, 0x9d927e);
    }
    if (inc.villain === "ZERO HOUR") {  // the Zero Hour layer draws its own green crisis zone and labels
      dome.visible = wire.visible = ring.visible = false;
      grp.userData = { kind: "incident", id: inc.event_id }; return { grp, dome, fx };
    }
    const label = textSprite(inc.fake ? "???" : SFX[t], { size: 80, color: "#f3ead6", stroke: "#6b1a10", scale: 2.2 }); label.position.y = 330; grp.add(label);
    const tag = textSprite(`${inc.event_id}${inc.villain ? " · " + inc.villain : ""}`, { size: 40, color: "#f3ead6", bg: "#7a1f14", scale: 1.1 }); tag.position.y = 270; grp.add(tag);
    grp.userData = { kind: "incident", id: inc.event_id };
    dome.userData = { kind: "incident", id: inc.event_id }; this.pickables.push(dome);
    return { grp, dome, fx };
  }

  routeCurve(xy, h = 4) {
    const pts = xy.map((p) => toV(p, h));
    const lens = [0]; for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return { pts, lens, total: lens[lens.length - 1] || 1 };
  }
  along(rc, t) {
    const d = (t % 1) * rc.total; let i = 1;
    while (i < rc.lens.length - 1 && rc.lens[i] < d) i++;
    const a = rc.pts[i - 1], b = rc.pts[i] || a; const seg = rc.lens[i] - rc.lens[i - 1] || 1;
    return a.clone().lerp(b, (d - rc.lens[i - 1]) / seg);
  }
  updateFlows(st) {
    const key = JSON.stringify([st.evacuations.map((e) => [e.id, e.xy.length, e.rerouted]), st.shipments.map((s) => [s.id, s.rerouted])]);
    if (key === this._flowKey) return;
    this._flowKey = key;
    this.dyn.flows.clear(); this.flows = [];
    const civGeo = new THREE.CapsuleGeometry(2.2, 4, 2, 6), civMat = new THREE.MeshBasicMaterial({ color: 0x3d6f9e });
    const truckGeo = new THREE.BoxGeometry(9, 7, 16), truckMat = new THREE.MeshLambertMaterial({ color: 0x8a5a35, emissive: 0x2a1608 });  // supply wagons
    const medMat = new THREE.MeshBasicMaterial({ color: 0xff8c42 });
    for (const e of st.evacuations) {
      if (e.xy.length < 2) continue;
      const rc = this.routeCurve(e.xy, 5); const n = Math.max(3, Math.min(28, Math.round(e.people / 60)));
      const mesh = new THREE.InstancedMesh(civGeo, e.kind === "MEDEVAC" ? medMat : civMat, n);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(rc.pts), new THREE.LineDashedMaterial({ color: e.kind === "MEDEVAC" ? 0xff8c42 : 0x3d6f9e, dashSize: 14, gapSize: 10 }));
      line.computeLineDistances(); this.dyn.flows.add(line, mesh);
      this.flows.push({ rc, mesh, n, speed: 0.05 + Math.random() * 0.03 });
    }
    for (const s of st.shipments) {
      if (s.xy.length < 2) continue;
      const rc = this.routeCurve(s.xy, 6); const mesh = new THREE.InstancedMesh(truckGeo, truckMat, 2);
      this.dyn.flows.add(mesh); this.flows.push({ rc, mesh, n: 2, speed: 0.04, truck: true });
    }
  }
  showRoutes(rec, fast) {
    this.dyn.routes.clear();
    const tube = (xy, color, r, h) => {
      const rc = this.routeCurve(xy, h);
      const curve = new THREE.CatmullRomCurve3(rc.pts, false, "catmullrom", 0.01);
      return new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, rc.pts.length * 4), r, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    };
    if (fast && fast.xy) this.dyn.routes.add(tube(fast.xy, 0xc0392b, 4, 12));
    if (rec && rec.xy) this.dyn.routes.add(tube(rec.xy, 0x3ddc97, 7, 18));
  }
  updateHeroes(st) {
    const live = new Set();
    for (const h of st.heroes) {
      live.add(h.hero_id);
      let o = this.heroObjs[h.hero_id];
      if (!o) {
        const ini = h.name.replace(/\(.*\)/, "").trim().split(" ").map((w) => w[0]).join("").slice(0, 2);
        const troop = (PALETTES[h.home] || this.pal).accent;
        const sp = badgeSprite(ini, "#" + new THREE.Color(troop).getHexString(), h.name.match(/\((.*)\)/)?.[1] || h.name);
        const fig = h.name.includes("(Attack Titan)") || h.name.includes("(Jaw Titan)") ? makeTitan("pure", 60, 3) : makeSoldier(troop, hairOf(h.name));
        if (fig.userData.titan) fig.traverse((m) => { if (m.material && m.material !== INK && m.material.color) { m.material = m.material.clone(); m.material.color.lerp(new THREE.Color(0x7a4a30), 0.4); } });
        const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x2a2a2a }));
        const grp = new THREE.Group(); sp.position.y = 110; grp.add(sp, fig, wire);
        sp.userData = { kind: "hero", id: h.hero_id }; this.pickables.push(sp);
        grp.position.copy(toV(h.xy, 0)); this.dyn.heroes.add(grp);
        o = this.heroObjs[h.hero_id] = { grp, sp, fig, wire, target: toV(h.xy, 0) };
      }
      o.target = toV(h.xy, 0); o.data = h;
    }
    for (const [id, o] of Object.entries(this.heroObjs)) if (!live.has(id)) { this.dyn.heroes.remove(o.grp); delete this.heroObjs[id]; }
  }
  updateHotspots(st) {
    this.dyn.hotspots.clear();
    for (const h of st.hotspots) {
      const r = 60 + Math.sqrt(h.sensors) * 30;
      const m = new THREE.Mesh(new THREE.RingGeometry(r - 6, r, 48), new THREE.MeshBasicMaterial({ color: 0xe0a030, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      m.rotation.x = -Math.PI / 2; m.position.copy(toV(h.xy, 3)); m.userData.pulse = true; this.dyn.hotspots.add(m);
    }
  }

  // --------------------------------------------------------------- time
  setHour(hour) { this.targetHour = hour; }
  applyHour(hour) {
    const P = this.pal; if (!P) return;
    const sunUp = Math.sin(((hour - 6) / 12) * Math.PI); // 1 at noon, <0 at night
    const day = THREE.MathUtils.clamp((sunUp + 0.12) * 1.8, 0, 1);
    const dusk = THREE.MathUtils.clamp(1 - Math.abs(sunUp) * 3.2, 0, 1);
    const sky = new THREE.Color(P.sky.night).lerp(new THREE.Color(P.sky.day), day).lerp(new THREE.Color(P.sky.dusk), dusk * 0.7);
    this.scene.background = sky; this.scene.fog.color.copy(sky);
    const ang = ((hour - 6) / 24) * Math.PI * 2;
    this.sun.position.set(Math.cos(ang) * 3000, Math.max(Math.sin(ang), 0.15) * 3000, 1200);
    this.sun.intensity = 0.35 + 2.6 * day; this.sun.color.set(dusk > 0.3 ? 0xffa36c : 0xffffff);
    this.hemi.intensity = 0.9 + 1.4 * day;
    this.hemi.color.set(day > 0.3 ? 0xe8e0cc : 0x4a5a8a);
    this.uniforms.uNight.value = 1 - day;
    spriteLight.color.setRGB(1, 1, 1).lerp(new THREE.Color(0.42, 0.45, 0.62), 1 - day);
    this.waterMat.emissiveIntensity = 0.15 + 0.5 * (1 - day);
  }

  // ------------------------------------------------------------- camera
  flyTo(p, dist = 900, tilt = 0.8, look = null) {
    const target = toV(p, 0);
    const dir = new THREE.Vector3(0.0, Math.sin(tilt), Math.cos(tilt)).normalize();
    this.fly = { from: this.camera.position.clone(), fromT: this.controls.target.clone(),
      to: look ? toV(p, dist) : target.clone().add(dir.multiplyScalar(dist)), toT: look ? toV(look, dist * 0.6) : target, t: 0 };
  }
  streetView(p, lookAt) { this.follow = null; this.flyTo(p, 14, 0, lookAt); }

  // ------------------------------------------------- attack-mode targeting
  // A reticle that follows the mouse while a villain is armed, sized to the attack's real radius.
  setReticle(p, radiusM, color = 0xff2e63) {
    if (!p) { if (this.aim) this.aim.visible = false; return; }
    if (!this.aim) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), mat); ring.rotation.x = -Math.PI / 2;
      const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthTest: false }));
      fill.rotation.x = -Math.PI / 2;
      const cross = new THREE.Group();
      for (const a of [0, Math.PI / 2]) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.03), mat); bar.rotation.x = -Math.PI / 2; bar.rotation.z = a; cross.add(bar);
      }
      g.add(fill, ring, cross); g.renderOrder = 999; g.userData = { ring, fill, mat };
      this.scene.add(g); this.aim = g;
    }
    this.aim.visible = true;
    this.aim.userData.mat.color.set(color); this.aim.userData.fill.material.color.set(color);
    this.aim.position.copy(toV(p, 6)); this.aim.scale.setScalar(Math.max(radiusM, 40));
  }
  // A shockwave and a light pillar where a strike lands (or a grey X where the gate blocked it).
  strike(p, color = 0xff2e63, blocked = false) {
    const g = new THREE.Group(); g.position.copy(toV(p, 4));
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, side: THREE.DoubleSide, depthTest: false }));
    wave.rotation.x = -Math.PI / 2; g.add(wave);
    let pillar = null;
    if (blocked) {
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(260, 30, 40), new THREE.MeshBasicMaterial({ color: 0x9aa0b4, transparent: true, opacity: 0.95 }));
        bar.position.y = 160; bar.rotation.z = a; g.add(bar);
      }
    } else {
      pillar = new THREE.Mesh(new THREE.CylinderGeometry(40, 90, 1400, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      pillar.position.y = 700; g.add(pillar);
      const l = new THREE.PointLight(color, 8, 1500, 1.2); l.position.y = 200; g.add(l);
    }
    this.scene.add(g);
    (this.strikes ||= []).push({ g, wave, pillar, t: 0, life: blocked ? 2.2 : 3.2 });
  }
  followHero(id) { this.follow = id; }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1), t = (this.uniforms.uTime.value += dt);
    if (this.targetHour != null) {
      if (this.curHour == null || Math.abs(this.targetHour - this.curHour) > 3) this.curHour = this.targetHour;
      this.curHour += (this.targetHour - this.curHour) * Math.min(dt * 2, 1);
      this.applyHour(this.curHour);
    }
    if (this.fly) {
      this.fly.t = Math.min(this.fly.t + dt / 1.4, 1); const e = 1 - Math.pow(1 - this.fly.t, 3);
      this.camera.position.lerpVectors(this.fly.from, this.fly.to, e); this.controls.target.lerpVectors(this.fly.fromT, this.fly.toT, e);
      if (this.fly.t >= 1) this.fly = null;
    }
    for (const o of Object.values(this.heroObjs || {})) {
      o.grp.position.lerp(o.target, Math.min(dt * 1.5, 1));
      // ODM gear: while travelling the soldier swings above the roofs on a wire hooked ahead; at rest they stand.
      const gap = o.grp.position.distanceTo(o.target), moving = gap > 8 && !o.fig.userData.titan;
      o.fly = THREE.MathUtils.lerp(o.fly || 0, moving ? 1 : 0, Math.min(dt * 2, 1));
      const y = o.fly * (34 + Math.sin(t * 4 + o.grp.position.x) * 14);
      o.fig.position.y = y; o.sp.position.y = 110 + y * 0.6 + Math.sin(t * 2 + o.grp.position.x) * 3;
      if (gap > 1) o.fig.rotation.y = Math.atan2(o.target.x - o.grp.position.x, o.target.z - o.grp.position.z);
      o.wire.visible = o.fly > 0.2;
      if (o.wire.visible) { const d = o.target.clone().sub(o.grp.position).setLength(Math.min(gap, 70)); const pa = o.wire.geometry.attributes.position;
        pa.setXYZ(0, 0, y + 22, 0); pa.setXYZ(1, d.x, 75, d.z); pa.needsUpdate = true; }
      if (o.fig.userData.titan) { const ti = o.fig.userData.titan; ti.armR.rotation.x = 0.3 * Math.sin(t * 1.3); }
    }
    if (this.follow && this.heroObjs?.[this.follow]) {
      const hp = this.heroObjs[this.follow].grp.position;
      const desired = hp.clone().add(new THREE.Vector3(0, 170, 260));
      this.camera.position.lerp(desired, Math.min(dt * 2, 1)); this.controls.target.lerp(hp.clone().setY(40), Math.min(dt * 3, 1));
    }
    for (const o of Object.values(this.incObjs || {})) {
      o.dome.material.opacity = 0.1 + 0.06 * Math.sin(t * 3);
      for (const c of o.fx.children) {
        if (c.userData.orbit) { const ob = c.userData.orbit; ob.a += dt * ob.s; c.position.set(Math.cos(ob.a) * ob.r, ob.h, Math.sin(ob.a) * ob.r); c.rotation.y = -ob.a; }
        const ti = c.userData.titan;
        if (ti) {  // lumbering walk (or idle sway for the big shifters)
          const w = c.userData.orbit ? 3 : 1.2, k = Math.sin(t * w + ti.phase);
          ti.legL.rotation.x = 0.35 * k * (c.userData.orbit ? 1 : 0.2); ti.legR.rotation.x = -ti.legL.rotation.x;
          ti.armL.rotation.x = -0.5 * k; ti.armR.rotation.x = 0.5 * k; ti.armR.rotation.z = 0.15 + 0.1 * Math.sin(t * 0.7 + ti.phase);
          c.position.y = Math.abs(Math.sin(t * w + ti.phase)) * ti.u * 0.15;
        }
        if (c.userData.steam) { const st = c.userData.steam, k = (t * 0.15 + st.k) % 1; c.position.y = st.y0 + k * 120; c.material.opacity = 0.22 * (1 - k); c.scale.setScalar(0.6 + k * 1.6); }
        if (c.userData.fall) { const f = c.userData.fall, k = (t * 0.5 + f.k) % 1; c.position.set(f.x - 200 * (1 - k), 400 * (1 - k * k), f.z); c.rotation.x += dt * 3; }
        if (c.userData.dust) c.scale.setScalar(1 + 0.15 * Math.sin(t * 2 + c.position.x));
      }
    }
    if (this.flows) {
      const m = new THREE.Matrix4();
      for (const f of this.flows) for (let i = 0; i < f.n; i++) {
        const p = this.along(f.rc, t * f.speed + i / f.n); const p2 = this.along(f.rc, t * f.speed + i / f.n + 0.002);
        m.lookAt(p2, p, new THREE.Vector3(0, 1, 0)); m.setPosition(p.x, p.y + (f.truck ? 4 : 3 + Math.abs(Math.sin(t * 8 + i)) * 1.5), p.z); f.mesh.setMatrixAt(i, m);
      }
      for (const f of this.flows) f.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const c of this.dyn.hotspots?.children || []) c.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
    if (this.aim?.visible) this.aim.children[2].rotation.y += dt * 1.5;
    if (this.strikes?.length) {
      for (const s of this.strikes) {
        s.t += dt; const k = s.t / s.life;
        s.wave.scale.setScalar(60 + k * 900); s.wave.material.opacity = Math.max(0, 1 - k);
        if (s.pillar) { s.pillar.material.opacity = Math.max(0, 0.55 * (1 - k)); s.pillar.scale.x = s.pillar.scale.z = 1 + k; }
      }
      for (const s of this.strikes.filter((s) => s.t >= s.life)) this.scene.remove(s.g);
      this.strikes = this.strikes.filter((s) => s.t < s.life);
    }
    this.animateZero(t);
    if (this.onTick) this.onTick(dt, t);
    if (!this.playMode) this.controls.update();
    if (this.bigLabels && this._lblPlay !== !!this.playMode) { this._lblPlay = !!this.playMode; for (const l of this.bigLabels) l.visible = !this.playMode; }
    this.renderer.render(this.scene, this.camera);
  }

  /* ---------------------------------------------------------- ZERO HOUR */
  // The crisis area glows green; cars and ambulances drive their scheduled trips minute by minute.
  updateZero(zh) {
    const g = this.dyn.zero; if (!g) return;
    if (!zh) { if (this._zeroKey) { g.clear(); this._zeroKey = null; this.zeroVeh = {}; this.zh = null; } return; }
    this.zh = zh;
    const key = [zh.event_id, zh.revisions, zh.trips.length, zh.trips.map((t) => t.status[0]).join("")].join("|");
    if (key !== this._zeroKey) {
      this._zeroKey = key; g.clear(); this.zeroVeh = {};
      const r = zh.zone.r;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x39ff88, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
      dome.position.copy(toV(zh.zone.p, 0)); g.add(dome); this.zeroDome = dome;
      const glow = new THREE.Mesh(new THREE.CircleGeometry(r * 1.35, 64), new THREE.MeshBasicMaterial({ color: 0x39ff88, transparent: true, opacity: 0.28, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.copy(toV(zh.zone.p, 3)); g.add(glow); this.zeroGlow = glow;
      for (let k = 0; k < 3; k++) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r * (0.5 + k * 0.35), r * (0.5 + k * 0.35) + 10, 64), new THREE.MeshBasicMaterial({ color: 0x9dffc4, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.copy(toV(zh.zone.p, 4 + k)); ring.userData.zring = k; g.add(ring);
      }
      const lab = textSprite("⚡ ZERO HOUR", { size: 90, color: "#9dffc4", scale: 2.4 }); lab.position.copy(toV(zh.zone.p, r + 190)); g.add(lab);
      const lab2 = textSprite(zh.sanctuary.name.toUpperCase() + " COLLAPSED", { size: 44, color: "#fff", bg: "#0b3d24", scale: 1.1 }); lab2.position.copy(toV(zh.zone.p, r + 110)); g.add(lab2);
      const ccp = textSprite("✚ TRIAGE POINT", { size: 40, color: "#fff", bg: "#16a34a", scale: 0.9 }); ccp.position.copy(toV(zh.ccp, 70)); g.add(ccp);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 60, 6), new THREE.MeshBasicMaterial({ color: 0x16a34a })); pole.position.copy(toV(zh.ccp, 30)); g.add(pole);
      for (const f of zh.facilities) {
        if (!f.zero_hour_in) continue;
        const t = textSprite(`+${f.zero_hour_in} → ${f.name}`, { size: 46, color: "#000", bg: "#39ff88", font: "Arial Black", scale: 1.25 });
        t.position.copy(toV(f.p, 110)); g.add(t);
      }
      // routes of trips under way (thick tubes so they read from above)
      for (const t of zh.trips) {
        if (!["EN ROUTE", "RETURNING", "ORDER SENT"].includes(t.status)) continue;
        const pts = []; for (const q of t.track) { const v = toV([q[1], q[2]], 8); if (!pts.length || pts[pts.length - 1].distanceTo(v) > 1) pts.push(v); }
        if (pts.length < 2) continue;
        const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.01);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(pts.length * 6, 400), 3.5, 6, false),
          new THREE.MeshBasicMaterial({ color: t.type === "AMBULANCE" ? 0xff4d6d : 0x39ff88, transparent: true, opacity: t.status === "ORDER SENT" ? 0.35 : 0.85 }));
        g.add(tube);
      }
      // vehicles
      const carGeo = new THREE.BoxGeometry(10, 7, 17), ambGeo = new THREE.BoxGeometry(12, 11, 22);  // drawn 2.6x so they read from the sky
      for (const t of zh.trips) {
        if (!this.zeroVeh[t.vehicle]) {
          const amb = t.type === "AMBULANCE";
          const grp = new THREE.Group();
          const body = new THREE.Mesh(amb ? ambGeo : carGeo, new THREE.MeshLambertMaterial({ color: amb ? 0xf2ead8 : 0x9a6a3c, emissive: amb ? 0x331111 : 0x221100 }));
          body.position.y = amb ? 7 : 5; grp.add(body);
          const top = new THREE.Mesh(new THREE.BoxGeometry(amb ? 12.5 : 8, 2, amb ? 5 : 8), new THREE.MeshBasicMaterial({ color: amb ? 0xff2e3e : 0x111111 }));
          top.position.y = amb ? 13.5 : 9.5; grp.add(top);
          if (amb) { const l = new THREE.PointLight(0xff2e3e, 2, 120); l.position.y = 20; grp.add(l); grp.userData.siren = l; }
          const tag = textSprite((amb ? "🚑 " : "🐎 ") + t.vehicle, { size: 34, color: "#fff", bg: amb ? "#9b2c1f" : "#5a3e25", font: "Arial Black", scale: 0.12 }); tag.position.y = 14; grp.add(tag);
          grp.scale.setScalar(4.5); grp.visible = false; g.add(grp);
          this.zeroVeh[t.vehicle] = { grp, trips: [] };
        }
        this.zeroVeh[t.vehicle].trips.push(t.track);
      }
      this.zeroStranded = [];
      for (const s of zh.stranded) {
        const sp = textSprite(`🆘 ${s.people}`, { size: 40, color: "#fff", bg: "#e11d48", scale: 0.7 }); sp.position.copy(toV(s.p, 45)); g.add(sp);
        this.zeroStranded.push({ sp, s });
      }
    }
    for (const o of this.zeroStranded || []) {
      const s = zh.stranded.find((x) => x.id === o.s.id);
      o.sp.visible = !(s && (s.arrived || (s.arrive != null && zh.now >= s.arrive - 2)));
    }
    this.zeroBase = { now: zh.now, at: performance.now(), tickMs: (this.st?.tick_seconds || 1) * 1000, tickMin: zh.tick_minutes };
  }
  zeroMinute() {
    const b = this.zeroBase; if (!b) return 0;
    return b.now + Math.min((performance.now() - b.at) / b.tickMs, 1) * b.tickMin;
  }
  animateZero(t) {
    if (!this.zh || !this.zeroDome) return;
    this.zeroDome.material.opacity = 0.12 + 0.07 * Math.sin(t * 2.5);
    this.zeroGlow.material.opacity = 0.2 + 0.12 * Math.sin(t * 2.5 + 1);
    for (const c of this.dyn.zero.children) if (c.userData.zring != null) { const k = c.userData.zring; const sc = 1 + ((t * 0.35 + k / 3) % 1) * 0.6; c.scale.setScalar(sc); c.material.opacity = 0.8 * (1 - ((t * 0.35 + k / 3) % 1)); }
    const m = this.zeroMinute();
    for (const v of Object.values(this.zeroVeh)) {
      let pos = null, dir = null;
      for (const tr of v.trips) {
        if (m < tr[0][0] || m > tr[tr.length - 1][0]) continue;
        let i = 1; while (i < tr.length - 1 && tr[i][0] < m) i++;
        const a = tr[i - 1], b = tr[i]; const f = b[0] > a[0] ? (m - a[0]) / (b[0] - a[0]) : 1;
        pos = [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; dir = [b[1] - a[1], b[2] - a[2]];
        break;
      }
      if (!pos) { v.grp.visible = false; continue; }
      v.grp.visible = true; v.grp.position.copy(toV(pos, 0));
      if (dir && (dir[0] || dir[1])) v.grp.rotation.y = Math.atan2(dir[0], dir[1]);
      if (v.grp.userData.siren) v.grp.userData.siren.intensity = Math.sin(t * 14) > 0 ? 3 : 0.3;
    }
  }

  pick(ev) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObjects(this.pickables, false).find((h) => h.object.userData.kind);
    const g = ray.intersectObject(this.ground)[0];
    return { obj: hit?.object.userData || null, ground: g ? fromV(g.point) : null };
  }
  cameraState() { return { target: fromV(this.controls.target), pos: fromV(this.camera.position), heading: Math.atan2(this.controls.target.x - this.camera.position.x, -(this.controls.target.z - this.camera.position.z)) }; }
}
