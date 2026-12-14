// 囚人番号X：看守がふりむいた の 3D 画面
//   ・長い中庭。いちばん奥に看守。看守が後ろを向いているあいだだけ進める
//   ・振り向いているときに動くとスタートに戻される（サーバーが判定）
import * as THREE from "./three.js?v=865230d";
import { createStage, createActors, addDaylight } from "./stage.js?v=865230d";
import { numbered, guard, ring } from "./models.js?v=865230d";
import { countdown, banner, topRight, flash, unlockOnTouch } from "./common.js?v=865230d";
import * as sound from "./sound.js?v=865230d";
import { NUM_COLORS } from "../shared/data.js?v=865230d";
import { h } from "../dom.js?v=865230d";

export function mountRedlight(host, C) {
  const { w, h: H, goalY, startY } = C.data;
  const stage = createStage(host, { background: 0xbcd4ea, dist: 5, height: 4.2, lookAhead: 9, onDir: d => C.send(d) });
  const { scene } = stage;
  addDaylight(scene);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, H), new THREE.MeshLambertMaterial({ color: 0xbdb7a8 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((w - 1) / 2, 0, (H - 1) / 2);
  scene.add(floor);
  const line = (y, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.9), new THREE.MeshLambertMaterial({ color }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((w - 1) / 2, 0.01, y);
    scene.add(m);
  };
  line(goalY, 0x3ec27a);
  line(startY, 0xe5484d);
  for (const x of [-1, w]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, H), new THREE.MeshLambertMaterial({ color: 0x8a8f99 }));
    wall.position.set(x, 0.6, (H - 1) / 2);
    scene.add(wall);
  }
  const g = guard();
  g.scale.setScalar(3);
  g.position.set((w - 1) / 2, 0, goalY - 2);
  scene.add(g);
  const actors = createActors(stage, {
    make: row => {
      const m = numbered(row[5], NUM_COLORS[row[5]]);
      if (row[0] === C.mine.eid) m.add(ring());
      return m;
    },
  });
  const sign = h("div", { class: "rl-sign go" }, "🟢 いまは進める");
  stage.hud.append(sign);
  topRight(stage.hud);
  const count = countdown(stage.hud);
  banner(stage.hud, `あなたは 囚人${C.myNum}`, "看守が後ろを向いているあいだに進もう。振り向いたら止まる！");
  const offTouch = unlockOnTouch(host);
  let first = true;
  let phase = -1;
  let goalYaw = 0;
  stage.onTick(() => {
    // 看守の向き: 0=後ろ（奥を向く）・1=振り向きかけ・2=こっちを見る
    const want = phase === 2 ? 0 : phase === 1 ? Math.PI / 2 : Math.PI;
    goalYaw += (want - goalYaw) * 0.25;
    g.rotation.y = goalYaw;
  });
  return {
    frame(f) {
      actors.apply(f.e);
      const me = f.e.find(r => r[0] === C.mine.eid);
      if (first && me) {
        stage.follow(() => actors.pos(C.mine.eid), true);
        stage.faceYaw(3);
        first = false;
      }
      if (f.g !== phase) {
        phase = f.g;
        sign.className = "rl-sign " + ["go", "turn", "look"][phase];
        sign.textContent = ["🟢 いまは進める", "⚠ ふりむく！", "🔴 動いたらスタートへ！"][phase];
        if (phase === 1) sound.blip(660);
      }
      count(f.t);
      for (const ev of f.ev || []) {
        if (ev.t === "busted") {
          flash(stage.hud, ev.eid === C.mine.eid ? "見つかった！ スタートへ" : `囚人${ev.num} スタートへ戻された`, "bad");
          if (ev.eid === C.mine.eid) sound.thud();
        } else if (ev.t === "goal") {
          flash(stage.hud, ev.eid === C.mine.eid ? "ゴール！" : `囚人${ev.num} ゴール！`, "good");
          if (ev.eid === C.mine.eid) sound.blip(1200);
        }
      }
    },
    mine() {},
    destroy() {
      offTouch();
      stage.destroy();
    },
  };
}
