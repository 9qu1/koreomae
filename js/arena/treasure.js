// 囚人番号X：相棒の宝さがし の 3D 画面
//   ・昼の迷路。A〜F の看板がある。自分には「相棒の宝」だけが見える（自分の宝は見えない）
//   ★宝の場所は C.mine（その人にだけ届く）。みんなに配る位置の知らせには入っていない
import * as THREE from "./three.js?v=865230d";
import { createStage, createActors, buildWalls, addDaylight } from "./stage.js?v=865230d";
import { numbered, ring, chest, label } from "./models.js?v=865230d";
import { countdown, banner, topRight, flash, unlockOnTouch } from "./common.js?v=865230d";
import * as sound from "./sound.js?v=865230d";
import { NUM_COLORS } from "../shared/data.js?v=865230d";
import { h } from "../dom.js?v=865230d";

export function mountTreasure(host, C) {
  const { w, h: H, walls, signs } = C.data;
  const stage = createStage(host, { background: 0xbfe0c4, dist: 3.2, height: 7, onDir: d => C.send(d) });
  const { scene } = stage;
  addDaylight(scene);
  buildWalls(stage, { w, h: H, walls, height: 1.1, color: 0x6f8f5a, floor: 0xd8cfb4 });
  for (const s of signs) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2b }));
    post.position.set(s.x, 0.7, s.y);
    const t = label(s.label, { bg: "#ffd27a", color: "#1a1206", scale: 0.6 });
    t.position.set(s.x, 1.7, s.y);
    scene.add(post, t);
  }
  let see = C.mine.see;
  let box = null;
  const placeChest = () => {
    if (box) scene.remove(box);
    box = null;
    if (!see || see.found) return;
    box = chest();
    const t = label(`囚人${see.num}の宝`, { bg: "#d4a017", color: "#1a1206", scale: 0.6 });
    t.position.y = 1.2;
    box.add(t);
    box.position.set(see.x, 0, see.y);
    scene.add(box);
  };
  placeChest();
  stage.onTick(now => {
    if (box) box.rotation.y = now / 900;
  });
  const actors = createActors(stage, {
    make: row => {
      const m = numbered(row[5], NUM_COLORS[row[5]]);
      if (row[0] === C.mine.eid) m.add(ring());
      return m;
    },
  });
  const info = h("div", { class: "arena-info" });
  stage.hud.append(info);
  const showInfo = () => {
    info.textContent = see ? `囚人${see.num} の宝が見える（${see.found ? "もう見つかった" : "場所を VC で教えよう"}）・あなたの宝は 囚人${C.mine.helper} に見えている` : "宝を探そう";
  };
  showInfo();
  topRight(stage.hud);
  const count = countdown(stage.hud);
  banner(stage.hud, `あなたは 囚人${C.myNum}`, see ? `相棒 囚人${see.num} の宝が見える。自分の宝は見えないので、VC で教えてもらおう（看板 A〜F が目じるし）` : "宝を探そう");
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
      count(f.t);
      for (const ev of f.ev || []) {
        if (ev.t !== "found") continue;
        // 相棒が自分の宝を見つけたら、こちらの画面の宝箱も消す（mine は配り直されないので、知らせで直す）
        if (see && ev.num === see.num && !see.found) {
          see = { ...see, found: true };
          placeChest();
          showInfo();
        }
        if (ev.eid === C.mine.eid) {
          flash(stage.hud, "宝を見つけた！", "good");
          sound.blip(1200);
        } else flash(stage.hud, `囚人${ev.num} が宝を見つけた！`, "good");
      }
    },
    mine(m) {
      if (m.see && (!see || m.see.found !== see.found)) {
        see = m.see;
        placeChest();
        showInfo();
      }
    },
    destroy() {
      offTouch();
      stage.destroy();
    },
  };
}
