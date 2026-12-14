// コレオマエ：課題（ラウンド）ごとの画面 — 入力（input）と結果（result）
//   C（app.js が渡す）: { m: 試合の view, me, round, nameOf(id), others: 自分以外の人, nums, myNum,
//                        submit(input, { onFail }), arts(idx) → Promise<{num: 絵}>, openModal(el), toast(msg) }
//   ★結果は番号だけで出す（名前で出るのは「一番〇〇な人」の投票の相手だけ）
import { h, toast } from "./dom.js?v=c28e625";
import { createPad, artCanvas, drawArt, replay } from "./pad.js?v=c28e625";
import { QBOX_MAX, TOWER_MAX, NUM_COLORS, BLEND_SPOTS } from "./shared/data.js?v=c28e625";

// 3D の課題は、その課題になったときだけ読み込む（three.js が大きいので）
// ★後から読み込む部品にも、このファイルと同じ版の印（?v=）を付ける（GitHub Pages が古い部品を返して版が混ざらないように）
const VQ = new URL(import.meta.url).search;
const ARENA = { paint: ["./arena/paint.js", "mountPaint"], dark: ["./arena/dark.js", "mountDark"], blend: ["./arena/blend.js", "mountBlend"] };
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

export const ROUNDS = {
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
      const pick = choices(
        C.others.map(p => ({ label: p.name, value: p.id })),
        { cls: "names" },
      );
      return h("div", { class: "stack" }, h("p", { class: "prompt" }, C.round.data.prompt), pick.el, sendBtn(C, "この人に入れる", () => ({ id: need(pick.get(), "投票する人を選んでね") })));
    },
    result(C, res) {
      const max = Math.max(1, ...res.totals.map(t => t.votes));
      return h(
        "div",
        { class: "stack" },
        h("p", { class: "prompt" }, res.prompt),
        h(
          "div",
          { class: "res-card" },
          res.totals
            .sort((a, b) => b.votes - a.votes)
            .map(t => h("div", { class: "bar-row" + (res.top.includes(t.id) ? " win" : "") }, h("span", { class: "bar-name" }, C.nameOf(t.id)), h("span", { class: "vbar", style: `--w:${(t.votes / max) * 100}%` }), h("b", null, `${t.votes}票`))),
        ),
        h(
          "div",
          { class: "res-card" },
          h("p", { class: "sub" }, "だれがだれに入れた？"),
          res.rows.map(r => h("div", { class: "line" }, numTag(r.num), " → ", r.to ? h("b", null, C.nameOf(r.to)) : h("span", { class: "muted" }, "入れなかった"), gain(res, r.num))),
        ),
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
        qs.map((q, i) => h("div", { class: "res-card" }, h("p", { class: "sub" }, q.from ? `囚人${q.from}から` : "コレオマエから"), h("p", { class: "q" }, q.text), tas[i])),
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
