// 囚人番号X：ゾンビ脱獄 の 3D 画面
//   ・夕方の中庭。ゾンビは緑の肌で腕を前に出す。ゾンビのとなりに行くとゾンビになる（サーバーが判定）
import * as THREE from "./three.js?v=3013fd2";
import { createStage, createActors, buildWalls } from "./stage.js?v=3013fd2";
import { numbered, zombie, ring } from "./models.js?v=3013fd2";
import { countdown, banner, topRight, flash, unlockOnTouch } from "./common.js?v=3013fd2";
import * as sound from "./sound.js?v=3013fd2";
import { NUM_COLORS, TICK_MS } from "../shared/data.js?v=3013fd2";
import { h } from "../dom.js?v=3013fd2";

export function mountZombie(host, C) {
  const { w, h: H, walls } = C.data;
  const stage = createStage(host, { background: 0x3a2f3f, fog: { color: 0x3a2f3f, near: 8, far: 26 }, dist: 7, height: 7.5, onDir: d => C.send(d) });
  const { scene } = stage;
  scene.add(new THREE.HemisphereLight(0xffc49a, 0x2b2230, 1.5));
  const sun = new THREE.DirectionalLight(0xff9a6a, 1.4);
  sun.position.set(-10, 12, 4);
  scene.add(sun);
  buildWalls(stage, { w, h: H, walls, height: 0.9, color: 0x5d4f63, floor: 0x7a6e70 });
  const actors = createActors(stage, {
    make: row => {
      const m = row[4] & 4 ? zombie({ num: row[5] }) : numbered(row[5], NUM_COLORS[row[5]]);
      if (row[0] === C.mine.eid) m.add(ring(row[4] & 4 ? 0x7cff7a : 0xffffff));
      m.userData.z = !!(row[4] & 4);
      return m;
    },
  });
  // ゾンビになった人は模型を作り直す
  const swap = (o, row) => {
    const z = !!(row[4] & 4);
    if (o.obj.userData.z === z) return;
    stage.scene.remove(o.obj);
    const m = zombie({ num: row[5] });
    if (row[0] === C.mine.eid) m.add(ring(0x7cff7a));
    m.userData.z = true;
    m.position.copy(o.obj.position);
    m.rotation.y = o.obj.rotation.y;
    o.obj = m;
    stage.scene.add(m);
  };
  const info = h("div", { class: "arena-info" });
  stage.hud.append(info);
  topRight(stage.hud);
  const count = countdown(stage.hud);
  const startZ = C.mine.role === "zombie";
  banner(stage.hud, startZ ? "あなたは ゾンビ" : "あなたは 人間", startZ ? "人間に近づいて仲間にしよう（少しだけ待ってから動ける）" : "ゾンビのとなりに行くとゾンビになる。逃げきれ！", startZ ? "bad" : "");
  const offTouch = unlockOnTouch(host);
  let first = true;
  let amZ = startZ;
  return {
    frame(f) {
      actors.apply(f.e);
      for (const row of f.e) {
        const o = actors.get(row[0]);
        if (o) swap(o, row);
      }
      const me = f.e.find(r => r[0] === C.mine.eid);
      if (first && me) {
        stage.follow(() => actors.pos(C.mine.eid), true);
        stage.faceYaw(me[3]);
        first = false;
      }
      const humans = f.e.filter(r => !(r[4] & 4)).length;
      const fz = Math.ceil((f.fz * TICK_MS) / 1000);
      info.textContent = fz > 0 ? `ゾンビが動き出すまで ${fz} 秒` : `人間 のこり ${humans}人`;
      count(f.t);
      for (const ev of f.ev || []) {
        if (ev.t !== "infected") continue;
        if (ev.eid === C.mine.eid) {
          amZ = true;
          flash(stage.hud, "ゾンビになった！ みんなを仲間にしよう", "bad");
          sound.scream();
        } else flash(stage.hud, `囚人${ev.num} がゾンビに！`, "bad");
      }
      void amZ;
    },
    mine() {},
    destroy() {
      offTouch();
      stage.destroy();
    },
  };
}
