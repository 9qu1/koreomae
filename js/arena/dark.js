// 囚人番号X：消灯後（ホラーのかくれんぼ）の 3D 画面
//   ・まっ暗な迷路。自分のまわりだけ見える（ライトをつけると遠くまで・でも光るので見つかりやすい）
//   ・鬼が近いと、画面のふちが赤く脈打って心臓の音（逃げる人だけ）
//   ・捕まると、その人の画面にだけ鬼の顔が出る（「おどかし弱め」なら顔と音なし）
//   ★鬼が何番かは、この画面には出さない（結果で出る）
import * as THREE from "./three.js?v=67bdb27";
import { createStage, createActors, buildWalls } from "./stage.js?v=67bdb27";
import { prisoner, oni, ring, glow } from "./models.js?v=67bdb27";
import { countdown, banner, actionButton, topRight, flash, caughtOverlay, unlockOnTouch } from "./common.js?v=67bdb27";
import * as sound from "./sound.js?v=67bdb27";
import * as store from "../store.js?v=67bdb27";
import { TICK_MS } from "../shared/data.js?v=67bdb27";
import { h } from "../dom.js?v=67bdb27";

const SEE_DARK = 2.3; // ライトなし
const SEE_LIGHT = 5.5; // ライトあり
const SEE_ONI = 3.4; // 鬼
const SEE_GLOW = 11; // 光っている人は遠くからも

export function mountDark(host, C) {
  const { w, h: H, walls } = C.data;
  const isOni = C.mine.role === "oni";
  const stage = createStage(host, { background: 0x020203, fog: { color: 0x020203, near: 5, far: 11.5 }, dist: 2.8, height: 6.2, onDir: d => C.send(d) });
  const { scene } = stage;
  scene.add(new THREE.AmbientLight(0x39445c, 1.1));
  // 壁は低め・カメラは上から（迷路の壁で自分が隠れないように）
  buildWalls(stage, { w, h: H, walls, height: 1.15, color: 0x4b505e, floor: 0x26272e });
  // 自分の明かり（ライト・まわりのうす明かり）
  const torch = new THREE.SpotLight(0xfff0c8, 0, 13, 0.55, 0.45, 1);
  const aura = new THREE.PointLight(isOni ? 0xff4455 : 0xaabbdd, isOni ? 9 : 7, isOni ? 5 : 3.6, 1.2);
  scene.add(torch, torch.target, aura);
  const glows = new Map(); // ほかの人のライトの光
  let myLight = false;
  let me = null;
  let oniNear = Infinity;

  const actors = createActors(stage, {
    make: row => {
      const isMe = row[0] === C.mine.eid;
      const g = row[4] & 2 ? oni() : prisoner({ color: 0xc8602a });
      if (isMe) g.add(ring(isOni ? 0xff3344 : 0xffffff));
      return g;
    },
    update: (obj, row) => {
      const lit = !!(row[4] & 1) && row[0] !== C.mine.eid; // 自分の光の玉は出さない（自分はライトで照らす）
      let gl = glows.get(row[0]);
      if (lit && !gl) {
        gl = glow("#ffe9a8", 2.4);
        gl.position.y = 0.9;
        obj.add(gl);
        glows.set(row[0], gl);
      } else if (!lit && gl) {
        obj.remove(gl);
        glows.delete(row[0]);
      }
    },
    visible: (row, o) => {
      if (row[0] === C.mine.eid || !me) return true;
      const d = Math.hypot(o.to[0] - me[1], o.to[1] - me[2]);
      if (row[4] & 1 && d <= SEE_GLOW) return true; // 光っている人は遠くからも見える
      return d <= (isOni ? SEE_ONI : myLight ? SEE_LIGHT : SEE_DARK);
    },
  });

  // 画面の上に重ねるもの
  const vignette = h("div", { class: "dark-vignette" });
  stage.hud.prepend(vignette);
  const tr = topRight(stage.hud);
  const weak = h("button", { type: "button", class: "arena-mini" }, store.load("weakScare", false) ? "おどかし弱め" : "おどかし強め");
  weak.addEventListener("click", () => {
    const v = !store.load("weakScare", false);
    store.save("weakScare", v);
    weak.textContent = v ? "おどかし弱め" : "おどかし強め";
  });
  tr.append(weak);
  const info = h("div", { class: "arena-info" });
  stage.hud.append(info);
  const count = countdown(stage.hud);
  banner(stage.hud, isOni ? "あなたは 鬼" : "あなたは 逃げる人", isOni ? "後ろから近づいて「おどかす」。少しのあいだ動けないので、そのあいだにみんなが隠れるよ" : "鬼に見つからないように逃げよう。ライトは光るので見つかりやすい", isOni ? "bad" : "");
  let actBtn;
  if (isOni) {
    actBtn = actionButton(
      stage.hud,
      "おどかす",
      b => {
        b.disabled = true;
        C.act("scare")
          .then(r => {
            if (r && r.hit) flash(stage.hud, "つかまえた！", "bad");
            else flash(stage.hud, "空振り…");
          })
          .finally(() => setTimeout(() => (b.disabled = false), 500));
      },
      "danger",
    );
  } else {
    actBtn = actionButton(stage.hud, "🔦 ライト", b => {
      C.act("light").then(r => {
        if (r && typeof r.light === "boolean") {
          myLight = r.light;
          b.classList.toggle("on", myLight);
        }
      });
    });
  }
  const offTouch = unlockOnTouch(host);
  let caughtEl = null;
  let first = true;
  let nextBeat = 0;

  stage.onTick(now => {
    const p = actors.pos(C.mine.eid);
    if (p) {
      aura.position.set(p.x, 1.2, p.z);
      const o = actors.get(C.mine.eid);
      const ang = o ? o.obj.rotation.y : 0;
      torch.position.set(p.x, 1.1, p.z);
      torch.target.position.set(p.x + Math.sin(ang) * 4, 0.3, p.z + Math.cos(ang) * 4);
      torch.intensity = myLight ? 160 : 0;
    }
    // 鬼が近いと、ふちが赤く脈打つ（逃げる人だけ）
    if (!isOni && !caughtEl && oniNear < 7) {
      const k = (7 - oniNear) / 7;
      const period = 380 + oniNear * 130;
      const phase = (now % period) / period;
      vignette.style.opacity = String(k * (0.55 + 0.45 * Math.cos(phase * Math.PI * 2)));
      if (now > nextBeat) {
        sound.beat(0.3 + k * 0.7);
        if (k > 0.5) navigator.vibrate?.(40);
        nextBeat = now + period;
      }
    } else vignette.style.opacity = "0";
  });

  function scare() {
    const box = h("div", { class: "scare" });
    if (!store.load("weakScare", false)) {
      const c = h("canvas", { width: 512, height: 512 });
      drawFace(c);
      box.append(c);
      sound.scream();
      navigator.vibrate?.([120, 60, 220]);
    } else box.classList.add("weak");
    box.append(h("b", null, "つかまった！"));
    document.body.append(box);
    setTimeout(() => box.classList.add("out"), 1300);
    setTimeout(() => box.remove(), 1900);
  }

  return {
    frame(f) {
      actors.apply(f.e);
      me = f.e.find(r => r[0] === C.mine.eid) || me;
      if (first && me) {
        stage.follow(() => actors.pos(C.mine.eid), true);
        stage.faceYaw(me[3]);
        first = false;
      }
      if (me) {
        myLight = !!(me[4] & 1);
        if (!isOni) {
          actBtn.classList.toggle("on", myLight);
          actBtn.textContent = `🔦 ライト ${me[5]}%`;
        }
        oniNear = Infinity;
        for (const r of f.e) if (r[4] & 2 && r[0] !== C.mine.eid) oniNear = Math.min(oniNear, Math.hypot(r[1] - me[1], r[2] - me[2]));
      }
      const fz = Math.ceil((f.fz * TICK_MS) / 1000);
      info.textContent = fz > 0 ? (isOni ? `あと ${fz} 秒で動ける` : `鬼が動き出すまで ${fz} 秒`) : isOni ? "逃げる人を探そう" : "見つからないように！";
      count(f.t);
      for (const ev of f.ev || []) {
        if (ev.t !== "caught") continue;
        if (ev.eid === C.mine.eid) {
          scare();
          caughtEl = caughtEl || caughtOverlay(stage.hud, "捕まった…");
          actBtn.disabled = true;
        } else flash(stage.hud, `囚人${ev.num} が捕まった`, "bad");
      }
    },
    mine(m) {
      if (m.caught && !caughtEl) {
        caughtEl = caughtOverlay(stage.hud, "捕まった…");
        actBtn.disabled = true;
      }
    },
    destroy() {
      offTouch();
      stage.destroy();
      document.querySelectorAll(".scare").forEach(x => x.remove());
    },
  };
}

