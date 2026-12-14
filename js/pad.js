// コレオマエ：絵と手書きの板（描く・見せる・書き順の再生）
//   ・座標は 0〜1000 の整数にそろえて送る（画面の大きさがちがっても同じ絵になる）
//   ・線は自動でなめらかに（点を間引いて、少しならす）・太めの筆 → マウスと指の差を小さくする
//   ・描くときも見せるときも同じ描き方（drawArt）を使う
import { h } from "./dom.js?v=c28e625";
import { ART_COLORS, ART_MAX_POINTS, ART_SIZE } from "./shared/data.js?v=c28e625";

const MIN_STEP = 7; // これより近い点は捨てる（0〜1000 の目盛りで）
const EASE = 0.45; // ならし（0 で無し・1 で動かない）

/** strokes を canvas に描く。upto は「何点目まで」（書き順の再生用） */
export function drawArt(canvas, art, { upto = Infinity, width = 14 } = {}) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const k = W / ART_SIZE;
  ctx.fillStyle = "#fbf8f1";
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, width * k);
  let left = upto;
  for (const st of art?.s || []) {
    if (left <= 0) break;
    const n = Math.min(st.p.length / 2, left);
    left -= n;
    ctx.strokeStyle = ART_COLORS[st.c] || ART_COLORS[0];
    ctx.fillStyle = ctx.strokeStyle;
    const P = i => [st.p[i * 2] * k, st.p[i * 2 + 1] * k];
    if (n === 1) {
      const [x, y] = P(0);
      ctx.beginPath();
      ctx.arc(x, y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    let [x0, y0] = P(0);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < n - 1; i++) {
      const [x1, y1] = P(i);
      const [x2, y2] = P(i + 1);
      ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
    }
    const [xl, yl] = P(n - 1);
    ctx.lineTo(xl, yl);
    ctx.stroke();
  }
  ctx.fillStyle = "#fbf8f1";
}

export const pointCount = art => (art?.s || []).reduce((a, st) => a + st.p.length / 2, 0);

/** 書き順の再生（約 dur ミリ秒）。止める関数を返す */
export function replay(canvas, art, { dur = 2600, width } = {}) {
  const total = pointCount(art);
  const t0 = performance.now();
  let raf = 0;
  const step = t => {
    const f = Math.min(1, (t - t0) / dur);
    drawArt(canvas, art, { upto: Math.max(1, Math.round(total * f)), width });
    if (f < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** 見せる用の小さな canvas */
export function artCanvas(art, px = 320, width) {
  const c = h("canvas", { class: "art", width: px, height: px });
  drawArt(c, art, { width });
  return c;
}

/** 描く板。{ el, getArt(), isEmpty(), lock() } を返す */
export function createPad({ width = 14, colors = true } = {}) {
  const art = { s: [] };
  let color = 0;
  let cur = null;
  let last = null;
  let locked = false;
  const canvas = h("canvas", { class: "pad-canvas", width: 720, height: 720 });
  const info = h("span", { class: "pad-info" }, "");
  const redraw = () => drawArt(canvas, art, { width });
  const total = () => pointCount(art);
  const toUnit = e => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * ART_SIZE, ((e.clientY - r.top) / r.height) * ART_SIZE];
  };
  const push = (x, y) => {
    if (total() >= ART_MAX_POINTS) {
      info.textContent = "これ以上は描けません";
      return;
    }
    cur.p.push(Math.round(Math.max(0, Math.min(ART_SIZE, x))), Math.round(Math.max(0, Math.min(ART_SIZE, y))));
  };
  canvas.addEventListener("pointerdown", e => {
    if (locked) return;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    const [x, y] = toUnit(e);
    cur = { c: color, p: [] };
    art.s.push(cur);
    last = [x, y];
    push(x, y);
    redraw();
  });
  canvas.addEventListener("pointermove", e => {
    if (!cur || locked) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const [x, y] = toUnit(ev);
      // ならす: 前の点に少し寄せる（マウスのがたつきを消す）
      const sx = last[0] + (x - last[0]) * (1 - EASE);
      const sy = last[1] + (y - last[1]) * (1 - EASE);
      if (Math.hypot(sx - last[0], sy - last[1]) < MIN_STEP) continue;
      last = [sx, sy];
      push(sx, sy);
    }
    redraw();
  });
  const end = e => {
    if (!cur) return;
    if (e && last) {
      const [x, y] = toUnit(e);
      if (Math.hypot(x - last[0], y - last[1]) >= MIN_STEP / 2 && cur.p.length >= 2) push(x, y);
    }
    if (!cur.p.length) art.s.pop();
    cur = null;
    redraw();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", () => end(null));
  canvas.addEventListener("lostpointercapture", () => end(null));

  const colorBtns = ART_COLORS.map((c, i) =>
    h("button", {
      type: "button",
      class: "pad-color" + (i === 0 ? " on" : ""),
      style: `--c:${c}`,
      "aria-label": ["黒", "赤", "青", "緑"][i] || "色",
      onclick: () => {
        color = i;
        colorBtns.forEach((b, j) => b.classList.toggle("on", j === i));
      },
    }),
  );
  const tools = h(
    "div",
    { class: "pad-tools" },
    colors ? colorBtns : null,
    h("button", { type: "button", class: "btn small", onclick: () => !locked && (art.s.pop(), redraw(), (info.textContent = "")) }, "1つもどす"),
    h("button", { type: "button", class: "btn small", onclick: () => !locked && ((art.s.length = 0), redraw(), (info.textContent = "")) }, "全部消す"),
    info,
  );
  redraw();
  return {
    el: h("div", { class: "pad" }, canvas, tools),
    canvas,
    getArt: () => ({ s: art.s.map(st => ({ c: st.c, p: [...st.p] })) }),
    isEmpty: () => art.s.length === 0,
    lock(v = true) {
      locked = v;
      tools.classList.toggle("locked", v);
    },
  };
}
