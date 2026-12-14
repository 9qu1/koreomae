// コレオマエ：はじめの説明ムービー（動画ファイルではなく、画面の部品を動かして見せる・自作）
//   ・8つの場面を字幕つきで自動で進める。押すと次へ・「とばす」で最後へ
//   ・実際の画面に近い形（番号の札・結果の行・店・告発）で見せる（使う場面をそのまま見せる）
//   createMovie({ onDone, doneLabel }) → { el, stop() }
import { h } from "./dom.js?v=c28e625";

const fig = (name, cls = "") => h("div", { class: "mv-fig " + cls }, h("span", { class: "mv-head" }), h("span", { class: "mv-body" }), h("small", null, name));
const tag = (n, cls = "") => h("span", { class: "num-tag " + cls }, `囚人${n}`);
const bubble = (t, cls = "") => h("div", { class: "mv-bubble " + cls }, t);
const line = (...kids) => h("div", { class: "mv-line" }, kids);
const BR = document.createElement("br");
/** 線が描かれていく絵（SVG は名前空間つきで作る） */
export function drawSvg(d, style = "") {
  const NS = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 100 110");
  s.setAttribute("class", "mv-draw");
  if (style) s.setAttribute("style", style);
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  p.setAttribute("pathLength", "1");
  s.append(p);
  return s;
}

export const SCENES = [
  {
    cap: ["みんなは囚人。", BR, "ひとりずつ ", h("b", null, "ひみつの番号"), " をもらう"],
    ms: 6500,
    build: () =>
      h(
        "div",
        { class: "mv-row" },
        ["Aさん", "Bさん", "あなた", "Dさん"].map((n, i) =>
          h("div", { class: "mv-col" }, h("div", { class: "mv-card" + (i === 2 ? " mine" : ""), style: `--d:${0.4 + i * 0.35}s` }, h("span", { class: "mv-card-back" }, "？"), h("span", { class: "mv-card-front" }, i === 2 ? "囚人3" : "？")), fig(n, i === 2 ? "me" : "")),
        ),
      ),
  },
  {
    cap: ["画面には ", h("b", null, "番号だけ"), "。", BR, "声はいつもどおり Discord で"],
    ms: 7000,
    build: () =>
      h(
        "div",
        { class: "mv-split" },
        h(
          "div",
          { class: "mv-phone" },
          h("p", { class: "mv-sub" }, "二択アンケートの結果"),
          line(h("b", null, "右利き"), tag(1), tag(3), tag(4)),
          line(h("b", null, "左利き"), h("span", { class: "mv-pop", style: "--d:.8s" }, tag(2))),
        ),
        h("div", { class: "mv-talk" }, bubble("左利きって Bくんだけじゃん", "l mv-pop d1"), bubble("これお前だろ！", "r big mv-pop d2"), bubble("ちがうし！", "l mv-pop d3")),
      ),
  },
  {
    cap: ["課題の答え・絵・動き方から", BR, h("b", null, "クセ"), " を見ぬく"],
    ms: 6500,
    build: () =>
      h(
        "div",
        { class: "mv-row" },
        [
          [2, "M20 70 L50 30 L80 70 Z M30 70 L30 95 L70 95 L70 70"],
          [4, "M15 60 Q50 10 85 60 M25 60 L25 95 L75 95 L75 60 M45 95 L45 75 L58 75 L58 95"],
        ].map(([n, d], i) =>
          h(
            "div",
            { class: "mv-art" },
            drawSvg(d, `--d:${0.3 + i * 1.2}s`),
            tag(n),
          ),
        ),
        h("div", { class: "mv-glass" }, "🔍"),
      ),
  },
  {
    cap: ["課題をこなすと ", h("b", null, "コイン"), " がたまる"],
    ms: 5000,
    build: () =>
      h(
        "div",
        { class: "mv-coins" },
        Array.from({ length: 4 }, (_, i) => h("span", { class: "mv-coin", style: `--d:${0.3 + i * 0.35}s;--x:${(i - 1.5) * 50}px` }, "🪙")),
        h("div", { class: "mv-purse" }, "🪙 ", h("span", { class: "mv-count" }, h("i", null, "10"), h("i", null, "14"))),
      ),
  },
  {
    cap: [h("b", null, "お買い物"), " は途中2回と最後。", BR, "コインで手がかりを買う"],
    ms: 8000,
    build: () =>
      h(
        "div",
        { class: "mv-split" },
        h("div", { class: "mv-phone" }, h("p", { class: "mv-sub" }, "店"), h("div", { class: "mv-item" }, h("b", null, "名前のヒント"), h("span", null, "🪙4"), h("span", { class: "mv-press" }, "買う")), h("div", { class: "mv-clue mv-pop d2" }, "囚人2の名前に カタカナが入っている", h("small", null, "← あなただけに見える"))),
        h("div", { class: "mv-feed mv-pop d3" }, h("small", null, "みんなの画面"), "囚人3が「名前のヒント」を買った（囚人2）"),
      ),
  },
  {
    cap: ["「", h("b", null, "これお前だろ！"), "」でいつでも告発。", BR, "早いほど大きな点・外れると −2"],
    ms: 6500,
    build: () => h("div", { class: "mv-col center" }, h("span", { class: "mv-accuse" }, "これお前だろ！"), h("div", { class: "mv-feed mv-pop d2" }, "囚人1が「囚人2は Bさん」と告発！"), h("p", { class: "mv-sub mv-pop d3" }, "当たったかどうかは、最後の発表まで出ない")),
  },
  {
    cap: ["最後に判決。", BR, "囚人1は誰？ 2は誰？ → 1人ずつ発表"],
    ms: 7000,
    build: () => h("div", { class: "mv-reveal" }, h("p", null, "囚人2 は……"), h("p", { class: "mv-name" }, "Bさん"), h("p", { class: "mv-sub mv-pop d3" }, "当てた人：Aさん・Dさん")),
  },
  {
    cap: ["点 ＝ ", h("b", null, "当てた数"), " ＋ ", h("b", null, "隠しとおした数"), BR, "ウソはOK・画面共有はダメ（番号がバレる）"],
    ms: 7500,
    build: () =>
      h(
        "ol",
        { class: "mv-score" },
        [
          ["1位", "Aさん", "9点"],
          ["2位", "あなた", "7点"],
          ["3位", "Dさん", "4点"],
        ].map(([r, n, p], i) => h("li", { class: "mv-pop", style: `--d:${0.3 + i * 0.4}s` }, h("b", null, r), h("span", null, n), h("b", null, p))),
      ),
  },
];

