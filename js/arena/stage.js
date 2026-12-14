// 囚人番号X：3D の舞台（描く・カメラ・操作・なめらかに動かす）
//   ・マス目の x → 3D の x、マス目の y → 3D の z（1マス＝1）
//   ・操作はスマホもパソコンも4方向だけ: スマホは左下の十字ボタン、パソコンは矢印キーか WASD
//   ・視点は回せる: 画面をなぞる（スマホは右側・パソコンはドラッグ）・Q/E でも回る
//   ・押した向き（画面の上下左右）を、いまのカメラの向きに一番近いマス目の向きに直して送る
//     （視点を回しても「上を押せば画面の奥へ」・動きはマス目に沿った4方向のまま）
import * as THREE from "./three.js?v=3013fd2";
import { TICK_MS } from "../shared/data.js?v=3013fd2";
import { h } from "../dom.js?v=3013fd2";

const FACE_ANGLE = [Math.PI / 2, 0, -Math.PI / 2, Math.PI]; // 向き 0(+x) 1(+z) 2(-x) 3(-z) のときの rotation.y（模型の前は +z）
const KEYS = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };

/** 指をつかまえる（つかまえられなくても止めない） */
const capture = (el, id) => {
  try {
    el.setPointerCapture(id);
  } catch {}
};
/** ベクトル（x, z）を一番近いマス目の向きに */
const snap = (x, z) => (Math.abs(x) >= Math.abs(z) ? (x > 0 ? 0 : 2) : z > 0 ? 1 : 3);

