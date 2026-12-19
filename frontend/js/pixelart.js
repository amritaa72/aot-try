// Pixel-art sprites for soldiers and titans: original designs drawn pixel by pixel into small canvases,
// shown in the 3D city as camera-facing sprites with hard (nearest) pixels, an ink outline and cel shading.
import * as THREE from "three";

// ------------------------------------------------------------------ pixel grid
const hexs = (n) => "#" + n.toString(16).padStart(6, "0");
export function shade(c, k) {  // k > 0 lightens, k < 0 darkens
  let r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
const INK = 0x1b1410;

class Grid {
  constructor(w, h) { this.w = w; this.h = h; this.maxY = 1e9; this.d = new Array(w * h).fill(null); }
  p(x, y, c) { x = Math.round(x); y = Math.round(y); if (c == null || y > this.maxY || x < 0 || y < 0 || x >= this.w || y >= this.h) return; this.d[y * this.w + x] = c; }
  g(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.d[y * this.w + x]; }
  r(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c); }
  // filled ellipse, cel shaded: light upper left, shadow lower right
  e(cx, cy, rx, ry, c, sh = true) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy > 1.02) continue;
      const s = dx * 0.7 + dy * 0.7; this.p(x, y, !sh ? c : s > 0.55 ? shade(c, -0.22) : s < -0.75 ? shade(c, 0.18) : c);
    }
  }
  // shaded box: right column and bottom row darker, left column lighter
  b(x, y, w, h, c) { this.r(x, y, w, h, c); this.r(x + w - Math.max(1, w >> 2), y, Math.max(1, w >> 2), h, shade(c, -0.2)); this.r(x, y, 1, h, shade(c, 0.15)); }
  line(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) this.p(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c); }
  bitmap(x, y, rows, pal) { rows.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch] != null) this.p(x + i, y + j, pal[ch]); })); }
  outline(c = INK) {
    const o = this.d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[y * this.w + x] == null &&
      (this.g(x - 1, y) != null || this.g(x + 1, y) != null || this.g(x, y - 1) != null || this.g(x, y + 1) != null)) o[y * this.w + x] = c;
    this.d = o; return this;
  }
  mirror() { const m = new Grid(this.w, this.h); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) m.d[y * this.w + x] = this.d[y * this.w + this.w - 1 - x]; return m; }
  canvas(scale = 1) {
    const cv = document.createElement("canvas"); cv.width = this.w * scale; cv.height = this.h * scale; const g = cv.getContext("2d");
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = this.d[y * this.w + x]; if (c == null) continue; g.fillStyle = hexs(c); g.fillRect(x * scale, y * scale, scale, scale); }
    return cv;
  }
}

// ------------------------------------------------------------------ troop crests (original designs)
const SHIELD = ["ccccccccccccc", "cfffffffffffc", "cfffffffffffc", "cfffffffffffc", "cfffffffffffc", "cfffffffffffc", "cfffffffffffc",
  "cfffffffffffc", ".cfffffffffc.", ".cfffffffffc.", "..cfffffffc..", "...cfffffc...", "....ccccc...."];
export const CRESTS = {
  survey: { name: "Open Gate", field: 0xf1ead8, b: 0x2f5d8a, d: 0xe2b43a,
    art: ["....d....", "...ddd...", "....d....", "..bbbbb..", ".bb...bb.", ".b.....b.", ".b.....b.", ".b.....b.", ".b.....b."] },
  cadets: { name: "Crossed Blades", field: 0xa83a2c, b: 0xdfe5ea, d: 0x6b4a2a,
    art: ["b.......b", ".b.....b.", "..b...b..", "...b.b...", "....b....", "...b.b...", "..b...b..", ".d.....d.", "d.......d"] },
  garrison: { name: "Bastion", field: 0xf1ead8, b: 0xa8322a, d: 0x6b2a20,
    art: [".b.b.b.b.", ".bbbbbbb.", "..bbbbb..", "..bd.db..", "..bbbbb..", "..bbbbb..", "..bd.db..", ".bbbbbbb.", ".bbbbbbb."] },
  police: { name: "Gold Crown", field: 0x2c5e4a, b: 0x8a2a2a, d: 0xe2b43a,
    art: [".........", "d...d...d", "dd.ddd.dd", "ddddddddd", "ddddddddd", ".dbdbdbd.", ".ddddddd.", ".........", "........."] },
};
function drawCrest(G, x, y, key) {
  const c = CRESTS[key] || CRESTS.survey;
  G.bitmap(x, y, SHIELD, { c: INK, f: c.field }); G.bitmap(x + 2, y + 1, c.art, { b: c.b, d: c.d });
}
export function crestCanvas(key, scale = 4) { const G = new Grid(13, 13); drawCrest(G, 0, 0, key); return G.canvas(scale); }

