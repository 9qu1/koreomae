// コレオマエ：陣取りの 3D 画面
//   床のマスを番号の色で塗る（線は薄い色）。右上に全体の小さな地図。人の色と背中の番号＝囚人番号
import * as THREE from "./three.js?v=d5761b7";
import { createStage, createActors, addDaylight } from "./stage.js?v=d5761b7";
import { prisoner, ring, label } from "./models.js?v=d5761b7";
import { countdown, banner, topRight, unlockOnTouch } from "./common.js?v=d5761b7";
import { NUM_COLORS } from "../shared/data.js?v=d5761b7";
import { h } from "../dom.js?v=d5761b7";

const EMPTY = new THREE.Color(0x3a3d47);
const EMPTY2 = new THREE.Color(0x343741);

export function mountPaint(host, C) {
  const { w, h: H } = C.data;
  const stage = createStage(host, { background: 0x1d2029, dist: 7.5, height: 9, onDir: d => C.send(d) });
  const { scene } = stage;
  addDaylight(scene, { sun: 1.3 });
  const owner = new Uint8Array(w * H);
  const trail = new Uint8Array(w * H);
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.94, 0.14, 0.94), new THREE.MeshLambertMaterial({ color: 0xffffff }), w * H);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const colors = NUM_COLORS.map(c => new THREE.Color(c));
  const light = NUM_COLORS.map(c => new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.55));
  for (let i = 0; i < w * H; i++) {
    tiles.setMatrixAt(i, m4.makeTranslation(i % w, -0.07, Math.floor(i / w)));
    tiles.setColorAt(i, (i % w) % 2 === Math.floor(i / w) % 2 ? EMPTY : EMPTY2);
  }
  scene.add(tiles);
  // まわりの低い塀
  const fence = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 0.4, H + 1), new THREE.MeshLambertMaterial({ color: 0x23262e }));
  fence.position.set((w - 1) / 2, -0.25, (H - 1) / 2);
  scene.add(fence);
  const paintCell = i => {
    const t = trail[i];
    const o = owner[i];
    if (t) col.copy(light[t]);
    else if (o) col.copy(colors[o]);
    else col.copy((i % w) % 2 === Math.floor(i / w) % 2 ? EMPTY : EMPTY2);
    tiles.setColorAt(i, col);
  };

  // 右上の小さな地図
  const mini = h("canvas", { class: "arena-mini-map", width: w * 4, height: H * 4 });
  const mctx = mini.getContext("2d");
  const drawMini = () => {
    for (let i = 0; i < w * H; i++) {
      const t = trail[i];
      const o = owner[i];
      mctx.fillStyle = t ? `#${light[t].getHexString()}` : o ? NUM_COLORS[o] : "#2b2e37";
      mctx.fillRect((i % w) * 4, Math.floor(i / w) * 4, 4, 4);
    }
    for (const a of actors.map.values()) {
      mctx.fillStyle = a.eid === C.mine.eid ? "#ffffff" : "#000000";
      mctx.fillRect(a.to[0] * 4 - 1, a.to[1] * 4 - 1, 6, 6);
    }
  };
  const tr = topRight(stage.hud);
  tr.prepend(mini);
  const share = h("div", { class: "arena-info" });
  stage.hud.append(share);

  const actors = createActors(stage, {
    make: row => {
      const g = prisoner({ color: NUM_COLORS[row[5]], num: row[5] });
      const tag = label(`囚人${row[5]}`, { bg: NUM_COLORS[row[5]], color: "#111" });
      tag.position.y = 1.75;
      g.add(tag);
      if (row[0] === C.mine.eid) g.add(ring());
      return g;
    },
  });
  stage.follow(() => actors.pos(C.mine.eid));
  const count = countdown(stage.hud);
  banner(stage.hud, `あなたは 囚人${C.myNum}`, "自分の色の陣地から出て線を引き、戻ってくると囲んだ中が塗れる");
  const offTouch = unlockOnTouch(host);
  let first = true;
  let miniDirty = true;

  return {
    frame(f) {
      if (f.o) {
        for (let i = 0; i < w * H; i++) {
          owner[i] = f.o.charCodeAt(i) - 48;
          trail[i] = f.tr.charCodeAt(i) - 48;
          paintCell(i);
        }
        tiles.instanceColor.needsUpdate = true;
        miniDirty = true;
      }
      if (f.d) {
        for (let k = 0; k < f.d.length; k += 3) {
          owner[f.d[k]] = f.d[k + 1];
          trail[f.d[k]] = f.d[k + 2];
          paintCell(f.d[k]);
        }
        tiles.instanceColor.needsUpdate = true;
        miniDirty = true;
      }
      actors.apply(f.e);
      if (first) {
        const me = f.e.find(r => r[0] === C.mine.eid);
        if (me) {
          stage.follow(() => actors.pos(C.mine.eid), true);
          // まんなかのほうを向いて始める
          const dx = (w - 1) / 2 - me[1];
          const dz = (H - 1) / 2 - me[2];
          stage.faceYaw(Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz > 0 ? 1 : 3);
          first = false;
        }
      }
      count(f.t);
      if (miniDirty) {
        drawMini();
        miniDirty = false;
        let mine = 0;
        for (let i = 0; i < w * H; i++) if (owner[i] === C.myNum) mine++;
        share.textContent = `あなたの陣地 ${Math.round((mine / (w * H)) * 1000) / 10}%`;
      }
    },
    mine() {},
    destroy() {
      offTouch();
      stage.destroy();
    },
  };
}
