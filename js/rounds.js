// 囚人番号X：課題（ラウンド）ごとの画面 — 入力（input）と結果（result）
//   C（app.js が渡す）: { m: 試合の view, me, round, nameOf(id), others: 自分以外の人, nums, myNum,
//                        submit(input, { onFail }), arts(idx) → Promise<{num: 絵}>, openModal(el), toast(msg) }
//   ★結果は番号だけで出す（名前で出るのは「一番〇〇な人」の投票の相手だけ）
import { h, toast } from "./dom.js?v=865230d";
import { createPad, artCanvas, drawArt, replay } from "./pad.js?v=865230d";
import { QBOX_MAX, TOWER_MAX, NUM_COLORS, BLEND_SPOTS, ODD_HINT_MAX, LIE_MAX, LETTER_MAX, LETTER_COUNT } from "./shared/data.js?v=865230d";

// 3D の課題は、その課題になったときだけ読み込む（three.js が大きいので）
// ★後から読み込む部品にも、このファイルと同じ版の印（?v=）を付ける（GitHub Pages が古い部品を返して版が混ざらないように）
const VQ = new URL(import.meta.url).search;
const ARENA = {
  paint: ["./arena/paint.js", "mountPaint"],
  dark: ["./arena/dark.js", "mountDark"],
  blend: ["./arena/blend.js", "mountBlend"],
  redlight: ["./arena/redlight.js", "mountRedlight"],
  zombie: ["./arena/zombie.js", "mountZombie"],
  mud: ["./arena/mud.js", "mountMud"],
  ice: ["./arena/ice.js", "mountIce"],
  treasure: ["./arena/treasure.js", "mountTreasure"],
};
function arenaInput(C, id) {
  const wrap = h("div", { class: "arena-wrap" }, h("p", { class: "arena-loading" }, "3D を読み込み中…"));
  const [file, fn] = ARENA[id];
  import(file + VQ).then(
    mod => {
      if (!wrap.isConnected) return; // 読み込んでいるあいだに終わった
      wrap.textContent = "";
      const view = mod[fn](wrap, { data: C.round.data, mine: C.round.mine, myNum: C.myNum, send: C.move, act: C.act });
      C.onArena(view);
      C.fullFrame().then(f => f && view.frame(f));
    },
    e => {
      wrap.textContent = "3D を読み込めませんでした。ページを開き直してね";
      console.error(e);
    },
  );
  return wrap;
}
const sec = s => `${s}秒`;

const numTag = n => h("span", { class: "num-tag" + (n === 0 ? " cpu" : "") }, n === 0 ? "コンピュータ" : `囚人${n}`);
const numList = nums => (nums.length ? h("span", { class: "num-list" }, nums.map(numTag)) : h("span", { class: "muted" }, "なし"));
const gain = (res, n) => {
  const g = res.gains?.[n];
  return g ? h("span", { class: "gain " + (g > 0 ? "up" : "down") }, (g > 0 ? "+" : "") + g) : null;
};

/** 「出す」ボタン（押したら固めて、断られたら戻す） */
function sendBtn(C, label, get) {
  const b = h("button", { type: "button", class: "btn primary big send" }, label);
  b.addEventListener("click", () => {
    let input;
    try {
      input = get();
    } catch (e) {
      return toast(String(e.message || e));
    }
    b.disabled = true;
    b.textContent = "送っています…";
    C.submit(input, {
      onFail: () => {
        b.disabled = false;
        b.textContent = label;
      },
    });
  });
  return b;
}

/** えらぶボタンの列（1つだけ選ぶ）。get() で選んだ値 */
function choices(items, { cls = "", onPick } = {}) {
  let val = null;
  const btns = items.map(it =>
    h(
      "button",
      {
        type: "button",
        class: "choice " + cls,
        onclick: () => {
          val = it.value;
          btns.forEach(b => b.classList.toggle("on", b === btnOf(it)));
          onPick && onPick(it.value);
        },
      },
      it.label,
    ),
  );
  const btnOf = it => btns[items.indexOf(it)];
  return { el: h("div", { class: "choices " + cls }, btns), get: () => val };
}

const need = (v, msg) => {
  if (v === null || v === undefined || v === "") throw new Error(msg);
  return v;
};