// ------------------------------------------------------------------ soldiers (32 x 48, chibi)
// look: { skin, hair, style, eye, cloak, crest, extras: [], build: "slim"|"broad", jacket }
const LONG = new Set(["long", "braid", "wavy", "ponytail", "sidebob"]);
function hairCap(G, L, back) {
  const h = L.hair;
  if (L.style === "bald") return;
  if (back) { G.e(16, 10, 10, 7.5, h); G.e(16, 13, 9.6, 9, h); return; }
  G.maxY = L.style === "afro" ? 9 : 9;  // front: keep the hair above the brows so the face shows
  if (L.style === "afro") G.e(16, 10, 12.5, 10, h);
  else if (L.style === "buzz") { G.maxY = 8; G.e(16, 9, 9.2, 5.5, shade(h, 0.1)); }
  else G.e(16, 10, 10, 7.5, h);
  G.maxY = 1e9;
}
function drawHairFront(G, L) {
  const h = L.hair, hd = shade(h, -0.25), hl = shade(h, 0.3), s = L.style;
  hairCap(G, L, false);
  if (s === "bald") { G.p(12, 6, 0xffffff); G.p(13, 6, shade(L.skin, 0.4)); return; }
  if (s === "buzz") return;
  if (s === "afro") { for (let i = 0; i < 9; i++) G.p(8 + i * 2, 4 + (i % 2), hl); G.r(9, 9, 14, 1, hd); return; }
  // fringe shapes
  const fr = {
    spiky: () => { for (let x = 7; x <= 25; x += 3) { G.p(x, 10, h); G.p(x + 1, 11, h); G.p(x + 1, 12, hd); } for (let x = 8; x <= 24; x += 4) { G.p(x, 1, h); G.p(x, 2, h); G.p(x + 1, 2, h); } },
    short: () => { G.r(8, 8, 17, 2, h); G.r(7, 9, 2, 6, h); G.r(24, 9, 2, 6, h); for (let x = 9; x < 24; x += 3) G.p(x, 10, hd); },
    long: () => { G.r(8, 8, 17, 2, h); G.r(5, 9, 4, 20, h); G.r(24, 9, 4, 20, h); G.r(5, 9, 1, 20, hl); G.r(27, 9, 1, 20, hd); G.p(5, 29, null); G.p(27, 29, null); },
    braid: () => { G.r(8, 8, 17, 2, h); G.r(7, 9, 2, 6, h); for (let y = 12; y < 33; y += 2) { G.p(25, y, h); G.p(26, y, hd); G.p(25, y + 1, hd); G.p(26, y + 1, h); } G.r(25, 33, 2, 1, L.tie || 0xc23b30); },
    ponytail: () => { G.r(8, 8, 17, 2, h); G.p(10, 10, h); G.p(21, 10, h); G.r(25, 7, 3, 14, h); G.r(27, 8, 1, 12, hd); G.r(24, 6, 2, 2, L.tie || 0xc23b30); },
    buns: () => { G.e(8, 4, 3.4, 3.4, h); G.e(24, 4, 3.4, 3.4, h); G.r(8, 8, 17, 2, h); G.r(7, 9, 2, 5, h); G.r(24, 9, 2, 5, h); },
    curly: () => { for (let i = 0; i < 7; i++) G.e(8 + i * 2.7, 5 + (i % 2), 2.4, 2.4, h); for (let i = 0; i < 6; i++) G.e(9 + i * 2.8, 10, 1.8, 1.6, i % 2 ? h : hd); },
    bob: () => { G.r(8, 8, 17, 2, h); G.r(6, 8, 3, 12, h); G.r(24, 8, 3, 12, h); G.r(6, 19, 3, 1, hd); G.r(24, 19, 3, 1, hd); },
    pixie: () => { G.r(9, 8, 12, 2, h); G.line(9, 11, 16, 8, h); G.line(10, 11, 17, 8, h); G.r(7, 9, 2, 5, h); G.r(24, 9, 2, 5, h); },
    slick: () => { G.r(8, 7, 17, 1, h); G.p(16, 8, h); for (let x = 10; x < 23; x += 3) G.p(x, 4, hl); G.r(7, 8, 2, 5, h); G.r(24, 8, 2, 5, h); },
    wavy: () => { G.r(8, 8, 17, 2, h); for (let y = 9; y < 24; y++) { const w = (y % 4 < 2) ? 0 : 1; G.r(5 + w, y, 3, 1, h); G.r(24 - w, y, 3, 1, h); } },
    sidebob: () => { G.r(8, 8, 17, 2, h); G.r(8, 10, 6, 4, h); G.r(6, 8, 3, 13, h); G.r(24, 8, 2, 8, h); G.line(8, 14, 13, 10, hd); },
    bandana: () => { const c = L.tie || 0xb8392e; G.r(7, 6, 19, 3, c); G.r(7, 6, 19, 1, shade(c, 0.2)); G.r(25, 7, 3, 2, c); G.p(28, 9, c); G.p(27, 10, c); for (let x = 8; x < 25; x += 2) G.p(x, 9, h); },
    hat: () => { const c = L.hat || 0x2c5e4a; G.e(16, 6, 9.5, 4.5, c); G.r(6, 8, 21, 2, shade(c, -0.3)); G.r(14, 5, 5, 2, 0xe2b43a); G.r(7, 10, 2, 5, h); G.r(24, 10, 2, 5, h); },
  };
  (fr[s] || fr.short)();
}
// expressions: calm | fight (battle cry) | hurt (wince) | joy (cheer)
function drawFace(G, L, ex = "calm") {
  const eye = L.eye || 0x4a3a2a, sk = L.skin, MO = 0x5a1a14;
  const brow = L.style === "bald" || L.style === "buzz" ? shade(sk, -0.45) : shade(L.hair, -0.2);
  if (ex === "hurt") { G.line(11, 13, 13, 14, INK); G.line(13, 14, 11, 15, INK); G.line(21, 13, 19, 14, INK); G.line(19, 14, 21, 15, INK);
    G.line(10, 11, 13, 10, brow); G.line(19, 10, 22, 11, brow); }
  else if (ex === "joy") { for (const x of [11, 19]) { G.p(x, 15, INK); G.p(x + 1, 14, INK); G.p(x + 2, 15, INK); } G.r(11, 11, 3, 1, brow); G.r(19, 11, 3, 1, brow); }
  else {
    for (const x of [11, 19]) {  // big eyes: 3 wide; narrowed for the battle cry
      if (ex === "fight") { G.r(x, 14, 3, 1, INK); G.r(x, 15, 3, 1, eye); G.p(x + (x < 16 ? 2 : 0), 15, 0xffffff); G.r(x, 16, 3, 1, shade(eye, -0.35)); }
      else { G.r(x, 13, 3, 1, INK); G.r(x, 14, 3, 2, eye); G.p(x, 14, 0xffffff); G.r(x, 16, 3, 1, shade(eye, -0.35)); G.p(x + 2, 15, shade(eye, 0.35)); }
    }
    if (ex === "fight" || L.stern) { G.line(10, ex === "fight" ? 11 : 11, 13, 13, brow); G.line(19, 13, 22, 11, brow); if (ex === "fight") { G.p(10, 12, brow); G.p(22, 12, brow); } }
    else { G.r(11, 11, 3, 1, brow); G.r(19, 11, 3, 1, brow); }
  }
  G.p(16, 17, shade(sk, -0.18));  // nose
  const mouth = () => {
  if (ex === "fight") { G.r(14, 18, 5, 3, MO); G.r(14, 18, 5, 1, 0xf4efe2); G.r(15, 20, 3, 1, 0xb8392e); }
  else if (ex === "hurt") { G.p(14, 19, MO); G.p(15, 18, MO); G.p(16, 19, MO); G.p(17, 18, MO); G.p(18, 19, MO); G.p(24, 9, 0x9cd3ff); G.p(24, 10, 0x9cd3ff); G.p(25, 10, 0x6ab0e8); }
  else if (ex === "joy") { G.r(14, 18, 5, 2, MO); G.r(15, 19, 3, 1, 0xd8646a); G.p(13, 18, MO); G.p(19, 18, MO); G.p(10, 17, 0xe8908a); G.p(22, 17, 0xe8908a); }
  else { G.r(15, 19, 3, 1, L.smile ? 0x7a2a22 : shade(sk, -0.4)); if (L.smile) { G.p(14, 18, 0x7a2a22); G.p(18, 18, 0x7a2a22); } }
  };
  mouth();
  G.p(10, 18, shade(sk, -0.08)); G.p(22, 18, shade(sk, -0.08));  // cheeks
  for (const x of L.extras || []) {
    if (x === "glasses") { for (const ex of [10, 18]) { G.r(ex, 12, 5, 1, 0x3a3a3a); G.r(ex, 17, 5, 1, 0x3a3a3a); G.r(ex, 12, 1, 6, 0x3a3a3a); G.r(ex + 4, 12, 1, 6, 0x3a3a3a); } G.r(15, 14, 3, 1, 0x3a3a3a); }
    if (x === "scar") { G.line(20, 10, 23, 18, shade(sk, -0.35)); }
    if (x === "freckles") { for (const [a, b] of [[10, 17], [12, 18], [20, 18], [22, 17], [11, 19], [21, 19]]) G.p(a, b, shade(sk, -0.3)); }
    if (x === "beard") { const c = L.beard || L.hair; for (let y = 17; y <= 23; y++) { const w = y < 19 ? 2 : 9 - (y - 19); G.r(8 + (y < 19 ? 0 : y - 19), y, y < 19 ? 2 : 17 - 2 * (y - 19), 1, c); if (y < 19) G.r(23, y, 2, 1, c); } mouth(); }
    if (x === "moustache") { const c = L.beard || L.hair; G.r(13, 17, 7, 1, c); G.p(12, 18, c); G.p(20, 18, c); G.p(16, 17, c); }
    if (x === "stubble") { for (let i = 0; i < 9; i++) G.p(11 + i * 1.3, 20 + (i % 2), shade(sk, -0.25)); }
    if (x === "eyepatch") { G.r(18, 13, 5, 4, INK); G.line(9, 9, 24, 12, INK); }
  }
}
function soldierFront(L, f, ex = "calm") {
  const G = new Grid(32, 48), cl = L.cloak, jk = L.jacket || 0x9a6b3f, tr = 0xe9e3d3, bt = 0x5a3a22, steel = 0xd9dde3, sk = L.skin;
  const broad = L.build === "broad" ? 1 : 0, air = f === 3, sw = f === 1 ? 1 : f === 2 ? -1 : 0;
  if (L.style === "afro") { G.e(16, 11, 12.5, 10.5, L.hair); }
  if (LONG.has(L.style)) G.r(6, 12, 20, 12, L.hair);  // long hair behind the shoulders
  // cloak behind the body
  G.r(6 - broad, 22, 3, 16, shade(cl, -0.15)); G.r(23 + broad, 22, 3, 16, shade(cl, -0.3));
  // legs and boots
  if (air) { G.b(10, 36, 5, 5, tr); G.b(18, 35, 5, 5, tr); G.b(9, 40, 5, 5, bt); G.b(19, 39, 5, 5, bt); }
  else for (const [x, up] of [[11, sw > 0 ? 2 : 0], [17, sw < 0 ? 2 : 0]]) { G.b(x, 36 - up, 5, 7, tr); G.b(x, 42 - up, 5, 5, bt); G.r(x - (x < 16 ? 1 : 0), 46 - up, 6, 1, shade(bt, -0.3)); }
  // ODM gas canisters and blade boxes at the hips
  for (const x of [4 - broad, 24 + broad]) { G.b(x, 30, 4, 7, 0x7d7a72); G.r(x, 30, 4, 1, 0xa9a59b); G.p(x + 1, 32, 0xcfc9bb); }
  // torso: jacket, white shirt, leather harness, belt
  G.b(9 - broad, 22, 14 + 2 * broad, 11, jk); G.r(14, 22, 4, 7, 0xf3eee2); G.p(14, 22, jk); G.p(17, 22, jk);
  G.r(11 - broad, 33, 10 + 2 * broad, 3, tr);
  const strap = 0x3a2a1c; G.line(10, 23, 14, 31, strap); G.line(21, 23, 17, 31, strap); G.r(9 - broad, 32, 14 + 2 * broad, 1, strap); G.r(15, 32, 2, 1, 0xc9b27a);
  G.line(11, 34, 13, 36, strap); G.line(20, 34, 18, 36, strap);
  if (L.tie) G.r(15, 23, 2, 3, L.tie);  // scarf or cravat
  G.r(13, 21, 6, 1, shade(cl, 0.1)); G.p(16, 22, 0xe2b43a);  // cloak clasp
  // arms, hands and blades
  if (air) {
    G.line(8 - broad, 24, 3, 18, jk); G.line(7 - broad, 24, 2, 18, jk); G.line(23 + broad, 24, 28, 18, jk); G.line(24 + broad, 24, 29, 18, jk);
    G.r(1, 16, 3, 3, sk); G.r(28, 16, 3, 3, sk); G.line(2, 15, 0, 5, steel); G.line(29, 15, 31, 5, steel);
  } else {
    G.b(7 - broad, 23 + sw, 3, 9, jk); G.b(22 + broad, 23 - sw, 3, 9, jk);
    G.r(7 - broad, 32 + sw, 3, 2, sk); G.r(22 + broad, 32 - sw, 3, 2, sk);
    G.r(8 - broad, 34 + sw, 1, 8, steel); G.r(23 + broad, 34 - sw, 1, 8, steel); G.p(8 - broad, 34 + sw, 0x555555); G.p(23 + broad, 34 - sw, 0x555555);
  }
  // neck and head
  G.r(14, 20, 4, 2, shade(sk, -0.15));
  G.e(6.5, 14, 1.6, 2, sk); G.e(25.5, 14, 1.6, 2, sk);
  G.e(16, 13, 9.4, 9, sk);
  drawFace(G, L, ex); drawHairFront(G, L);
  return G.outline();
}
function soldierBack(L, f) {
  const G = new Grid(32, 48), cl = L.cloak, tr = 0xe9e3d3, bt = 0x5a3a22, sw = f === 1 ? 1 : f === 2 ? -1 : 0, air = f === 3, h = L.hair;
  if (air) { G.b(10, 38, 5, 4, tr); G.b(18, 37, 5, 4, tr); G.b(9, 41, 5, 5, bt); G.b(19, 40, 5, 5, bt); }
  else for (const [x, up] of [[11, sw > 0 ? 2 : 0], [17, sw < 0 ? 2 : 0]]) { G.b(x, 38 - up, 5, 5, tr); G.b(x, 42 - up, 5, 5, bt); }
  for (const x of [3, 25]) { G.b(x, 29, 4, 8, 0x7d7a72); G.r(x, 29, 4, 1, 0xa9a59b); }
  if (air) { G.line(8, 24, 3, 18, L.jacket || 0x9a6b3f); G.line(24, 24, 29, 18, L.jacket || 0x9a6b3f); G.line(2, 15, 0, 5, 0xd9dde3); G.line(29, 15, 31, 5, 0xd9dde3); }
  // the cloak, flaring a little in flight, with the hood folded at the top and the crest in the middle
  const fl = air ? 2 : 0;
  for (let y = 21; y <= 39 + fl; y++) { const t = (y - 21) / 18, x0 = Math.round(8 - t * 2 - fl * t), x1 = Math.round(24 + t * 2 + fl * t);
    G.r(x0, y, x1 - x0, 1, cl); G.p(x0, y, shade(cl, 0.15)); G.r(x1 - 3, y, 3, 1, shade(cl, -0.22)); }
  G.r(10, 21, 12, 3, shade(cl, -0.3)); G.r(11, 22, 10, 1, shade(cl, -0.1));
  for (let y = 26; y < 39; y += 3) G.p(10 + (y % 2), y, shade(cl, -0.2));
  drawCrest(G, 10, 25, L.crest);
  G.r(14, 19, 4, 2, shade(L.skin, -0.15));
  G.e(6.5, 14, 1.6, 2, L.skin); G.e(25.5, 14, 1.6, 2, L.skin);
  if (L.style === "bald") { G.e(16, 13, 9.4, 9, L.skin); G.p(12, 7, shade(L.skin, 0.4)); }
  else if (L.style === "buzz") { G.e(16, 13, 9.4, 9, L.skin); G.e(16, 11, 9.2, 7, shade(h, 0.1)); }
  else if (L.style === "hat") { G.e(16, 13, 9.4, 9, h); G.e(16, 6, 9.5, 4.5, L.hat || 0x2c5e4a); G.r(6, 8, 21, 2, shade(L.hat || 0x2c5e4a, -0.3)); }
  else { hairCap(G, L, true); for (let x = 9; x < 24; x += 3) G.line(x, 6, x + 1, 19, shade(h, -0.18)); G.p(12, 6, shade(h, 0.3)); G.p(13, 7, shade(h, 0.3)); }
  if (L.style === "bandana") { const c = L.tie || 0xb8392e; G.r(7, 6, 19, 3, c); G.r(14, 9, 4, 2, c); G.line(15, 10, 13, 15, c); G.line(17, 10, 19, 15, c); }
  if (LONG.has(L.style)) { if (L.style === "ponytail") { G.r(14, 8, 4, 2, L.tie || 0xc23b30); G.b(14, 10, 4, 16, h); } else if (L.style === "braid") { for (let y = 18; y < 34; y += 2) { G.r(15, y, 2, 1, h); G.r(15, y + 1, 2, 1, shade(h, -0.25)); } G.r(15, 34, 2, 1, L.tie || 0xc23b30); } else G.b(7, 16, 18, L.style === "sidebob" ? 4 : 12, h); }
  if (L.style === "buns") { G.e(8, 4, 3.4, 3.4, h); G.e(24, 4, 3.4, 3.4, h); }
  if (L.style === "afro") G.e(16, 10, 12.5, 10, h);
  return G.outline();
}
function soldierSide(L, f, ex = "calm") {  // facing right
  const G = new Grid(32, 48), cl = L.cloak, jk = L.jacket || 0x9a6b3f, tr = 0xe9e3d3, bt = 0x5a3a22, sk = L.skin, h = L.hair, air = f === 3;
  const st = f === 1 ? 3 : f === 2 ? -3 : 0;
  // cloak streaming behind
  for (let y = 21; y <= 38; y++) { const t = (y - 21) / 17; G.r(Math.round(9 - t * (air ? 7 : 3)), y, 5, 1, y % 3 ? cl : shade(cl, -0.2)); }
  // legs
  if (air) { G.line(14, 34, 10, 41, tr); G.line(15, 34, 11, 41, tr); G.line(17, 34, 15, 41, tr); G.line(18, 34, 16, 41, tr); G.r(8, 41, 5, 3, bt); G.r(14, 41, 5, 3, bt); }
  else { for (const [o, c] of [[-st, shade(tr, -0.12)], [st, tr]]) { G.line(15, 34, 15 + o, 42, c); G.line(16, 34, 16 + o, 42, c); G.line(17, 34, 17 + o, 42, c); G.r(14 + o, 42, 6, 4, c === tr ? bt : shade(bt, -0.2)); } }
  G.b(10, 29, 5, 7, 0x7d7a72); G.r(10, 29, 5, 1, 0xa9a59b);
  G.b(12, 22, 8, 11, jk); G.r(18, 22, 2, 6, 0xf3eee2); G.r(12, 32, 8, 1, 0x3a2a1c); G.r(13, 33, 7, 2, tr);
  if (air) { G.line(15, 24, 25, 20, jk); G.line(15, 25, 25, 21, jk); G.r(25, 19, 3, 3, sk); G.line(27, 19, 31, 12, 0xd9dde3); }
  else { G.line(15, 24, 15 + st, 31, jk); G.line(16, 24, 16 + st, 31, jk); G.r(15 + st, 32, 2, 2, sk); G.line(16 + st, 34, 16 + st + 2, 40, 0xd9dde3); }
  G.r(15, 19, 4, 3, shade(sk, -0.15));
  if (LONG.has(L.style) && L.style !== "sidebob") { L.style === "ponytail" ? G.b(7, 8, 4, 14, h) : G.b(8, 10, 6, L.style === "braid" ? 20 : 16, h); }
  if (L.style === "afro") G.e(15, 10, 11.5, 10, h);
  G.e(17, 13, 8.6, 9, sk);
  G.p(25, 15, sk); G.p(26, 16, sk); G.p(25, 16, shade(sk, -0.15));  // nose
  if (ex === "hurt") { G.line(21, 13, 23, 14, INK); G.line(23, 14, 21, 15, INK); }
  else if (ex === "joy") { G.p(21, 15, INK); G.p(22, 14, INK); G.p(23, 15, INK); }
  else if (ex === "fight") { G.r(21, 14, 2, 1, INK); G.r(21, 15, 2, 1, L.eye || 0x4a3a2a); G.line(20, 12, 23, 13, shade(h, -0.2)); }
  else { G.r(21, 13, 2, 1, INK); G.r(21, 14, 2, 2, L.eye || 0x4a3a2a); G.p(21, 14, 0xffffff); }
  if (ex !== "fight") G.r(20, 11, 3, 1, shade(h, -0.2));
  if (ex === "fight") { G.r(21, 18, 3, 3, 0x5a1a14); G.r(21, 18, 3, 1, 0xf4efe2); } else if (ex === "joy") { G.r(21, 18, 3, 2, 0x5a1a14); } else if (ex === "hurt") { G.p(21, 19, 0x5a1a14); G.p(22, 18, 0x5a1a14); G.p(23, 19, 0x5a1a14); }
  else G.r(22, 19, 2, 1, L.smile ? 0x7a2a22 : shade(sk, -0.4));
  if ((L.extras || []).includes("glasses")) { G.r(20, 12, 4, 1, 0x3a3a3a); G.r(20, 17, 4, 1, 0x3a3a3a); G.r(23, 12, 1, 6, 0x3a3a3a); G.r(14, 13, 6, 1, 0x3a3a3a); }
  if ((L.extras || []).includes("beard")) { G.r(16, 18, 9, 4, L.beard || h); G.r(22, 19, 2, 1, 0x7a2a22); }
  if ((L.extras || []).includes("moustache")) G.r(21, 18, 4, 1, L.beard || h);
  if (L.style === "bald") G.p(14, 6, shade(sk, 0.4));
  else if (L.style === "buzz") G.e(15, 9, 8, 5, shade(h, 0.1));
  else if (L.style === "hat") { const c = L.hat || 0x2c5e4a; G.e(16, 6, 9, 4.5, c); G.r(14, 8, 15, 2, shade(c, -0.3)); G.e(13, 12, 5, 4, h); }
  else if (L.style !== "afro") {
    G.e(15, 10, 9, 7.5, h); G.e(12, 14, 5, 6, h);  // crown and back of the head
    if (L.style === "spiky") for (let x = 9; x < 24; x += 4) { G.p(x, 2, h); G.p(x + 1, 2, h); G.p(x - 2, 1, h); }
    if (L.style === "curly") for (let i = 0; i < 5; i++) G.e(9 + i * 3, 5, 2.3, 2.3, h);
    if (L.style === "slick") G.r(10, 5, 12, 1, shade(h, 0.3)); else G.r(20, 8, 5, 3, h);
    if (L.style === "buns") G.e(10, 4, 3.4, 3.4, h);
    if (L.style === "bandana") { const c = L.tie || 0xb8392e; G.r(8, 6, 17, 3, c); G.r(5, 8, 4, 2, c); }
    if (L.style === "bob" || L.style === "sidebob" || L.style === "wavy") G.b(10, 12, 7, 9, h);
  }
  G.p(15, 14, shade(sk, -0.2)); G.p(15, 15, shade(sk, -0.2));  // ear
  if (L.style !== "bald" && L.style !== "buzz") G.p(14, 13, h);
  return G.outline();
}

