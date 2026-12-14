// 囚人番号X：泥だんご合戦 の 3D 画面
//   ・向いている方へ泥だんごを投げる（右下のボタン・パソコンはスペースキーでも）。当たると少し動けない
import * as THREE from "./three.js?v=3013fd2";
import { createStage, createActors, buildWalls, addDaylight } from "./stage.js?v=3013fd2";
import { numbered, ring } from "./models.js?v=3013fd2";
import { countdown, banner, topRight, flash, actionButton, unlockOnTouch } from "./common.js?v=3013fd2";
import * as sound from "./sound.js?v=3013fd2";
import { NUM_COLORS } from "../shared/data.js?v=3013fd2";

export function mountMud(host, C) {
  const { w, h: H, walls } = C.data;
  const stage = createStage(host, { background: 0xb9d3ea, dist: 7, height: 7.5, onDir: d => C.send(d) });
  const { scene } = stage;
  addDaylight(scene);
  buildWalls(stage, { w, h: H, walls, height: 0.8, color: 0x7d6a55, floor: 0x9b8c6f });
  const actors = createActors(stage, {
    make: row => {
      const m = numbered(row[5], NUM_COLORS[row[5]]);
      if (row[0] === C.mine.eid) m.add(ring());
      return m;
    },
    update: (obj, row) => {
      obj.userData.body.material.emissive?.setHex(row[4] & 8 ? 0x3a2410 : 0x000000);
      obj.scale.setScalar(row[4] & 8 ? 0.92 : 1);
    },
  });
  // 泥だんご（知らせのたびに置き直す・数は少ない）
  const ballGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const ballMat = new THREE.MeshLambertMaterial({ color: 0x5a3b1e });
  const balls = [];
  const throwIt = b => {
    sound.unlock();
    b.disabled = true;
    C.act("throw")
      .then(r => r && r.thrown && sound.blip(300))
      .finally(() => setTimeout(() => (b.disabled = false), 250));
  };
  const btn = actionButton(stage.hud, "投げる", throwIt);
  const onKey = e => {
    if (e.code === "Space" && !e.repeat) {
      e.preventDefault();
      throwIt(btn);
    }
  };
  window.addEventListener("keydown", onKey);
  topRight(stage.hud);
  const count = countdown(stage.hud);
  banner(stage.hud, `あなたは 囚人${C.myNum}`, "向いている方へ泥だんごを投げよう（パソコンはスペースキーでも）");
  const offTouch = unlockOnTouch(host);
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
      while (balls.length < (f.b || []).length) {
        const m = new THREE.Mesh(ballGeo, ballMat);
        scene.add(m);
        balls.push(m);
      }
      balls.forEach((m, i) => {
        const b = f.b[i];
        m.visible = !!b;
        if (b) m.position.set(b[0], 0.7, b[1]);
      });
      count(f.t);
      for (const ev of f.ev || []) {
        if (ev.t !== "hit") continue;
        const meHit = ev.eid === C.mine.eid;
        if (meHit) {
          flash(stage.hud, `囚人${ev.by} に当てられた！`, "bad");
          sound.thud();
          navigator.vibrate?.(60);
        } else if (ev.by === C.myNum) {
          flash(stage.hud, `囚人${ev.num} に命中！`, "good");
          sound.blip(900);
        }
      }
    },
    mine() {},
    destroy() {
      window.removeEventListener("keydown", onKey);
      offTouch();
      stage.destroy();
    },
  };
}