/** 番号ごとに1つ選ぶ欄（当てる段で使う） */
function pickPer(nums, options, { label }) {
  const sels = nums.map(n => {
    const s = h("select", { class: "sel" }, h("option", { value: "" }, "— えらぶ —"), options.map(o => h("option", { value: o.value }, o.label)));
    return { n, s };
  });
  return {
    el: h(
      "div",
      { class: "stack" },
      sels.map(x => h("label", { class: "judge-row" }, h("span", { class: "num-tag" }, `囚人${x.n}`), x.s)),
    ),
    get: () =>
      Object.fromEntries(
        sels.map(x => {
          if (!x.s.value) throw new Error(label);
          return [x.n, x.s.value];
        }),
      ),
    sels,
  };
}

export const ROUNDS = {
  portrait: {
    input(C) {
      if (C.round.step === "draw") return padInput(C, { prompt: `「${C.round.mine.target}」さんの似顔絵を描いてね（ひみつ）`, colors: true, width: 12, label: "描けた！" });
      // 当てる段: 番号つきの絵を見て、だれを描いたかを選ぶ
      const nums = C.round.mine.drawn || [];
      const opts = C.m.players.map(p => ({ value: p.id, label: p.id === C.you ? `${p.name}（自分）` : p.name }));
      const pp = pickPer(nums, opts, { label: "全部の絵に、だれかを選んでね" });
      const box = h("div", { class: "gallery" });
      C.arts(C.round.idx).then(arts => nums.forEach(n => arts[n] && box.append(h("div", { class: "art-card" }, artCanvas(arts[n], 360, 12), h("span", { class: "art-label" }, numTag(n))))));
      return h("div", { class: "stack" }, h("p", { class: "prompt" }, "それぞれ、だれの似顔絵？"), box, pp.el, sendBtn(C, "これで答える", () => ({ g: pp.get() })));
    },
    result(C, res, idx) {
      return h(
        "div",
        { class: "stack" },
        gallery(C, res, idx, { width: 12 }),
        h("div", { class: "res-card" }, res.rows.map(r => h("div", { class: "line" }, numTag(r.num), " が描いたのは ", h("b", null, C.nameOf(r.target)), h("span", { class: "muted small" }, ` 当てた ${r.hits}人`), gain(res, r.num)))),
      );
    },
  },
  oddword: {
    input(C) {
      if (C.round.step === "hint") {
        const inp = h("input", { class: "text", maxlength: ODD_HINT_MAX, placeholder: "お題についての一言" });
        return h("div", { class: "stack" }, h("p", { class: "prompt" }, "あなたのお題は ", h("b", { class: "odd-word" }, C.round.mine.word)), h("p", { class: "center small muted" }, "1つの番号だけ、少しちがうお題です（あなたかも？）。お題そのものは書かないでね"), inp, sendBtn(C, "この一言で出す", () => ({ text: need(inp.value.trim(), "一言を書いてね") })));
      }
      const hints = C.round.data.hints || [];
      const pick = choices(
        hints.filter(x => x.num !== C.myNum).map(x => ({ label: `囚人${x.num}`, value: x.num })),
        { cls: "nums" },
      );
      return h(
        "div",
        { class: "stack" },
        h("div", { class: "res-card" }, hints.map(x => h("div", { class: "line" }, numTag(x.num), h("b", null, ` ${x.text || "（なし）"}`)))),
        h("p", { class: "prompt" }, "お題がちがうのは だれ？"),
        pick.el,
        sendBtn(C, "この番号に入れる", () => ({ num: need(pick.get(), "番号を選んでね") })),
      );
    },
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, "ちがうお題は ", numTag(res.odd), res.caught ? " 見つかった！" : " 見つからなかった！"),
        h("p", { class: "center" }, `みんなは「${res.major}」・ちがう番号は「${res.minor}」`),
        h("div", { class: "res-card" }, res.hints.map(x => h("div", { class: "line" + (x.num === res.odd ? " lose" : "") }, numTag(x.num), h("b", null, ` ${x.text}`), h("span", { class: "muted small" }, ` 票 ${res.tally[x.num] || 0}`), gain(res, x.num)))),
      );
    },
  },
  twolie: {
    input(C) {
      if (C.round.step === "write") {
        const ins = [0, 1, 2].map(i => h("input", { class: "text", maxlength: LIE_MAX, placeholder: `自分のこと ${i + 1}` }));
        const lie = choices(
          [0, 1, 2].map(i => ({ label: `${i + 1}がウソ`, value: i })),
          { cls: "nums" },
        );
        return h("div", { class: "stack" }, h("p", { class: "prompt" }, "本当2つ・ウソ1つ"), ins, lie.el, sendBtn(C, "これで出す", () => ({ s: ins.map(x => need(x.value.trim(), "3つとも書いてね")), lie: need(lie.get(), "どれがウソか選んでね") })));
      }
      const cards = C.round.mine.cards || [];
      const picks = cards.map(c => {
        const ch = choices(
          c.s.map((t, i) => ({ label: `${i + 1}. ${t}`, value: i })),
          { cls: "lie" },
        );
        return { c, ch };
      });
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, "それぞれのウソはどれ？"),
        picks.map(x => h("div", { class: "res-card" }, numTag(x.c.num), x.ch.el)),
        sendBtn(C, "これで答える", () => ({ g: Object.fromEntries(picks.map(x => [x.c.num, need(x.ch.get(), "全部の番号のウソを選んでね")])) })),
      );
    },
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        res.rows.map(r => h("div", { class: "res-card" }, h("div", { class: "line" }, numTag(r.num), h("span", { class: "muted small" }, ` 当てた ${r.hits}人・だまされた ${r.fooled}人`), gain(res, r.num)), r.s.map((t, i) => h("p", { class: "lie-line" + (i === r.lie ? " is-lie" : "") }, i === r.lie ? "ウソ " : "本当 ", t)))),
      );
    },
  },
  letters: {
    input(C) {
      if (C.round.step === "write") {
        const rows = Array.from({ length: LETTER_COUNT }, () => {
          const to = choices(
            C.nums.filter(n => n !== C.myNum).map(n => ({ label: `囚人${n}`, value: n })),
            { cls: "nums" },
          );
          const ta = h("textarea", { class: "text", maxlength: LETTER_MAX, rows: 2, placeholder: "手紙（書かなければ送らない）" });
          return { to, ta };
        });
        return h(
          "div",
          { class: "stack" },
          h("p", { class: "prompt" }, "匿名の手紙を3通まで"),
          h("p", { class: "center small muted" }, "相手には、あなたの番号だけが出ます。中身は相手とあなただけ"),
          rows.map((r, i) => h("div", { class: "res-card" }, h("p", { class: "sub" }, `${i + 1}通目`), r.to.el, r.ta)),
          sendBtn(C, "送る", () => {
            const letters = [];
            for (const r of rows) {
              const text = r.ta.value.trim();
              if (!text) continue;
              letters.push({ to: need(r.to.get(), "送り先の番号を選んでね"), text });
            }
            return { letters };
          }),
        );
      }
      const inbox = C.round.mine.inbox || [];
      const tas = inbox.map(() => h("textarea", { class: "text", maxlength: LETTER_MAX, rows: 2, placeholder: "返事（書かなくてもいい）" }));
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, inbox.length ? `手紙が ${inbox.length}通 届いた` : "手紙は届かなかった…"),
        inbox.map((x, i) => h("div", { class: "res-card" }, h("p", { class: "sub" }, `囚人${x.from}から`), h("p", { class: "q" }, x.text), tas[i])),
        sendBtn(C, inbox.length ? "返事を送る" : "OK", () => ({ replies: Object.fromEntries(inbox.map((x, i) => [x.id, tas[i].value.trim()]).filter(([, t]) => t)) })),
      );
    },
    result(C, res, idx) {
      const mine = (C.me.mail || []).filter(x => x.at === `${idx + 1}回目`);
      return h(
        "div",
        { class: "stack" },
        h("div", { class: "res-card" }, h("p", { class: "sub" }, "だれがだれに送った？（中身は2人だけ）"), res.rows.length ? res.rows.map(r => h("div", { class: "line" }, numTag(r.from), " → ", numTag(r.to), r.replied ? h("span", { class: "badge" }, "返事あり") : null)) : h("p", { class: "muted" }, "だれも送らなかった")),
        mine.length ? h("div", { class: "res-card" }, h("p", { class: "sub" }, "あなたの手紙（メモにも残る）"), mine.map(mailLine)) : null,
      );
    },
  },
  map: {
    input(C) {
      const { ax, ay } = C.round.data;
      let pt = null;
      const dot = h("span", { class: "map-dot mine" }, String(C.myNum));
      dot.hidden = true;
      const board = mapBoard(ax, ay, [dot]);
      board.addEventListener("pointerdown", e => {
        const r = board.getBoundingClientRect();
        pt = { x: Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100), y: Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * 100) };
        dot.hidden = false;
        dot.style.left = `${pt.x}%`;
        dot.style.top = `${pt.y}%`;
      });
      return h("div", { class: "stack" }, h("p", { class: "prompt" }, "あなたはどのへん？ 地図を押してね"), board, sendBtn(C, "ここに置く", () => need(pt, "地図を押してね")));
    },
    result(C, res) {
      const dots = res.rows.filter(r => r.done).map(r => {
        const d = h("span", { class: "map-dot" + (r.num === C.myNum ? " mine" : "") }, String(r.num));
        d.style.left = `${r.x}%`;
        d.style.top = `${r.y}%`;
        return d;
      });
      return h("div", { class: "stack" }, mapBoard(res.ax, res.ay, dots), notDone(res.rows));
    },
  },
  redlight: {
    input: C => arenaInput(C, "redlight"),
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, res.order.length ? "ゴールした順" : "だれもゴールできなかった"),
        res.order.length ? h("div", { class: "res-card" }, res.order.map((n, k) => h("div", { class: "line" }, h("b", null, `${k + 1}位 `), numTag(n), gain(res, n)))) : null,
        h("div", { class: "res-card" }, h("p", { class: "sub" }, "どこまで進んだ？"), res.rows.map(r => h("div", { class: "bar-row" }, h("span", { class: "bar-name" }, numTag(r.num)), h("span", { class: "vbar", style: `--w:${r.pct}%` }), h("b", null, `${r.pct}%`), r.busted ? h("span", { class: "badge bad" }, `戻された${r.busted}回`) : null))),
      );
    },
  },
  zombie: {
    input: C => arenaInput(C, "zombie"),
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, "はじめのゾンビは ", numList(res.first)),
        h("div", { class: "res-card" }, h("p", { class: "sub" }, "ゾンビになった順"), res.infected.length ? res.infected.map(x => h("div", { class: "line" }, numTag(x.num), h("span", { class: "muted small" }, ` ${sec(x.at)}・囚人${x.by}に`), gain(res, x.num))) : h("p", { class: "muted" }, "だれもゾンビにならなかった")),
        h("div", { class: "res-card" }, h("p", { class: "sub" }, "最後まで人間"), numList(res.survived)),
        res.bites.length ? h("div", { class: "res-card" }, h("p", { class: "sub" }, "仲間にした数"), res.bites.map(b => h("div", { class: "line" }, numTag(b.num), h("b", null, ` ${b.n}人`), gain(res, b.num)))) : null,
      );
    },
  },
  mud: {
    input: C => arenaInput(C, "mud"),
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, res.max ? `一番当てたのは ${res.max}回` : "だれも当てられなかった"),
        h(
          "div",
          { class: "res-card" },
          res.rows.map(r =>
            h(
              "div",
              { class: "line" + (res.max && r.hits === res.max ? " win" : "") },
              numTag(r.num),
              h("b", null, ` 当てた ${r.hits}・当たった ${r.got}`),
              Object.keys(r.by).length ? h("span", { class: "muted small" }, " （" + Object.entries(r.by).map(([n, k]) => `囚人${n}に${k}`).join("・") + "）") : null,
              gain(res, r.num),
            ),
          ),
        ),
      );
    },
  },
  ice: {
    input: C => arenaInput(C, "ice"),
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, res.alive.length ? "最後まで残った: " : "全員落ちた！", res.alive.length ? numList(res.alive) : null),
        h("div", { class: "res-card" }, h("p", { class: "sub" }, "落ちた順"), res.fell.length ? res.fell.map(f => h("div", { class: "line" }, numTag(f.num), h("span", { class: "muted small" }, ` ${sec(f.at)}`), gain(res, f.num))) : h("p", { class: "muted" }, "だれも落ちなかった")),
        res.alive.length ? h("div", { class: "res-card" }, res.alive.map(n => h("div", { class: "line win" }, numTag(n), h("b", null, " 生き残り"), gain(res, n)))) : null,
      );
    },
  },
  treasure: {
    input: C => arenaInput(C, "treasure"),
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, `宝を見つけたのは ${res.rows.filter(r => r.found).length}人`),
        h("div", { class: "res-card" }, res.rows.map(r => h("div", { class: "line" + (r.found ? " win" : "") }, numTag(r.num), h("b", null, r.found ? ` ${sec(r.at)}で見つけた` : " 見つからなかった"), r.helper ? h("span", { class: "muted small" }, ` 相棒 囚人${r.helper}`) : null, gain(res, r.num)))),
      );
    },
  },

  paint: {
    input: C => arenaInput(C, "paint"),
    result(C, res) {
      const S = 6;
      const cv = h("canvas", { class: "paint-map", width: res.w * S, height: res.h * S });
      const x = cv.getContext("2d");
      for (let i = 0; i < res.map.length; i++) {
        const o = res.map.charCodeAt(i) - 48;
        x.fillStyle = o ? NUM_COLORS[o] : "#2b2e37";
        x.fillRect((i % res.w) * S, Math.floor(i / res.w) * S, S, S);
      }
      const max = Math.max(1, ...res.rows.map(r => r.cells));
      return h(
        "div",
        { class: "stack" },
        cv,
        h(
          "div",
          { class: "res-card" },
          res.rows.map(r => h("div", { class: "bar-row" }, h("span", { class: "bar-name" }, numTag(r.num)), h("span", { class: "vbar", style: `--w:${(r.cells / max) * 100}%;--c:${NUM_COLORS[r.num]}` }), h("b", null, `${r.share}%`), gain(res, r.num))),
        ),
      );
    },
  },
  dark: {
    input: C => arenaInput(C, "dark"),
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg bad" }, "鬼は ", numList(res.oni.map(o => o.num))),
        h(
          "div",
          { class: "res-card" },
          h("p", { class: "sub" }, "捕まった順"),
          res.caught.length ? res.caught.map(c => h("div", { class: "line" }, numTag(c.num), h("span", { class: "muted" }, ` ${sec(c.at)}で捕まった`))) : h("p", { class: "muted" }, "だれも捕まらなかった！"),
        ),
        h("div", { class: "res-card" }, h("p", { class: "sub" }, "逃げ切った"), numList(res.survived)),
        h("div", { class: "res-card" }, [...res.oni.map(o => o.num), ...res.survived].map(n => (res.gains?.[n] ? h("div", { class: "line" }, numTag(n), gain(res, n)) : null))),
      );
    },
  },
  blend: {
    input: C => arenaInput(C, "blend"),
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, "看守は ", numList(res.oni.map(o => o.num))),
        h("div", { class: "res-card" }, res.oni.map(o => h("div", { class: "line" }, numTag(o.num), ` 捕まえた ${o.catches}人・まちがえた ${o.wrong}回`, gain(res, o.num)))),
        h(
          "div",
          { class: "res-card" },
          h("p", { class: "sub" }, "囚人"),
          res.tasks.map(t => h("div", { class: "line" + (t.caught ? " lose" : "") }, numTag(t.num), h("b", null, ` 作業 ${Math.min(3, t.n)}つ`), t.caught ? h("span", { class: "badge bad" }, "捕まった") : h("span", { class: "badge" }, "逃げ切った"), gain(res, t.num))),
        ),
        h("p", { class: "muted small" }, `作業場所: ${BLEND_SPOTS.join("・")}`),
      );
    },
  },

  survey: {
    input(C) {
      const rows = C.round.data.pairs.map(([a, b]) => choices([{ label: a, value: 0 }, { label: b, value: 1 }], { cls: "two" }));
      return h(
        "div",
        { class: "stack" },
        rows.map((r, i) => h("div", { class: "survey-row" }, h("span", { class: "q-no" }, `${i + 1}`), r.el)),
        sendBtn(C, "これで出す", () => ({ a: rows.map(r => need(r.get(), "全部に答えてね")) })),
      );
    },
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        res.pairs.map(([a, b], i) => {
          const by = c => res.rows.filter(r => r.a && r.a[i] === c).map(r => r.num);
          return h("div", { class: "res-card" }, h("div", { class: "res-pair" }, h("div", null, h("b", null, a), numList(by(0))), h("div", null, h("b", null, b), numList(by(1)))));
        }),
        notDone(res.rows),
      );
    },
  },

  draw: {
    input: C => padInput(C, { prompt: `お題：${C.round.data.prompt}`, colors: true, width: 12, label: "描けた！" }),
    result: (C, res, idx) => gallery(C, res, idx, { width: 12 }),
  },

  write: {
    input: C => padInput(C, { prompt: `「${C.round.data.prompt}」と書いてね`, colors: false, width: 18, label: "書けた！", big: C.round.data.prompt }),
    result: (C, res, idx) => gallery(C, res, idx, { width: 18, autoplay: true }),
  },

  vote: {
    input(C) {
      // 自分にも入れられる（12/15 ユーザー）。並びは自分もふくめた全員
      const pick = choices(
        C.m.players.map(p => ({ label: p.id === C.you ? `${p.name}（自分）` : p.name, value: p.id })),
        { cls: "names" },
      );
      return h("div", { class: "stack" }, h("p", { class: "prompt" }, C.round.data.prompt), h("p", { class: "center small muted" }, "自分に入れてもOK。結果は1位だけ出ます"), pick.el, sendBtn(C, "この人に入れる", () => ({ id: need(pick.get(), "投票する人を選んでね") })));
    },
    result(C, res) {
      // 1位だけ（12/15 ユーザー「1位だけ見えるようにして」）。前の版の記録（totals つき）も同じ形で出す
      const top = res.top || [];
      const votes = res.topVotes ?? Math.max(0, ...(res.totals || []).map(t => t.votes));
      const winners = res.totals ? (res.rows || []).filter(r => r.to && top.includes(r.to)) : res.rows || [];
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, res.prompt),
        h(
          "div",
          { class: "res-card center" },
          h("p", { class: "sub" }, top.length > 1 ? "1位（同じ票）" : "1位"),
          top.length ? top.map(id => h("p", { class: "big-msg" }, "👑 ", C.nameOf(id), h("small", { class: "muted" }, ` ${votes}票`))) : h("p", { class: "muted" }, "だれも入れなかった"),
        ),
        winners.length
          ? h(
              "div",
              { class: "res-card" },
              h("p", { class: "sub" }, "1位に入れた番号（自分に入れた人もいるかも）"),
              winners.map(r => h("div", { class: "line" }, numTag(r.num), gain(res, r.num))),
            )
          : null,
      );
    },
  },

  tower: {
    input(C) {
      const { limit, max } = C.round.data;
      const pick = choices(
        Array.from({ length: max + 1 }, (_, i) => ({ label: String(i), value: i })),
        { cls: "nums" },
      );
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, `限界は ${limit}個。全員の合計がこれをこえたら崩れる！`),
        pick.el,
        sendBtn(C, "こっそり積む", () => ({ n: need(pick.get(), `0〜${TOWER_MAX}個で選んでね`) })),
      );
    },
    result(C, res) {
      const blocks = [];
      for (const r of res.rows) for (let i = 0; i < r.n; i++) blocks.push(r.num);
      return h(
        "div",
        { class: "stack" },
        h("div", { class: "tower" + (res.fell ? " fell" : "") }, blocks.map((n, i) => h("span", { class: "block", style: `--i:${i}` }, String(n))).reverse()),
        h("p", { class: "big-msg " + (res.fell ? "bad" : "good") }, res.fell ? `崩れた！ 合計 ${res.total} ＞ 限界 ${res.limit}` : `セーフ！ 合計 ${res.total} ／ 限界 ${res.limit}`),
        res.fell ? h("p", { class: "center" }, "一番多く積んだのは ", numList(res.worst)) : null,
        h(
          "div",
          { class: "res-card" },
          res.rows.map(r => h("div", { class: "line" }, numTag(r.num), h("b", null, ` ${r.n}個`), r.done ? null : h("span", { class: "muted" }, "（出さなかった）"), gain(res, r.num))),
        ),
      );
    },
  },

  qbox: {
    input(C) {
      if (C.round.step === "ask") {
        const pick = choices(
          C.nums.filter(n => n !== C.myNum).map(n => ({ label: `囚人${n}`, value: n })),
          { cls: "nums" },
        );
        const ta = h("textarea", { class: "text", maxlength: QBOX_MAX, rows: 3, placeholder: "例：最近ハマってることは？" });
        return h("div", { class: "stack" }, h("p", { class: "prompt" }, "だれに聞く？"), pick.el, ta, sendBtn(C, "この質問を送る", () => ({ to: need(pick.get(), "聞く番号を選んでね"), text: need(ta.value.trim(), "質問を書いてね") })));
      }
      const qs = C.round.mine.questions || [];
      const tas = qs.map(() => h("textarea", { class: "text", maxlength: QBOX_MAX, rows: 2, placeholder: "答え（ウソもOK）" }));
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, `あなたに届いた質問（${qs.length}つ）`),
        qs.map((q, i) => h("div", { class: "res-card" }, h("p", { class: "sub" }, q.from ? `囚人${q.from}から` : "看守から"), h("p", { class: "q" }, q.text), tas[i])),
        sendBtn(C, "答えを送る", () => ({ answers: Object.fromEntries(qs.map((q, i) => [q.qid, need(tas[i].value.trim(), "全部の質問に答えてね")])) })),
      );
    },
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        res.rows.map(r =>
          h("div", { class: "res-card qa" }, h("div", { class: "line" }, numTag(r.from), " → ", numTag(r.to)), h("p", { class: "q" }, "Q. " + r.q), h("p", { class: "a" }, "A. " + (r.a || "（答えなかった）"))),
        ),
      );
    },
  },

  minority: {
    input(C) {
      const { q, opts } = C.round.data;
      const pick = choices(opts.map((o, i) => ({ label: o, value: i })), { cls: "two big" });
      return h("div", { class: "stack" }, h("p", { class: "prompt" }, q), pick.el, sendBtn(C, "これにする", () => ({ c: need(pick.get(), "どちらかを選んでね") })));
    },
    result(C, res) {
      const side = c => res.rows.filter(r => r.c === c).map(r => r.num);
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, res.q),
        h(
          "div",
          { class: "res-pair big" },
          res.opts.map((o, c) => h("div", { class: res.win === c ? "win" : "" }, h("b", null, `${o}（${res.cnt[c]}人）`), numList(side(c)))),
        ),
        h("p", { class: "big-msg" }, res.win === null ? (res.cnt[0] && res.cnt[0] === res.cnt[1] ? "同じ数！ 全員に 1コイン" : "全員同じ！ だれも勝てず") : `少数派は「${res.opts[res.win]}」！`),
      );
    },
  },

  dilemma: {
    input(C) {
      const pt = C.round.mine.partner;
      const pick = choices(
        [
          { label: "🤝 協力", value: "coop" },
          { label: "🗡 裏切り", value: "betray" },
        ],
        { cls: "two big" },
      );
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, "あなたの相手は ", numTag(pt || 0)),
        h("p", { class: "center muted small" }, "2人とも協力 3・裏切った人 5／裏切られた人 0・2人とも裏切り 1"),
        pick.el,
        sendBtn(C, "これで決める", () => ({ c: need(pick.get(), "協力か裏切りを選んでね") })),
      );
    },
    result(C, res) {
      const word = c => (c === "coop" ? "協力" : c === "betray" ? "裏切り" : "出さず");
      return h(
        "div",
        { class: "stack" },
        res.rows.map(r =>
          h(
            "div",
            { class: "res-card duel" },
            h("div", null, numTag(r.a), h("b", { class: r.ca }, word(r.ca)), h("span", { class: "gain up" }, `+${r.ga}`)),
            h("span", { class: "vs" }, "×"),
            h("div", null, numTag(r.b), h("b", { class: r.cb }, word(r.cb)), r.b ? h("span", { class: "gain up" }, `+${r.gb}`) : null),
          ),
        ),
      );
    },
  },

  twothirds: {
    input(C) {
      const out = h("output", { class: "slider-val" }, "50");
      const r = h("input", { type: "range", min: 0, max: 100, value: 50, class: "slider", oninput: () => (out.textContent = r.value) });
      return h("div", { class: "stack" }, h("p", { class: "prompt" }, "0〜100 の数を1つ"), out, r, sendBtn(C, "この数にする", () => ({ v: Number(r.value) })));
    },
    result(C, res) {
      const rows = [...res.rows].sort((a, b) => (a.v === null) - (b.v === null) || Math.abs(a.v - res.target) - Math.abs(b.v - res.target));
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, res.target === null ? "だれも出さなかった" : `平均の3分の2は ${res.target}`),
        h(
          "div",
          { class: "res-card" },
          rows.map(r => h("div", { class: "line" + (res.win.includes(r.num) ? " win" : "") }, numTag(r.num), h("b", null, r.v === null ? " 出さず" : ` ${r.v}`), gain(res, r.num))),
        ),
      );
    },
  },

  greed: {
    input(C) {
      const max = C.round.mine.max ?? C.me.coins;
      const out = h("output", { class: "slider-val" }, "0");
      const note = h("p", { class: "center small" });
      const r = h("input", { type: "range", min: 0, max, value: 0, class: "slider" });
      const upd = () => {
        const v = Number(r.value);
        out.textContent = `${v}枚`;
        note.textContent = v ? `一番でなければ ${v * 2}枚になって戻る／一番なら ${Math.floor(v / 2)}枚` : "入れなければ増えも減りもしない";
      };
      r.addEventListener("input", upd);
      upd();
      return h("div", { class: "stack" }, h("p", { class: "prompt" }, `手持ち ${max}枚。いくら入れる？`), out, r, note, sendBtn(C, "金庫に入れる", () => ({ v: Number(r.value) })));
    },
    result(C, res) {
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "big-msg" }, res.max ? `一番は ${res.max}枚` : "だれも入れなかった"),
        h(
          "div",
          { class: "res-card" },
          [...res.rows]
            .sort((a, b) => b.v - a.v)
            .map(r => h("div", { class: "line" + (r.top ? " lose" : "") }, numTag(r.num), h("b", null, ` ${r.v}枚 → ${r.back}枚`), r.top ? h("span", { class: "badge bad" }, "一番！半分") : null)),
        ),
      );
    },
  },
};

