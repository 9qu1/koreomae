// 囚人番号X：3D の課題の画面の上に重ねるもの（よーいの数字・役の知らせ・ボタン・音のオンオフ）
import { h } from "../dom.js?v=865230d";
import { START_SEC, TICK_MS } from "../shared/data.js?v=865230d";
import * as sound from "./sound.js?v=865230d";

const START_TICKS = Math.round((START_SEC * 1000) / TICK_MS);

/** はじめの「3・2・1」。frame の t で出す */
export function countdown(hud) {
  const el = h("div", { class: "arena-count" });
  hud.append(el);
  let shownGo = false;
  return t => {
    const left = Math.ceil(((START_TICKS - t) * TICK_MS) / 1000);
    if (left > 0) {
      el.textContent = String(left);
      el.className = "arena-count show";
    } else if (!shownGo && t < START_TICKS + 6) {
      shownGo = true;
      el.textContent = "スタート！";
      el.className = "arena-count show go";
      setTimeout(() => (el.className = "arena-count"), 700);
    } else if (t >= START_TICKS + 6) el.className = "arena-count";
  };
}

/** 役の知らせ（はじめに数秒だけ大きく） */
export function banner(hud, title, sub, cls = "") {
  const el = h("div", { class: "arena-banner " + cls }, h("b", null, title), sub ? h("small", null, sub) : null);
  hud.append(el);
  setTimeout(() => el.classList.add("hide"), 3800);
  return el;
}

/** 右下の大きなボタン（押すと音が鳴らせるようにもなる） */
export function actionButton(hud, label, onPress, cls = "") {
  const b = h("button", { type: "button", class: "arena-act " + cls }, label);
  b.addEventListener("pointerdown", e => {
    e.preventDefault();
    sound.unlock();
    onPress(b);
  });
  hud.append(b);
  return b;
}

/** 右上の小さなボタン群（音・ほか） */
export function topRight(hud) {
  const box = h("div", { class: "arena-tr" });
  const mute = h("button", { type: "button", class: "arena-mini" }, sound.muted() ? "🔇" : "🔊");
  mute.addEventListener("click", () => {
    sound.setMuted(!sound.muted());
    mute.textContent = sound.muted() ? "🔇" : "🔊";
    sound.unlock();
  });
  box.append(mute);
  hud.append(box);
  return box;
}

/** 画面のまんなかに一言（すぐ消える） */
export function flash(hud, text, cls = "") {
  const el = h("div", { class: "arena-flash " + cls }, text);
  hud.append(el);
  setTimeout(() => el.remove(), 1600);
}

/** 捕まったあとの画面（終わるまで出したまま） */
export function caughtOverlay(hud, text) {
  const el = h("div", { class: "arena-caught" }, h("b", null, text), h("small", null, "この課題が終わるまで待ってね"));
  hud.append(el);
  return el;
}

// 押した瞬間に音を鳴らせるようにする（十字ボタン・画面）
export function unlockOnTouch(host) {
  const f = () => sound.unlock();
  host.addEventListener("pointerdown", f, { capture: true });
  window.addEventListener("keydown", f);
  return () => window.removeEventListener("keydown", f);
}
