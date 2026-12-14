// 囚人番号X：3D の模型（囚人・看守・鬼・文字の札）。形は自作のかんたんなもの（参考にしたゲームの絵は使わない）
//   模型の前は +z。目を前に付けて、どちらを向いているか分かるようにする
import * as THREE from "./three.js?v=3013fd2";

const SKIN = 0xf1c9a5;
const geo = {
  body: new THREE.CapsuleGeometry(0.27, 0.42, 4, 10),
  head: new THREE.SphereGeometry(0.21, 14, 10),
  eye: new THREE.SphereGeometry(0.035, 6, 6),
  shadow: new THREE.CircleGeometry(0.34, 20),
  cap: new THREE.CylinderGeometry(0.23, 0.25, 0.12, 14),
  brim: new THREE.CylinderGeometry(0.3, 0.3, 0.03, 14),
  plate: new THREE.PlaneGeometry(0.34, 0.26),
  ring: new THREE.RingGeometry(0.36, 0.46, 28),
};
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x15151a });

function base(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo.body, new THREE.MeshLambertMaterial({ color }));
  body.position.y = 0.5;
  const head = new THREE.Mesh(geo.head, new THREE.MeshLambertMaterial({ color: SKIN }));
  head.position.y = 1.08;
  const e1 = new THREE.Mesh(geo.eye, eyeMat);
  e1.position.set(-0.075, 1.11, 0.19);
  const e2 = e1.clone();
  e2.position.x = 0.075;
  const sh = new THREE.Mesh(geo.shadow, shadowMat);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.01;
  g.add(body, head, e1, e2, sh);
  g.userData.body = body;
  return g;
}

/** 文字を書いた CanvasTexture */
function textTexture(text, { color = "#fff", bg = null, w = 256, h = 128, font = "900 84px system-ui, sans-serif" } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  if (bg) {
    x.fillStyle = bg;
    x.beginPath();
    x.roundRect?.(4, 4, w - 8, h - 8, 22);
    if (!x.roundRect) x.rect(4, 4, w - 8, h - 8);
    x.fill();
  }
  x.fillStyle = color;
  x.font = font;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 囚人（num を付けると背中に番号の札） */
export function prisoner({ color = 0xff7a1a, num = 0 } = {}) {
  const g = base(color);
  if (num) {
    const plate = new THREE.Mesh(geo.plate, new THREE.MeshBasicMaterial({ map: textTexture(String(num), { color: "#16171b", bg: "#ffffff", w: 128, h: 96, font: "900 72px system-ui, sans-serif" }) }));
    plate.position.set(0, 0.62, -0.285);
    plate.rotation.y = Math.PI;
    g.add(plate);
  }
  return g;
}

/** 看守（紺の服と帽子） */
export function guard() {
  const g = base(0x24345c);
  const cap = new THREE.Mesh(geo.cap, new THREE.MeshLambertMaterial({ color: 0x15203a }));
  cap.position.y = 1.27;
  const brim = new THREE.Mesh(geo.brim, new THREE.MeshLambertMaterial({ color: 0x15203a }));
  brim.position.set(0, 1.22, 0.06);
  g.add(cap, brim);
  return g;
}

/** 鬼（暗い体と赤い目） */
export function oni() {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x101014 });
  const body = new THREE.Mesh(geo.body, mat);
  body.position.y = 0.55;
  body.scale.set(1.05, 1.15, 1.05);
  const head = new THREE.Mesh(geo.head, mat);
  head.position.y = 1.2;
  const red = new THREE.MeshBasicMaterial({ color: 0xff2030 });
  const e1 = new THREE.Mesh(geo.eye, red);
  e1.scale.setScalar(1.6);
  e1.position.set(-0.08, 1.23, 0.19);
  const e2 = e1.clone();
  e2.position.x = 0.08;
  g.add(body, head, e1, e2);
  return g;
}

/** 足もとの輪（自分だけに見える印） */
export function ring(color = 0xffffff) {
  const r = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  r.rotation.x = -Math.PI / 2;
  r.position.y = 0.02;
  return r;
}

/** いつもカメラを向く文字の札 */
export function label(text, { color = "#fff", bg = "rgba(0,0,0,.55)", scale = 1 } = {}) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(text, { color, bg, w: 256, h: 96, font: "800 52px system-ui, sans-serif" }), depthWrite: false }));
  s.scale.set(1.6 * scale, 0.6 * scale, 1);
  return s;
}

/** やわらかい光の玉（ほかの人のライト） */
export function glow(color = "#ffe9a8", size = 1.6) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  return s;
}

/** ゾンビ（緑の肌・前に出した腕）。num を付けると背中に番号 */
export function zombie({ num = 0 } = {}) {
  const g = prisoner({ color: 0x4f7d4a, num });
  g.children[1].material = new THREE.MeshLambertMaterial({ color: 0x9fc28a }); // 頭
  const armGeo = new THREE.BoxGeometry(0.1, 0.1, 0.42);
  const armMat = new THREE.MeshLambertMaterial({ color: 0x9fc28a });
  for (const sx of [-0.2, 0.2]) {
    const a = new THREE.Mesh(armGeo, armMat);
    a.position.set(sx, 0.78, 0.3);
    g.add(a);
  }
  return g;
}

/** 宝箱 */
export function chest() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.42), new THREE.MeshLambertMaterial({ color: 0x9a6324 }));
  box.position.y = 0.2;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.46), new THREE.MeshLambertMaterial({ color: 0xd4a017 }));
  lid.position.y = 0.46;
  g.add(box, lid);
  return g;
}

/** 番号の札が頭の上に浮いた囚人（陣取り・看守がふりむいた などで使う） */
export function numbered(num, color) {
  const g = prisoner({ color, num });
  const tag = label(`囚人${num}`, { bg: typeof color === "number" ? `#${color.toString(16).padStart(6, "0")}` : color, color: "#111", scale: 0.6 });
  tag.position.y = 1.6;
  g.add(tag);
  return g;
}