export function mailLine(x) {
  return h("div", { class: "mail" }, h("p", { class: "sub" }, `${x.at} ${x.dir === "in" ? `囚人${x.other}から` : `囚人${x.other}へ`}`), h("p", { class: "q" }, x.text), x.reply ? h("p", { class: "a" }, "返事: " + x.reply) : h("p", { class: "muted small" }, "返事なし"));
}

function mapBoard(ax, ay, dots) {
  return h(
    "div",
    { class: "map-board" },
    h("span", { class: "map-l x0" }, ax[0]),
    h("span", { class: "map-l x1" }, ax[1]),
    h("span", { class: "map-l y0" }, ay[0]),
    h("span", { class: "map-l y1" }, ay[1]),
    h("span", { class: "map-axis h" }),
    h("span", { class: "map-axis v" }),
    dots,
  );
}

function notDone(rows) {
  const miss = rows.filter(r => !r.done).map(r => r.num);
  return miss.length ? h("p", { class: "muted small" }, "出さなかった番号: ", numList(miss)) : null;
}

function padInput(C, { prompt, colors, width, label, big }) {
  const pad = createPad({ colors, width });
  return h(
    "div",
    { class: "stack" },
    h("p", { class: "prompt" }, prompt),
    big ? h("p", { class: "write-word" }, big) : null,
    pad.el,
    sendBtn(C, label, () => {
      if (pad.isEmpty()) throw new Error("まだ何も描いていません");
      pad.lock(true);
      return { art: pad.getArt() };
    }),
  );
}

