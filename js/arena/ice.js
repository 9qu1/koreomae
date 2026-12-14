// 囚人番号X：崩れる床 の 3D 画面
//   ・海の上の氷の床。外がわから順にひび割れて（赤くなって）落ちる。人にぶつかると押せる
import * as THREE from "./three.js?v=3013fd2";
import { createStage, createActors, addDaylight } from "./stage.js?v=3013fd2";
import { numbered, ring } from "./models.js?v=3013fd2";
import { countdown, banner, topRight, flash, caughtOverlay, unlockOnTouch } from "./common.js?v=3013fd2";
import * as sound from "./sound.js?v=3013fd2";
import { NUM_COLORS } from "../shared/data.js?v=3013fd2";

export function mountIce(host, C) {
  const { w, h: H } = C.data;
  const stage = createStage(host, { background: 0x9fd0f0, dist: 6.5, height: 8.5, onDir: d => C.send(d) });
  const { scene } = stage;
  addDaylight(scene, { sky: 0xe8f6ff, ground: 0x2a6f9e });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(w + 40, H + 40), new THREE.MeshLambertMaterial({ color: 0x2a7fb8 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((w - 1) / 2, -0.6, (H - 1) / 2);
  scene.add(sea);
  const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.96, 0.3, 0.96), new THREE.MeshLambertMaterial({ color: 0xffffff }), w * H);
  const m4 = new THREE.Matrix4();
  const ice = new THREE.Color(0xdff4ff);
  const crack = new THREE.Color(0xff8a80);
  for (let i = 0; i < w * H; i++) {
    tiles.setMatrixAt(i, m4.makeTranslation(i % w, -0.15, Math.floor(i / w)));
    tiles.setColorAt(i, ice);
  }
  scene.add(tiles);
  let floor = "";
  const actors = createActors(stage, {
    make: row => {
      const m = numbered(row[5], NUM_COLORS[row[5]]);
      if (row[0] === C.mine.eid) m.add(ring());
      return m;
    },
  });
  topRight(stage.hud);
  const count = countdown(stage.hud);
  banner(stage.hud, `あなたは 囚人${C.myNum}`, "赤くなった氷はすぐ落ちる。人にぶつかると押せるよ");
  const offTouch = unlockOnTouch(host);
  let first = true;
  let out = null;
  let shake = 0;
  stage.onTick(now => {
    // ひびの入った氷はふるえる
    if (!floor) return;
    shake = now;
    for (let i = 0; i < floor.length; i++) {
      if (floor[i] !== "2") continue;
      m4.makeTranslation((i % w) + Math.sin(now / 40 + i) * 0.04, -0.15, Math.floor(i / w));
      tiles.setMatrixAt(i, m4);
    }
    tiles.instanceMatrix.needsUpdate = true;
  });
  return {
    frame(f) {
      if (f.fl && f.fl !== floor) {
        for (let i = 0; i < f.fl.length; i++) {
          if (f.fl[i] === floor[i]) continue;
          if (f.fl[i] === "0") tiles.setMatrixAt(i, m4.makeScale(0.001, 0.001, 0.001));
          else {
            tiles.setMatrixAt(i, m4.makeTranslation(i % w, -0.15, Math.floor(i / w)));
            tiles.setColorAt(i, f.fl[i] === "2" ? crack : ice);
          }
        }
        floor = f.fl;
        tiles.instanceMatrix.needsUpdate = true;
        if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
      }
      actors.apply(f.e);
      const me = f.e.find(r => r[0] === C.mine.eid);
      if (first && me) {
        stage.follow(() => actors.pos(C.mine.eid), true);
        stage.faceYaw(me[3]);
        first = false;
      }
      count(f.t);
      for (const ev of f.ev || []) {
        if (ev.t === "fell") {
          if (ev.eid === C.mine.eid) {
            out = out || caughtOverlay(stage.hud, "落ちた…");
            sound.thud();
          } else flash(stage.hud, `囚人${ev.num} が落ちた！`, "bad");
        }
      }
      void shake;
    },
    mine(m) {
      if (m.fell && !out) out = caughtOverlay(stage.hud, "落ちた…");
    },
    destroy() {
      offTouch();
      stage.destroy();
    },
  };
}