export function createStage(host, { background = 0x20232b, fog = null, dist = 7.5, height = 7, lookAhead = 0, onDir = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  if (fog) scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  const canvas = renderer.domElement;
  canvas.className = "arena-canvas";
  const hud = h("div", { class: "arena-hud" });
  host.append(canvas, hud);

  // ── 大きさ ──
  const resize = () => {
    const w = host.clientWidth || 1;
    const hh = host.clientHeight || 1;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ── カメラ（自分のうしろから・なぞって回す） ──
  let yaw = 0; // 0 = 自分の +z 側から -z（奥）を見る
  let yawGoal = 0;
  let camDist = dist;
  let camHeight = height;
  const target = new THREE.Vector3();
  const look = new THREE.Vector3();
  let drag = null;
  canvas.addEventListener("pointerdown", e => {
    drag = { id: e.pointerId, x: e.clientX };
    capture(canvas, e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    drag.x = e.clientX;
    yawGoal -= dx * 0.009;
  });
  const endDrag = e => {
    if (drag && drag.id === e.pointerId) drag = null;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // ── 操作（画面の向き → マス目の向き） ──
  let held = null; // "up" | "down" | "left" | "right"
  const heldKeys = [];
  let sent = -2;
  const worldDir = () => {
    if (!held) return -1;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = -fz;
    const rz = fx;
    const v = { up: [fx, fz], down: [-fx, -fz], right: [rx, rz], left: [-rx, -rz] }[held];
    return snap(v[0], v[1]);
  };
  const push = () => {
    const d = worldDir();
    if (d !== sent) {
      sent = d;
      onDir(d);
    }
  };
  const pad = h("div", { class: "dpad", "aria-label": "動く" });
  for (const [k, label] of [
    ["up", "▲"],
    ["left", "◀"],
    ["right", "▶"],
    ["down", "▼"],
  ]) {
    const b = h("button", { type: "button", class: "dpad-" + k, "aria-label": { up: "上", down: "下", left: "左", right: "右" }[k] }, label);
    b.addEventListener("pointerdown", e => {
      e.preventDefault();
      capture(b, e.pointerId);
      held = k;
      b.classList.add("on");
      push();
    });
    const up = () => {
      if (held === k) held = null;
      b.classList.remove("on");
      push();
    };
    b.addEventListener("pointerup", up);
    b.addEventListener("pointercancel", up);
    b.addEventListener("lostpointercapture", up);
    pad.append(b);
  }
  hud.append(pad);
  const onKey = e => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.code === "KeyQ" && e.type === "keydown") yawGoal += Math.PI / 2;
    if (e.code === "KeyE" && e.type === "keydown") yawGoal -= Math.PI / 2;
    const k = KEYS[e.code];
    if (!k) return;
    e.preventDefault();
    const at = heldKeys.indexOf(k);
    if (e.type === "keydown" && at < 0) heldKeys.push(k);
    if (e.type === "keyup" && at >= 0) heldKeys.splice(at, 1);
    held = heldKeys[heldKeys.length - 1] || null;
    push();
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  const onBlur = () => {
    heldKeys.length = 0;
    held = null;
    push();
  };
  window.addEventListener("blur", onBlur);

  // ── くり返し描く ──
  const hooks = [];
  let raf = 0;
  let last = performance.now();
  let follow = null; // () => THREE.Vector3（自分の位置）
  const loop = now => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    yaw += (yawGoal - yaw) * Math.min(1, dt * 10);
    if (held) push(); // 視点を回しながら押していると、向きが変わることがある
    for (const f of hooks) f(now, dt);
    if (follow) {
      const p = follow();
      if (p) target.lerp(p, Math.min(1, dt * 8));
    }
    camera.position.set(target.x + Math.sin(yaw) * camDist, target.y + camHeight, target.z + Math.cos(yaw) * camDist);
    // lookAhead: 自分より前（カメラの向き）を見る（看守がふりむいた＝奥の看守が見えるように）
    look.set(target.x - Math.sin(yaw) * lookAhead, target.y + 0.6, target.z - Math.cos(yaw) * lookAhead);
    camera.lookAt(look);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  const api = {
    THREE,
    scene,
    camera,
    target,
    renderer,
    hud,
    get yaw() {
      return yaw;
    },
    onTick: f => hooks.push(f),
    follow(fn, snapNow = false) {
      follow = fn;
      const p = fn();
      if (p && snapNow) target.copy(p);
    },
    setCamera({ dist: d, height: hh }) {
      if (d) camDist = d;
      if (hh) camHeight = hh;
    },
    /** 自分のうしろにカメラを回す（はじめ） */
    faceYaw(face) {
      const [dx, dz] = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ][face];
      yaw = yawGoal = Math.atan2(-dx, -dz); // カメラは向いている方の反対がわ
    },
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      if (sent >= 0) onDir(-1);
      scene.traverse(o => {
        o.geometry?.dispose?.();
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of ms) {
          m.map?.dispose?.();
          m.dispose?.();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss?.();
      canvas.remove();
      hud.remove();
    },
  };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__stage = api; // 手元だけ: 調べる用
  return api;
}

/**
 * 動くもの（人・鬼・コンピュータ）。サーバーの知らせは TICK_MS ごとのマス目の位置なので、そのあいだをなめらかにつなぐ
 *   make(row) → THREE.Object3D ／ update(obj, row, info) は知らせが来るたび
 *   row = [名札, x, y, 向き, 印, …]
 */
export function createActors(stage, { make, update = () => {}, visible = () => true }) {
  const map = new Map();
  const at = (o, now) => {
    const f = Math.min(1, (now - o.t0) / TICK_MS);
    return [o.from[0] + (o.to[0] - o.from[0]) * f, o.from[1] + (o.to[1] - o.from[1]) * f, f];
  };
  stage.onTick(now => {
    for (const o of map.values()) {
      const [x, z, f] = at(o, now);
      const moving = f < 1 && (o.from[0] !== o.to[0] || o.from[1] !== o.to[1]);
      o.walk = moving ? o.walk + 0.35 : o.walk * 0.8;
      o.obj.position.set(x, Math.abs(Math.sin(o.walk)) * 0.08, z);
      const goal = FACE_ANGLE[o.face];
      let d = goal - o.obj.rotation.y;
      d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      o.obj.rotation.y += d * 0.3;
      o.obj.visible = visible(o.row, o);
    }
  });
  return {
    map,
    apply(rows) {
      const now = performance.now();
      const seen = new Set();
      for (const row of rows) {
        const [eid, x, y, face] = row;
        seen.add(eid);
        let o = map.get(eid);
        if (!o) {
          o = { eid, obj: make(row), from: [x, y], to: [x, y], t0: now, face, walk: 0, row };
          o.obj.rotation.y = FACE_ANGLE[face];
          stage.scene.add(o.obj);
          map.set(eid, o);
        } else {
          const [cx, cz] = at(o, now);
          const far = Math.abs(cx - x) + Math.abs(cz - y) > 2.5; // つなぎ直したあとなどは飛ばす
          o.from = far ? [x, y] : [cx, cz];
          o.to = [x, y];
          o.t0 = now;
        }
        o.face = face;
        o.row = row;
        update(o.obj, row, o);
      }
      for (const [eid, o] of map)
        if (!seen.has(eid)) {
          stage.scene.remove(o.obj);
          map.delete(eid);
        }
    },
    /** いまの（なめらかにした）位置 */
    pos(eid) {
      const o = map.get(eid);
      return o ? new THREE.Vector3(o.obj.position.x, 0, o.obj.position.z) : null;
    },
    get: eid => map.get(eid) || null,
  };
}

/** 床と壁（壁は1 の文字の並び） */
export function buildWalls(stage, { w, h, walls, height = 1.4, color = 0x5b5f6b, floor = 0x2a2c33 }) {
  const { scene } = stage;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w + 2, h + 2), new THREE.MeshLambertMaterial({ color: floor }));
  fl.rotation.x = -Math.PI / 2;
  fl.position.set((w - 1) / 2, -0.01, (h - 1) / 2);
  scene.add(fl);
  const cells = [];
  if (walls) for (let i = 0; i < walls.length; i++) if (walls[i] === "1") cells.push([i % w, Math.floor(i / w)]);
  // まわりの塀
  for (let x = -1; x <= w; x++) cells.push([x, -1], [x, h]);
  for (let y = 0; y < h; y++) cells.push([-1, y], [w, y]);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, height, 1), new THREE.MeshLambertMaterial({ color }), cells.length);
  const m4 = new THREE.Matrix4();
  cells.forEach(([x, y], k) => mesh.setMatrixAt(k, m4.makeTranslation(x, height / 2, y)));
  scene.add(mesh);
  return mesh;
}

export function addDaylight(scene, { sky = 0xdfe6f0, ground = 0x3b3a36, sun = 1.6 } = {}) {
  scene.add(new THREE.HemisphereLight(sky, ground, 1.4));
  const d = new THREE.DirectionalLight(0xffffff, sun);
  d.position.set(8, 16, 6);
  scene.add(d);
}