export function createMovie({ onDone, doneLabel = "わかった！" } = {}) {
  let i = 0;
  let timer = 0;
  const screen = h("div", { class: "mv-screen" });
  const cap = h("p", { class: "mv-cap" });
  const bars = SCENES.map(() => h("span", null, h("i")));
  const done = h("button", { type: "button", class: "btn primary big", id: "movie-done" }, doneLabel);
  const skip = h("button", { type: "button", class: "btn ghost small" }, "とばす");
  const back = h("button", { type: "button", class: "btn ghost small" }, "◀ もどる");
  const el = h("div", { class: "movie" }, h("div", { class: "mv-bars" }, bars), screen, cap, h("div", { class: "mv-ctrl" }, back, skip), done);
  done.hidden = true;
  const show = k => {
    clearTimeout(timer);
    i = Math.max(0, Math.min(SCENES.length - 1, k));
    const s = SCENES[i];
    screen.textContent = "";
    screen.append(s.build());
    cap.textContent = "";
    cap.append(...s.cap.map(x => (typeof x === "string" ? x : x.cloneNode(true))));
    bars.forEach((b, j) => {
      b.className = j < i ? "past" : j === i ? "now" : "";
      b.style.setProperty("--ms", `${s.ms}ms`);
    });
    const last = i === SCENES.length - 1;
    if (last) done.hidden = false;
    skip.hidden = last;
    if (!last) timer = setTimeout(() => show(i + 1), s.ms);
  };
  screen.addEventListener("click", () => i < SCENES.length - 1 && show(i + 1));
  skip.addEventListener("click", () => show(SCENES.length - 1));
  back.addEventListener("click", () => show(i - 1));
  done.addEventListener("click", () => {
    clearTimeout(timer);
    onDone && onDone(done);
  });
  show(0);
  return { el, stop: () => clearTimeout(timer) };
}