/** 鬼の顔（その場で描く・自作） */
export function drawFace(c) {
  const x = c.getContext("2d");
  const W = c.width;
  x.fillStyle = "#000";
  x.fillRect(0, 0, W, W);
  const g = x.createRadialGradient(W / 2, W * 0.46, 20, W / 2, W * 0.5, W * 0.46);
  g.addColorStop(0, "#d9d4cc");
  g.addColorStop(0.7, "#8d8880");
  g.addColorStop(1, "#000");
  x.fillStyle = g;
  x.beginPath();
  x.ellipse(W / 2, W * 0.5, W * 0.34, W * 0.44, 0, 0, Math.PI * 2);
  x.fill();
  // ざらざら
  const img = x.getImageData(0, 0, W, W);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i] < 24) continue; // 顔の外（まっ黒）にはかけない
    const n = (Math.random() - 0.5) * 40;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  x.putImageData(img, 0, 0);
  // 目（まっ黒な穴と赤い点）
  for (const sx of [-1, 1]) {
    x.fillStyle = "#050505";
    x.beginPath();
    x.ellipse(W / 2 + sx * W * 0.13, W * 0.4, W * 0.085, W * 0.11, sx * 0.2, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#ff1d2a";
    x.beginPath();
    x.arc(W / 2 + sx * W * 0.13, W * 0.42, W * 0.018, 0, Math.PI * 2);
    x.fill();
  }
  // 口（ぎざぎざ）
  x.fillStyle = "#070505";
  x.beginPath();
  x.moveTo(W * 0.3, W * 0.66);
  for (let i = 0; i <= 10; i++) x.lineTo(W * (0.3 + i * 0.04), W * (0.66 + (i % 2 ? 0.05 : -0.01)));
  x.quadraticCurveTo(W * 0.5, W * 0.9, W * 0.3, W * 0.66);
  x.fill();
}