function gallery(C, res, idx, { width, autoplay }) {
  const box = h("div", { class: "gallery" }, h("p", { class: "muted" }, "読み込み中…"));
  C.arts(idx).then(
    arts => {
      box.textContent = "";
      if (!res.nums.length) box.append(h("p", { class: "muted" }, "だれも描かなかった"));
      for (const n of res.nums) {
        const art = arts[n];
        if (!art) continue;
        const cv = artCanvas(art, 360, width);
        box.append(
          h(
            "button",
            {
              type: "button",
              class: "art-card",
              onclick: () => {
                const big = h("canvas", { class: "art big", width: 720, height: 720 });
                drawArt(big, art, { width });
                const again = h("button", { type: "button", class: "btn", onclick: () => replay(big, art, { width }) }, "▶ 書き順を再生");
                C.openModal(h("div", { class: "stack" }, h("p", { class: "prompt" }, numTag(n), " ", res.prompt), big, again));
                if (autoplay) replay(big, art, { width });
              },
            },
            cv,
            h("span", { class: "art-label" }, numTag(n), gain(res, n)),
          ),
        );
      }
    },
    () => (box.textContent = "絵を読み込めませんでした。記録の画面から開き直してね"),
  );
  return h("div", { class: "stack" }, h("p", { class: "prompt" }, res.prompt), box, h("p", { class: "muted small center" }, "絵を押すと大きく見られます（書き順の再生つき）"));
}