// ------------------------------------------------------------------ titans (48 x 96)
// T: { skin, hair, hairStyle, type: pure|skinless|plated|furred|lithe, fat, armLen, headR, mouth: grin|teeth|gape|flat, eyes: dot|wide|glow|droop }
function titanBody(G, T, f, back) {
  const sk = T.skin, sw = f === 1 ? 1 : f === 2 ? -1 : 0, grab = f === 3, fat = T.fat || 0, slim = T.type === "lithe" ? 2 : 0;
  const mus = T.type === "skinless", band = 0xe8c0a8;
  // legs
  for (const [x, up] of [[14 + slim, sw > 0 ? 3 : 0], [27 - slim, sw < 0 ? 3 : 0]]) {
    G.b(x, 60 - up, 8 - slim, 30, sk); G.e(x + 3.5 - slim / 2, 91 - up, 5, 3, shade(sk, -0.08));
    G.p(x + 2, 74 - up, shade(sk, -0.25)); G.p(x + 3, 75 - up, shade(sk, -0.25));  // knee
    if (mus) for (let y = 62; y < 88; y += 5) G.r(x + 1, y - up, 5, 1, band);
  }
  // torso
  G.b(12 + slim, 33, 24 - 2 * slim, 29, sk);
  G.e(24, 34, 13 - slim, 4, sk);  // shoulders
  if (fat) { G.e(24, 50, 12 + fat, 11 + fat / 2, sk); }
  G.e(24, 60, 10 - slim / 2, 5, shade(sk, -0.06));  // hips
  if (!back) {
    G.line(16 + slim, 42, 23, 44, shade(sk, -0.22)); G.line(32 - slim, 42, 25, 44, shade(sk, -0.22));  // chest
    if (!fat) { for (const y of [48, 52, 56]) { G.p(21, y, shade(sk, -0.15)); G.p(27, y, shade(sk, -0.15)); } G.r(24, 46, 1, 12, shade(sk, -0.15)); }
    G.p(24, fat ? 54 : 57, shade(sk, -0.35));  // navel
  } else {
    G.r(24, 36, 1, 22, shade(sk, -0.2)); G.e(18, 41, 3, 4, shade(sk, 0.08), false); G.e(30, 41, 3, 4, shade(sk, 0.08), false);
  }
  if (mus) { for (let i = 0; i < 6; i++) G.r(15, 38 + i * 4, 18, 1, band); G.r(23, 34, 2, 26, band); }
  // arms
  const al = T.armLen || 26;
  for (const [x, s] of [[7 + slim, -sw], [37 - slim, sw]]) {
    if (grab && x > 24) { G.line(38, 34, 45, 14, sk); G.line(39, 34, 46, 14, sk); G.line(40, 34, 47, 14, sk); G.e(45, 11, 3.5, 4, sk); continue; }
    const y1 = 33 + al, dx = s * 3;
    for (let k = 0; k < 4; k++) G.line(x + k, 33, x + k + dx, y1, k === 3 ? shade(sk, -0.2) : k === 0 ? shade(sk, 0.12) : sk);
    G.e(x + 1.5 + dx, y1 + 2, 3, 3.5, sk); G.p(x + dx, y1 + 4, shade(sk, -0.3));
    if (mus) for (let y = 37; y < y1; y += 5) G.r(x + Math.round((y - 33) / al * dx), y, 4, 1, band);
  }
  if (T.type === "plated") {
    const pl = 0xf1e8d2, pd = 0xb8ad94;
    G.b(15, 36, 18, 14, pl); G.r(24, 36, 1, 14, pd); G.r(15, 43, 18, 1, pd);
    G.e(12, 34, 5, 3.5, pl); G.e(36, 34, 5, 3.5, pl);
    for (const x of [14, 27]) { G.b(x, 76, 7, 13, pl); G.r(x, 82, 7, 1, pd); }
    for (const x of [7, 37]) G.b(x, 46, 4, 9, pl);
  }
  if (T.type === "furred") {
    const fu = T.hair;
    for (let y = 30; y < 58; y++) { const w = 13 - Math.abs(y - 40) * 0.3; for (let x = Math.round(24 - w); x <= Math.round(24 + w); x++) if ((x * 7 + y * 3) % 5) G.p(x, y, (x + y) % 3 ? fu : shade(fu, -0.2)); }
    for (let x = 10; x < 39; x += 2) G.p(x, 58 + (x % 3), fu);
  }
  if (T.type === "lithe") { G.line(17, 36, 20, 58, shade(sk, -0.12)); G.line(31, 36, 28, 58, shade(sk, -0.12)); }
}
function titanHead(G, T, back) {
  const sk = T.skin, R = T.headR || 10, cy = 17, h = T.hair;
  G.r(20, 26, 8, 8, shade(sk, -0.12));  // neck
  if (back) {
    G.e(24, cy, R, R + 1, sk);
    if (T.type === "plated") { G.e(24, cy - 2, R + 0.5, R - 1, 0xf1e8d2); }
    else if (T.type === "skinless") { for (let x = 24 - R + 2; x < 24 + R - 1; x += 3) G.line(x, cy - R + 2, x, cy + R - 2, 0xe8c0a8); }
    else if (T.hairStyle !== "bald" || T.type === "furred") { G.e(24, cy - 1, R + 0.5, R, h); for (let x = 24 - R + 2; x < 24 + R; x += 3) G.p(x, cy + R, h); }
    // the nape: the weak spot the blades must reach
    G.r(22, 28, 4, 3, 0x7a1e18); G.r(23, 29, 2, 1, 0xd8443a);
    return;
  }
  G.e(24 - R - 0.5, cy + 1, 2, 3, sk); G.e(24 + R + 0.5, cy + 1, 2, 3, sk);  // ears
  G.e(24, cy, R, R + 1, sk);
  const ey = cy - 1, ex = Math.round(R * 0.42);
  const eyes = { dot: (x) => { G.r(x - 1, ey, 2, 2, INK); },
    wide: (x) => { G.e(x, ey, 2.6, 2.4, 0xffffff, false); G.r(x - 1, ey - 1, 2, 2, INK); G.r(x - 2, ey - 3, 5, 1, shade(sk, -0.3)); },
    glow: (x) => { G.r(x - 2, ey - 1, 4, 3, INK); G.r(x - 1, ey, 2, 1, 0xffe066); },
    droop: (x) => { G.r(x - 2, ey, 4, 1, INK); G.r(x - 1, ey + 1, 3, 1, 0xffffff); G.p(x, ey + 1, INK); G.r(x - 2, ey + 2, 4, 1, shade(sk, -0.25)); } };
  for (const x of [24 - ex, 24 + ex]) (eyes[T.eyes] || eyes.dot)(x);
  G.p(24, cy + 2, shade(sk, -0.25)); G.p(23, cy + 3, shade(sk, -0.25)); G.p(25, cy + 3, shade(sk, -0.25));  // nose
  const my = cy + 6, mw = { grin: R - 1, teeth: R - 2, gape: 3, flat: 3 }[T.mouth] || 4;
  if (T.mouth === "grin") { G.line(24 - mw, my - 2, 24 - mw + 3, my, INK); G.line(24 + mw, my - 2, 24 + mw - 3, my, INK); G.r(24 - mw + 3, my, 2 * mw - 5, 2, 0xf4efe2); G.r(24 - mw + 3, my + 2, 2 * mw - 5, 1, INK); for (let x = 24 - mw + 4; x < 24 + mw - 3; x += 2) G.p(x, my + 1, shade(0xf4efe2, -0.2)); }
  else if (T.mouth === "teeth") { G.r(24 - mw, my - 1, 2 * mw + 1, 4, INK); for (let x = 24 - mw; x <= 24 + mw; x++) { G.p(x, my - 1, 0xf4efe2); G.p(x, my + 2, 0xf4efe2); } for (let x = 24 - mw; x <= 24 + mw; x += 2) { G.p(x, my, 0xf4efe2); G.p(x + 1, my + 1, 0xf4efe2); } }
  else if (T.mouth === "gape") G.e(24, my + 1, 3, 2.5, 0x3a0e0a, false);
  else G.r(22, my, 5, 1, shade(sk, -0.45));
  if (T.type === "skinless") {  // bare muscle bands across the face and a heavy brow ridge
    for (const x of [24 - R + 2, 24 + R - 3]) G.line(x, cy - R + 3, x + (x < 24 ? 2 : -2), cy + R - 2, 0xe8c0a8);
    G.r(24 - R + 3, ey - 3, 2 * R - 5, 1, shade(sk, -0.35)); for (const x of [18, 24, 30]) { G.r(x - 1, cy - R - 1, 2, 2, 0xe8dcc0); G.p(x - 1 + (x > 24) - (x < 24), cy - R - 3, 0xe8dcc0); G.p(x - 1, cy - R - 2, 0xe8dcc0); }
  } else if (T.type === "plated") { G.e(24, cy - 4, R + 0.5, R - 3, 0xf1e8d2); G.r(24 - R + 1, ey - 2, 2 * R - 1, 1, 0xb8ad94); for (const x of [24 - ex, 24 + ex]) (eyes[T.eyes] || eyes.dot)(x); }
  else if (T.type === "furred") { G.e(24, cy - 6, R + 1, R - 4, h); for (let x = 24 - R; x <= 24 + R; x += 2) G.p(x, cy - 4 + (x % 3), h); G.r(24 - 4, cy + 4, 9, 5, shade(h, 0.1)); G.r(24 - R, cy, 3, 8, h); G.r(24 + R - 2, cy, 3, 8, h); }
  else if (T.hairStyle === "messy") { G.e(24, cy - 7, R + 0.5, R - 4, h); for (let x = 24 - R; x <= 24 + R; x += 2) G.p(x, cy - 4 + ((x * 5) % 2), h); }
  else if (T.hairStyle === "long") { G.e(24, cy - 7, R + 0.5, R - 4, h); G.r(24 - R - 2, cy - 4, 4, 18, h); G.r(24 + R - 1, cy - 4, 4, 18, h); }
  else if (T.hairStyle === "short") G.e(24, cy - 7, R, R - 5, h);
  else if (T.hairStyle === "crop") { G.e(24, cy - 6, R + 0.5, R - 4, h); G.r(24 - R + 1, cy - 5, 2 * R - 1, 1, h); }
}
function titanGrid(T, f, back) {
  const G = new Grid(48, 96);
  if (T.hairStyle === "long" && !back) G.r(24 - (T.headR || 10) - 2, 14, 2 * (T.headR || 10) + 4, 16, T.hair);
  titanBody(G, T, f, back); titanHead(G, T, back);
  if (T.type === "skinless") for (let i = 0; i < 7; i++) G.p(6 + ((i * 13) % 36), 4 + ((i * 7) % 20), 0xf2f2f2);  // steam
  return G.outline();
}

