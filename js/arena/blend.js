// コレオマエ：まぎれ込み の 3D 画面
//   ・昼の中庭。コンピュータの囚人とプレイヤーは同じ見た目（番号なし）。看守は紺の服と帽子
//   ・自分の足もとにだけ輪。作業場所に止まっているあいだ、自分の作業の進み具合が出る
//   ★だれがプレイヤーかは、この画面には出さない（配る知らせにも入っていない）
import * as THREE from "./three.js?v=c28e625";
import { createStage, createActors, buildWalls, addDaylight } from "./stage.js?v=c28e625";
import { prisoner, guard, ring, label } from "./models.js?v=c28e625";
import { countdown, banner, actionButton, topRight, flash, caughtOverlay, unlockOnTouch } from "./common.js?v=c28e625";
import * as sound from "./sound.js?v=c28e625";
import { BLEND_SPOTS } from "../shared/data.js?v=c28e625";
import { h } from "../dom.js?v=c28e625";

const SPOT_COLORS = [0x6fb1ff, 0xffb35c, 0xb48cff, 0x5fd38d, 0xff7aa8];

export function mountBlend(host, C) {
  const { w, h: H, walls, spots, task } = C.data;
  const isOni = C.mine.role === "oni";
  const stage = createStage(host, { background: 0xb9d3ea, dist: 7, height: 7.5, onDir: d => C.send(d) });
  const { scene } = stage;
  addDaylight(scene);
  buildWalls(stage, { w, h: H, walls, height: 0.7, color: 0x5d8a4e, floor: 0xb7b2a6 });
  for (const s of spots) {
    const k = BLEND_SPOTS.indexOf(s.name);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.05, 0.98), new THREE.MeshLambertMaterial({ color: SPOT_COLORS[k] || 0xffffff }));
    pad.position.set(s.x, 0.02, s.y);
    const tag = label(s.name, { bg: "rgba(20,24,32,.75)", scale: 0.7 });
    tag.position.set(s.x, 1.5, s.y);
    scene.add(pad, tag);
  }
  const actors = createActors(stage, {
    make: row => {
      const g = row[4] & 2 ? guard() : prisoner({ color: 0xff7a1a });
      if (row[0] === C.mine.eid) g.add(ring(isOni ? 0x9ec5ff : 0xffffff));
      return g;
    },
    update: (obj, row) => {
      const stun = !!(row[4] & 8);
      obj.userData.body.material.color.setHex(row[4] & 2 ? (stun ? 0x6b7390 : 0x24345c) : 0xff7a1a);
    },
  });
  const tr = topRight(stage.hud);
  void tr;
  const info = h("div", { class: "arena-info" });
  const prog = h("div", { class: "arena-prog" }, h("span"));
  stage.hud.append(info, prog);
  const count = countdown(stage.hud);
  banner(stage.hud, isOni ? "あなたは 看守" : "あなたは 囚人", isOni ? "怪しい囚人の前で「捕まえる」。コンピュータだったら少し動けない" : "コンピュータのふりをして、作業場所で3秒止まると作業1つ（3つまで）", isOni ? "blue" : "");
  let done = C.mine.done || [];
  const showTasks = () => {
    if (isOni) return;
    info.textContent = `作業 ${Math.min(3, done.length)}/3\u3000` + spots.map((s, k) => (done.includes(k) ? `${s.name}✓` : "")).filter(Boolean).join(" ");
  };
  showTasks();
  let actBtn = null;
  if (isOni) {
    info.textContent = "前にいる囚人を捕まえる";
    actBtn = actionButton(
      stage.hud,
      "捕まえる",
      b => {
        b.disabled = true;
        C.act("catch")
          .then(r => {
            if (r && r.hit) {
              flash(stage.hud, "プレイヤーだった！", "good");
              sound.blip(1200);
            } else if (r && r.wrong) {
              flash(stage.hud, "コンピュータだった… 3秒動けない", "bad");
              sound.thud();
            } else flash(stage.hud, "だれもいない");
          })
          .finally(() => setTimeout(() => (b.disabled = false), 400));
      },
      "blue",
    );
  }
  const offTouch = unlockOnTouch(host);
  let caughtEl = null;
  let first = true;
  return {
    frame(f) {
      actors.apply(f.e);
      const me = f.e.find(r => r[0] === C.mine.eid);
      if (first && me) {
        stage.follow(() => actors.pos(C.mine.eid), true);
        stage.faceYaw(me[3]);
        first = false;
      }
      if (me && !isOni) {
        const k = Math.min(1, me[5] / task);
        prog.classList.toggle("show", me[5] > 0 && me[5] < task);
        prog.firstChild.style.width = `${k * 100}%`;
      }
      count(f.t);
      for (const ev of f.ev || []) {
        if (ev.t === "caught") {
          if (ev.eid === C.mine.eid) {
            caughtEl = caughtEl || caughtOverlay(stage.hud, "捕まった…");
            sound.thud();
          } else flash(stage.hud, `囚人${ev.num} が捕まった`, "bad");
        } else if (ev.t === "wrong" && !isOni) flash(stage.hud, "看守がまちがえた！");
      }
    },
    mine(m) {
      if (Array.isArray(m.done) && m.done.length !== done.length) {
        done = m.done;
        showTasks();
        flash(stage.hud, "作業できた！", "good");
        sound.blip(1000);
      }
      if (m.caught && !caughtEl) caughtEl = caughtOverlay(stage.hud, "捕まった…");
    },
    destroy() {
      offTouch();
      stage.destroy();
    },
  };
}
