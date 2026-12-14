// コレオマエ：3D の課題の小さな音（その場で作る音だけ・音の素材は使わない）
//   ・最初にボタンを押したときに鳴らせるようにする（ブラウザの決まり）
//   ・🔇（store の mute）なら鳴らさない
import * as store from "../store.js?v=d5761b7";

let ctx = null;
export const muted = () => store.load("mute", false);
export function setMuted(v) {
  store.save("mute", !!v);
}
export function unlock() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
  } catch {
    ctx = null;
  }
}
const ok = () => ctx && !muted();

function tone(freq, dur, { type = "sine", vol = 0.25, slide = 0 } = {}) {
  if (!ok()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** 心臓の音（vol 0〜1） */
export function beat(vol = 0.5) {
  if (!ok()) return;
  tone(58, 0.16, { vol: 0.5 * vol, slide: -20 });
  setTimeout(() => tone(52, 0.14, { vol: 0.35 * vol, slide: -16 }), 170);
}

/** おどかしの音（ざらざらの音が高くなって落ちる） */
export function scream() {
  if (!ok()) return;
  const t = ctx.currentTime;
  const len = 1.1;
  const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 3;
  bp.frequency.setValueAtTime(700, t);
  bp.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
  bp.frequency.exponentialRampToValueAtTime(400, t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.7, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(g).connect(ctx.destination);
  src.start(t);
  tone(180, 0.6, { type: "sawtooth", vol: 0.22, slide: -120 });
}

export const blip = (f = 880) => tone(f, 0.08, { type: "square", vol: 0.08 });
export const thud = () => tone(140, 0.25, { type: "triangle", vol: 0.3, slide: -80 });