// ------------------------------------------------------------------ sprites in the 3D scene
export const spriteLight = { color: new THREE.Color(1, 1, 1) };
function tex(grid) { const t = new THREE.CanvasTexture(grid.canvas(1)); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t; }
const _wp = new THREE.Vector3(), _wq = new THREE.Quaternion(), _fw = new THREE.Vector3(), _tc = new THREE.Vector3();

// frames[view][frame]: view 0 front, 1 back, 2 side (facing right), 3 side (facing left)
function makeSprite(frames, w, h, opts = {}) {
  const getF = typeof frames === "function" ? frames : () => frames;
  const mat = new THREE.SpriteMaterial({ map: getF("calm")[0][0], alphaTest: 0.5, transparent: false, color: 0xffffff });
  const sp = new THREE.Sprite(mat); sp.center.set(0.5, 0); sp.scale.set(w, h, 1);
  const st = { last: new THREE.Vector3(), lastT: 0, moving: 0, air: false };
  sp.onBeforeRender = (renderer, scene, camera) => {
    const par = sp.parent; if (!par) return;
    par.getWorldPosition(_wp); par.getWorldQuaternion(_wq);
    _fw.set(0, 0, 1).applyQuaternion(_wq); _fw.y = 0; _fw.normalize();
    _tc.copy(camera.position).sub(_wp); _tc.y = 0; _tc.normalize();
    const dot = _fw.dot(_tc), crs = _fw.x * _tc.z - _fw.z * _tc.x;
    let view = dot > 0.5 ? 0 : dot < -0.5 ? 1 : (crs > 0 ? 3 : 2);
    const FR = getF(par.userData.pixExpr || "calm");
    if (!FR[view]) view = view === 1 ? 1 : 0;
    const now = performance.now() / 1000, dt = Math.max(1e-3, now - st.lastT);
    if (dt > 0.05) { const sp2 = Math.hypot(_wp.x - st.last.x, _wp.z - st.last.z) / dt; st.moving = sp2 / Math.max(0.001, par.scale.x * (opts.unit || 1)); st.last.copy(_wp); st.lastT = now; }
    const ud = par.userData;
    let fr = 0;
    if (ud.pixFrame != null) fr = ud.pixFrame;
    else if (opts.airborne && _wp.y > 3) fr = 3;
    else if (st.moving > (opts.moveMin || 0.4)) fr = 1 + (Math.floor(now * (opts.fps || 6)) % 2);
    mat.map = FR[view][fr] || FR[view][0];
    mat.color.copy(spriteLight.color);
    mat.rotation = ud.pixTilt || 0;
  };
  return sp;
}

const lookCache = new Map();
export function soldierSprite(look, height = 9.5) {
  const key0 = JSON.stringify(look);
  const get = (ex) => {
    const key = key0 + ex; let fr = lookCache.get(key);
    if (!fr) {
      const B = lookCache.get(key0 + "|back") || [0, 1, 2, 3].map((f) => tex(soldierBack(look, f))); lookCache.set(key0 + "|back", B);
      const F = [0, 1, 2, 3].map((f) => tex(soldierFront(look, f, ex)));
      const sides = [0, 1, 2, 3].map((f) => soldierSide(look, f, ex)), R = sides.map(tex), Lf = sides.map((g) => tex(g.mirror()));
      fr = [F, B, R, Lf]; lookCache.set(key, fr);
    }
    return fr;
  };
  return makeSprite(get, height * 32 / 48, height, { airborne: true, fps: 7, moveMin: 0.5 });
}
const titanCache = new Map();
export function titanSprite(T, height) {
  const key = JSON.stringify(T);
  let fr = titanCache.get(key);
  if (!fr) { const F = [0, 1, 2, 3].map((f) => tex(titanGrid(T, f, false))), B = [0, 1, 2, 3].map((f) => tex(titanGrid(T, f, true))); fr = [F, B, null, null]; titanCache.set(key, fr); }
  return makeSprite(fr, height * 0.5, height, { fps: 3, moveMin: 0.05 });
}
// canvases for the pick screen and HUD
export function soldierPortrait(look, scale = 4, view = 0, ex = "calm") { return (view ? soldierBack(look, 0) : soldierFront(look, 0, ex)).canvas(scale); }
export function titanPortrait(T, scale = 2) { return titanGrid(T, 0, false).canvas(scale); }

// ------------------------------------------------------------------ titan looks
const TSKIN = [0xe8b896, 0xd9a07c, 0xf0c7a8, 0xc98f6a, 0xe2ad8c, 0xb98a6a];
const THAIR = [0x3b2a1e, 0x1e1712, 0x8a6a3a, 0x5a4030, 0x9a9a92];
export function titanLook(kind, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  if (kind === "colossal") return { type: "skinless", skin: 0x9a3a2e, hair: 0, hairStyle: "bald", headR: 11, mouth: "gape", eyes: "glow", armLen: 27 };
  if (kind === "armored") return { type: "plated", skin: 0xd9b89a, hair: 0x3b2a1e, hairStyle: "bald", headR: 10, mouth: "flat", eyes: "glow", armLen: 26 };
  if (kind === "beast") return { type: "furred", skin: 0xc49a76, hair: 0x5a3e28, hairStyle: "messy", headR: 9, mouth: "flat", eyes: "dot", armLen: 40 };
  if (kind === "female") return { type: "lithe", skin: 0xeccbb0, hair: 0xd8d8d0, hairStyle: "crop", headR: 9, mouth: "flat", eyes: "wide", armLen: 26 };
  const variant = pick(["grinner", "lanky", "belly", "plain", "plain"]);
  const T = { type: "pure", skin: pick(TSKIN), hair: pick(THAIR), hairStyle: pick(["bald", "messy", "short", "long", "crop"]), headR: 9 + Math.floor(rnd() * 4),
    mouth: pick(["grin", "grin", "gape", "flat", "teeth"]), eyes: pick(["dot", "wide", "droop", "wide"]), armLen: 24 + Math.floor(rnd() * 6), fat: 0 };
  if (variant === "grinner") { T.mouth = "grin"; T.hairStyle = "bald"; T.eyes = "dot"; T.headR = 12; }
  if (variant === "lanky") { T.armLen = 38; T.hairStyle = "long"; T.eyes = "droop"; T.headR = 9; }
  if (variant === "belly") { T.fat = 4; T.headR = 9; T.mouth = "gape"; }
  return T;
}

// ------------------------------------------------------------------ default soldier looks (for figures without a named look)
const SKINS = [0xf3d2b3, 0xe7b48f, 0xc98e66, 0x9a6440, 0x6e4529];
const STYLES = ["short", "spiky", "ponytail", "bob", "curly", "pixie", "wavy", "slick", "buzz"];
export function crestForCloak(cloak) {
  const c = new THREE.Color(cloak), hsl = {}; c.getHSL(hsl);
  if (hsl.h > 0.22 && hsl.h < 0.45) return "survey"; if (hsl.h >= 0.45 && hsl.h < 0.7) return "police";
  if (hsl.h < 0.05 || hsl.h > 0.92) return "garrison"; return "cadets";
}
export function defaultLook(cloak, hair, seed = 1) {
  let s = Math.abs(seed * 9301 + 49297) % 233280; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return { skin: SKINS[Math.floor(rnd() * SKINS.length)], hair, style: STYLES[Math.floor(rnd() * STYLES.length)], eye: [0x4a3a2a, 0x2f5d8a, 0x3f6b3a, 0x5a4a3a][Math.floor(rnd() * 4)],
    cloak, crest: crestForCloak(cloak), build: rnd() < 0.3 ? "broad" : "slim", smile: rnd() < 0.4 };
}
