// 囚人番号X：画面（トップ・待合室・登録・課題・店・メモ・記録・告発・判決・発表）
//   ★サーバーから届くのは「その人から見た部屋」だけ。ほかの人の番号は発表まで届かない
//   ★届くたびに全部を作り直さない: 場所ごとに「鍵」を作り、鍵が変わったときだけ作り直す
//     （描きかけの絵・書きかけの文・開いた選択を消さないため。メモ realtime-sync-always-required の19）
import { h, add, $, $$, clear, toast, copyText } from "./dom.js?v=865230d";
import * as store from "./store.js?v=865230d";
import { createRoomClient } from "./net.js?v=865230d";
import { ROUNDS, mailLine } from "./rounds.js?v=865230d";
import { createMovie } from "./movie.js?v=865230d";
import { howtoCard, createShowcase } from "./howto.js?v=865230d";
import * as D from "./shared/data.js?v=865230d";

const BASE = location.origin + location.pathname.replace(/[^/]*$/, "");
/** 課題の並びをまぜる（欲ばり金庫はサーバーがいつも最後にする） */
const shuffleOrder = ids => [...ids].sort(() => Math.random() - 0.5);
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let V = null; // 部屋の view
let tab = "play";
let offset = 0; // サーバーの時計 - この端末の時計
const keys = {};
const panes = {};
let paneMatch = "";

let arenaView = null; // いま出ている 3D の課題の画面
const client = createRoomClient({ onState, onLeft, onRt });
function onRt(f) {
  const r = V?.match?.round;
  if (!r || r.idx !== f.idx || r.step !== "play") return;
  // 試験の目印（届いた数・自分の位置）
  window.__rtFrames = (window.__rtFrames || 0) + 1;
  window.__rtMe = Array.isArray(f.e) ? f.e.find(x => x[0] === r.mine?.eid) || null : null;
  if (arenaView) arenaView.frame(f);
}
function dropArena() {
  if (!arenaView) return;
  try {
    arenaView.destroy();
  } catch (e) {
    console.error(e);
  }
  arenaView = null;
}

// ── トップ ──
const params = new URLSearchParams(location.search);
const inviteCode = (params.get("r") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
$("#name").value = store.load("name", "");
if (inviteCode) {
  $("#code").value = inviteCode;
  $("#invite-code").textContent = inviteCode;
  $("#invite-card").hidden = false;
  $("#join").classList.add("primary", "big");
  $("#create").classList.remove("primary");
}
const myName = () => {
  const n = $("#name").value.replace(/\s+/g, " ").trim();
  if (!n) {
    toast("名前を入れてね");
    $("#name").focus();
    return "";
  }
  store.save("name", n);
  return n;
};
async function enter(fn, btn) {
  btn.disabled = true;
  const res = await fn();
  btn.disabled = false;
  if (!res.ok) return toast(res.error || "入れませんでした");
  if (res.tookOver) toast("元の席に戻りました");
  history.replaceState(null, "", location.pathname);
}
$("#create").addEventListener("click", e => {
  const n = myName();
  if (n) enter(() => client.create(n), e.currentTarget);
});
$("#join").addEventListener("click", e => {
  const n = myName();
  const code = $("#code").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!n) return;
  if (code.length !== 4) return toast("合言葉は4文字です");
  if (client.seat && client.seat.code !== code) client.forget();
  enter(() => client.join(code, n), e.currentTarget);
});
$("#code").addEventListener("keydown", e => e.key === "Enter" && $("#join").click());

// トップの「ゲームのようす」（課題の動く見本を流しつづける）。招待リンクで来た人には、入る欄の下に
const showcase = createShowcase();
$("#showcase").append(showcase.el);
if (inviteCode) $("#home").insertBefore($("#showcase"), $("#home .howto"));

function showHome() {
  $("#home").hidden = false;
  $("#room").hidden = true;
  closeModal();
  $("#numcard").hidden = true;
}
function onLeft(msg) {
  V = null;
  dropArena();
  document.body.classList.remove("in-arena");
  for (const k of Object.keys(keys)) keys[k] = null;
  paneMatch = "";
  showHome();
  if (msg) toast(msg);
}

// ── 届いた部屋 ──
function onState(v) {
  // 遊ばれた回数: 待合室から試合が始まったのを、この画面で見たときだけ1回（読み込み直しでは増えない）
  if (V && !V.match && v.match) window.kazoe?.("play");
  V = v;
  offset = (v.now || Date.now()) - Date.now();
  render();
}

const isHost = () => !!V && V.hostId === V.you;
const nameOf = id => V?.match?.players.find(p => p.id === id)?.name || V?.members.find(m => m.id === id)?.name || "？";
const keyed = (area, key, build) => {
  if (keys[area] === key) return false;
  keys[area] = key;
  build();
  return true;
};
const send = (ev, payload, opts) => client.emitAck(ev, payload, opts);

function render() {
  if (!V) return;
  $("#home").hidden = true;
  $("#room").hidden = false;
  if (!V.match) {
    if (paneMatch) {
      paneMatch = ""; // 試合から待合室に戻った → 作り直す
      keys.main = null;
      dropArena();
      document.body.classList.remove("in-arena");
    }
    $("#tabs").hidden = true;
    $("#accuse-fab").hidden = true;
    renderBar();
    keyed("main", "lobby|" + JSON.stringify([V.members, V.hostId, V.rounds, V.you, V.movie, V.timeX]), renderLobby);
    return;
  }
  renderMatch();
}

// ── 上の帯 ──
function renderBar() {
  const m = V.match;
  const me = m?.me;
  const key = m ? `m|${m.id}|${me?.num}|${m.phase}|${m.roundIdx}|${me?.coins}|${m.round?.step}|${m.shop?.no}` : `l|${V.code}`;
  keyed("bar", key, () => {
    const bar = clear($("#bar"));
    if (!m) {
      bar.append(h("span", { class: "bar-title" }, "囚人番号X"), h("span", { class: "bar-code" }, "合言葉 ", h("b", null, V.code)));
      return;
    }
    const hidden = store.load("hideNum", false);
    const badge = h("button", { type: "button", class: "my-num" + (hidden ? " hide" : ""), title: "押すと番号を隠す／出す" }, h("small", null, "あなた"), h("b", null, me?.num ? `囚人${me.num}` : "番号まだ"));
    badge.addEventListener("click", () => {
      const v = !store.load("hideNum", false);
      store.save("hideNum", v);
      badge.classList.toggle("hide", v);
    });
    const label =
      m.phase === "movie"
        ? "説明ムービー"
        : m.phase === "register"
          ? "登録"
          : m.phase === "round"
            ? `${m.roundIdx + 1}/${m.rounds.length} ${D.challengeById(m.round?.id)?.name || ""}`
            : m.phase === "shop"
              ? m.shop?.kind === "mid"
                ? `お買い物 ${m.shop.no}/${m.shop.total}`
                : "最後のお買い物"
              : { judge: "判決", reveal: "発表", end: "結果" }[m.phase] || "";
    bar.append(badge, h("span", { class: "bar-round" }, label), h("span", { class: "bar-coins" }, me?.num ? `🪙${me.coins}` : ""), h("span", { class: "bar-timer", id: "timer" }));
  });
}
setInterval(() => {
  const el = $("#timer");
  if (!el) return;
  const dl = V?.match?.deadline;
  if (!dl) return (el.textContent = "");
  const left = Math.max(0, Math.ceil((dl - (Date.now() + offset)) / 1000));
  el.textContent = `⏱${left}`;
  el.classList.toggle("warn", left <= 10);
}, 250);

// ── 待合室 ──
function renderLobby() {
  renderBar();
  const main = clear($("#main"));
  const host = isHost();
  const link = `${BASE}?r=${V.code}`;
  const shareBtn = h("button", { type: "button", class: "btn primary" }, "招待リンクをコピー");
  shareBtn.addEventListener("click", async () => toast((await copyText(link)) ? "コピーしました。Discord に貼ってね" : "コピーできませんでした"));
  main.append(
    h(
      "div",
      { class: "card center" },
      h("p", { class: "sub" }, "合言葉"),
      h("p", { class: "room-code", id: "room-code-view" }, V.code),
      h("div", { class: "row-btns" }, shareBtn),
    ),
  );
  const count = V.members.length;
  main.append(
    h(
      "div",
      { class: "card" },
      h("h2", null, `あそぶ人（${count}/${D.MAX_PLAYERS}）`),
      h(
        "ul",
        { class: "members" },
        V.members.map(mb =>
          h(
            "li",
            { class: mb.away ? "away" : "" },
            mb.id === V.hostId ? h("span", { class: "crown", title: "ホスト" }, "👑") : null,
            h("span", { class: "mname" }, mb.name),
            mb.id === V.you ? h("span", { class: "muted small" }, "（あなた）") : null,
            mb.away ? h("span", { class: "muted small" }, "（離席中）") : null,
            host && mb.id !== V.you ? h("button", { type: "button", class: "btn tiny", onclick: () => confirm(`${mb.name}さんを部屋から外しますか？`) && send("room:kick", { id: mb.id }) }, "外す") : null,
          ),
        ),
      ),
    ),
  );
  // 課題の選び方（ホストだけが変えられる）
  const on = new Set(V.rounds);
  main.append(
    h(
      "div",
      { class: "card" },
      h("h2", null, `課題（${V.rounds.length}回）`),
      h("p", { class: "muted small" }, host ? "やる課題を選んでね。欲ばり金庫はいつも最後。" : "ホストが選んでいます"),
      host
        ? h(
            "div",
            { class: "row-btns" },
            h(
              "button",
              {
                type: "button",
                class: "btn small",
                id: "rounds-random",
                onclick: () => {
                  // 🎲 おまかせ: 3D を3つ・2D を6つ・最後に欲ばり金庫（並びは決まりどおり）
                  const pickSome = (list, k) => [...list].sort(() => Math.random() - 0.5).slice(0, k);
                  const all = D.CHALLENGES.filter(c => !c.last);
                  const chosen = new Set([...pickSome(all.filter(c => c.rt), 3), ...pickSome(all.filter(c => !c.rt), 6)].map(c => c.id));
                  const next = D.CHALLENGES.map(c => c.id).filter(id => chosen.has(id) || id === "greed");
                  send("room:rounds", { rounds: shuffleOrder(next) });
                },
              },
              "🎲 おまかせで10個",
            ),
          )
        : null,
      h(
        "ul",
        { class: "round-list" },
        D.CHALLENGES.map(c =>
          h(
            "li",
            null,
            h(
              "label",
              { class: "check" },
              h("input", {
                type: "checkbox",
                checked: on.has(c.id),
                disabled: !host,
                onchange: e => {
                  const next = D.CHALLENGES.map(x => x.id).filter(id => (id === c.id ? e.target.checked : on.has(id)));
                  if (!next.length) {
                    e.target.checked = true;
                    return toast("1つは選んでね");
                  }
                  send("room:rounds", { rounds: next }, { onFail: () => (e.target.checked = !e.target.checked) });
                },
              }),
              h("span", null, h("b", null, c.name), h("small", null, c.how)),
            ),
          ),
        ),
      ),
    ),
  );
  main.append(
    h(
      "div",
      { class: "card" },
      h("h2", null, "遊び方"),
      h(
        "label",
        { class: "check" },
        h("input", {
          type: "checkbox",
          id: "movie-on",
          checked: V.movie,
          disabled: !host,
          onchange: e => send("room:movie", { on: e.target.checked }, { onFail: () => (e.target.checked = !e.target.checked) }),
        }),
        h("span", null, h("b", null, "はじめに説明ムービーを流す"), h("small", null, host ? "みんなで初めて遊ぶときにおすすめ（約1分）。慣れたら外してね" : "ホストが選んでいます")),
      ),
      h("div", { class: "row-btns" }, h("button", { type: "button", class: "btn", id: "movie-open", onclick: openMovie }, "▶ 遊び方ムービーを見る")),
    ),
  );
  // 持ち時間の倍率（ふつう＝前の2倍。3D の課題の遊ぶ時間は変わらない）
  const tx = V.timeX ?? D.TIME_X_DEFAULT;
  main.append(
    h(
      "div",
      { class: "card" },
      h("h2", null, "持ち時間"),
      h(
        "label",
        { class: "time-row" },
        h("span", null, h("b", null, "答える・描く・お買い物の時間"), h("small", null, host ? "長くすると、ゆっくり考えられます（判決はさらに長め）" : "ホストが選んでいます")),
        h(
          "select",
          {
            id: "time-x",
            disabled: !host,
            onchange: e => send("room:time", { x: Number(e.target.value) }, { onFail: () => (e.target.value = String(tx)) }),
          },
          D.TIME_X.map(x => h("option", { value: String(x), selected: x === tx }, D.timeXLabel(x))),
        ),
      ),
      h("p", { class: "small muted" }, "3D の課題の遊ぶ時間は変わりません。"),
    ),
  );
  main.append(
    h(
      "div",
      { class: "card notice" },
      h("p", null, "🎧 全員で Discord の VC に入ってから始めてね。"),
      h("p", null, "⚠ 画面共有はしないでね（番号がバレます）。"),
    ),
  );
  if (host && LOCAL && count < D.MAX_PLAYERS) {
    // 手元（localhost）だけ: 1人で試すための仮のプレイヤー（本番の画面には出ない）
    const bots = h("button", { type: "button", class: "btn ghost", id: "dev-bots" }, "🤖 仮のプレイヤーを3人足す（手元だけ）");
    bots.addEventListener("click", async () => {
      bots.disabled = true;
      const mod = await import("./devbots.js?v=865230d");
      mod.addBots(V.code, Math.min(3, D.MAX_PLAYERS - count), V.members.map(x => x.name));
    });
    main.append(h("div", { class: "row-btns" }, bots));
  }
  if (host) {
    const start = h("button", { type: "button", class: "btn primary big", id: "start", disabled: count < D.MIN_PLAYERS }, count < D.MIN_PLAYERS ? `${D.MIN_PLAYERS}人からあそべます` : "はじめる");
    start.addEventListener("click", () => {
      start.disabled = true;
      send("game:start", {}, { onFail: () => (start.disabled = false) });
    });
    main.append(h("div", { class: "row-btns" }, start));
  } else main.append(h("p", { class: "center muted" }, "ホストが始めるのを待っています…"));
  main.append(h("div", { class: "row-btns" }, h("button", { type: "button", class: "btn ghost", onclick: () => confirm("部屋を出ますか？") && client.leave() }, "部屋を出る")));
}

// ── 試合 ──
function renderMatch() {
  const m = V.match;
  const me = m.me || {};
  renderBar();
  if (paneMatch !== m.id) {
    // 試合ごとに4つの面を作る（面を切りかえても中身は消さない＝描きかけの絵が残る）
    paneMatch = m.id;
    const main = clear($("#main"));
    for (const k of ["play", "shop", "memo", "log"]) {
      panes[k] = h("div", { class: "pane", id: "pane-" + k });
      main.append(panes[k]);
      keys[k] = null;
    }
    keys.main = null;
    tab = "play";
  }
  const trading = m.phase === "round" || m.phase === "shop";
  // 3D の課題のあいだは、画面いっぱいに 3D（下のタブと告発は隠す）
  const rtPlay = m.phase === "round" && m.round?.step === "play";
  const tabbed = (trading || m.phase === "judge") && !rtPlay;
  if (!tabbed) tab = "play";
  $("#tabs").hidden = !tabbed;
  $("#accuse-fab").hidden = !trading || !me.num || rtPlay;
  document.body.classList.toggle("in-arena", rtPlay);
  for (const [k, el] of Object.entries(panes)) el.hidden = k !== tab;
  $$("#tabs button[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));

  if (me.num && !store.load("seen:" + m.id, false)) showNumCard(me.num, m.id);

  renderPlay(m, me);
  renderShop(m, me, trading);
  renderMemo(m, me);
  renderLog(m, me);
}

$$("#tabs button[data-tab]").forEach(b =>
  b.addEventListener("click", () => {
    tab = b.dataset.tab;
    if (V?.match) renderMatch();
    window.scrollTo({ top: 0 });
  }),
);

function showNumCard(num, mid) {
  const box = clear($("#numcard"));
  box.append(
    h(
      "div",
      { class: "numcard-box" },
      h("p", { class: "sub" }, "あなたの番号は"),
      h("p", { class: "numcard-num" }, h("small", null, "囚人"), String(num)),
      h("p", { class: "small" }, "ここから最後の発表まで、画面には番号しか出ません。"),
      h("p", { class: "small muted" }, "自分の番号を言ってもいいし、ウソをついてもOK。"),
      h(
        "button",
        {
          type: "button",
          class: "btn primary big",
          id: "numcard-ok",
          onclick: () => {
            store.save("seen:" + mid, true);
            $("#numcard").hidden = true;
          },
        },
        "わかった",
      ),
    ),
  );
  box.hidden = false;
}

// ── 課題の面 ──
const waitText = ids => {
  const m = V.match;
  // 課題のあいだは人数だけ届く（だれが出したかは分からない）
  const word = m.phase === "movie" ? "見おわった人" : m.phase === "register" ? "登録した人" : m.phase === "judge" ? "判決を出した人" : m.round?.step === "intro" ? "準備OKの人" : "出した人";
  if (typeof ids === "number") return `${word} ${ids}/${m.players.length}`;
  const done = new Set(ids);
  const left = m.players.filter(p => !done.has(p.id));
  return `${word} ${done.size}/${m.players.length}` + (left.length ? `\u3000まだ：${left.map(p => p.name).join("、")}` : "");
};
const hostNext = (label, ask) => {
  const b = h("button", { type: "button", class: "btn primary big", id: "host-next" }, label);
  b.addEventListener("click", () => {
    if (ask && !confirm(ask)) return;
    b.disabled = true;
    send("game:next", {}, { onFail: () => (b.disabled = false), onOk: () => (b.disabled = false) });
  });
  return h("div", { class: "row-btns host-row" }, b);
};

let lastScene = "";
let playStop = null;
function renderPlay(m, me) {
  const r = m.round;
  const key = [m.id, m.phase, m.roundIdx, r?.step, r?.mine?.sent, r?.mine?.ready, me.registered, me.judged, me.movieReady, m.shop?.no, m.reveal?.k, isHost(), m.phase === "end" ? m.reveal?.scores?.length : 0].join("|");
  keyed("play", key, () => {
    dropArena(); // 3D の課題の画面は作り直す前に片づける（WebGL を残さない）
    playStop?.(); // 動く説明のタイマーを止める
    playStop = null;
    const p = clear(panes.play);
    // 場面が変わったら上から見せる（同じ場面で「出しました」に変わっただけなら動かさない）
    const scene = [m.id, m.phase, m.roundIdx, r?.step].join("|");
    if (scene !== lastScene && tab === "play") window.scrollTo({ top: 0 });
    lastScene = scene;
    if (m.phase === "movie") p.append(movieView(m, me));
    else if (m.phase === "register") p.append(registerView(m, me));
    else if (m.phase === "round") p.append(roundView(m, me));
    else if (m.phase === "shop") p.append(shopPhaseView(m));
    else if (m.phase === "judge") p.append(judgeView(m, me));
    else if (m.phase === "reveal") p.append(revealView(m));
    else if (m.phase === "end") p.append(endView(m));
  });
  if (arenaView && r?.step === "play") arenaView.mine(r.mine || {});
  // 名前の「出した人」は作り直さずに書きかえる
  const w = $(".waitline", panes.play);
  if (w) {
    const ids = m.phase === "movie" ? m.movieReady : m.phase === "register" ? m.registered : m.phase === "judge" ? m.judged : r?.step === "intro" ? r.readyN : r?.done;
    if (ids !== undefined && ids !== null) w.textContent = waitText(ids);
  }
}

function movieView(m, me) {
  const box = h("div", { class: "stack" });
  if (me.movieReady) {
    box.append(h("div", { class: "card center" }, h("p", { class: "big-msg" }, "準備OK！"), h("p", { class: "waitline muted" }, waitText(m.movieReady)), h("p", { class: "small muted" }, "みんなが見おわったら、登録に進みます")));
  } else {
    const mv = createMovie({
      onDone: b => {
        b.disabled = true;
        send("game:ready", {}, { onFail: () => (b.disabled = false) });
      },
    });
    playStop = mv.stop;
    box.append(h("div", { class: "card" }, h("h2", null, "遊び方"), mv.el), h("p", { class: "waitline muted small center" }, waitText(m.movieReady)));
  }
  if (isHost()) box.append(hostNext("とばして登録へ", "まだ見ている人がいても進めますか？"));
  return box;
}

function registerView(m, me) {
  const box = h("div", { class: "stack" });
  box.append(h("div", { class: "card" }, h("h2", null, "番号が配られる前に"), h("p", { class: "small" }, "店で売られる手がかりのもとになります。本当のことを答えてね（店で買った人には、そのまま見えます）。")));
  if (me.registered) {
    box.append(h("div", { class: "card center" }, h("p", { class: "big-msg" }, "登録しました！"), h("p", { class: "waitline muted" }, waitText(m.registered))));
    if (isHost()) box.append(hostNext("締め切って番号を配る", "まだの人がいたら、答えなしで始まります。いいですか？"));
    return box;
  }
  const gender = choiceRow(D.GENDERS.map(g => ({ label: g, value: g })), "two");
  const qs = m.regQs.map(id => {
    const q = D.REG_QUESTIONS.find(x => x.id === id);
    if (q.text) {
      const inp = h("input", { class: "text", maxlength: D.REG_TEXT_MAX, placeholder: `${D.REG_TEXT_MAX}文字まで` });
      return { q, el: inp, get: () => inp.value.trim() };
    }
    const c = choiceRow(q.opts.map(o => ({ label: o, value: o })), "grid");
    return { q, el: c.el, get: c.get };
  });
  const btn = h("button", { type: "button", class: "btn primary big send" }, "登録する");
  btn.addEventListener("click", () => {
    const g = gender.get();
    if (!g) return toast("男子か女子を選んでね");
    const answers = {};
    for (const x of qs) {
      const v = x.get();
      if (!v) return toast(`「${x.q.q}」に答えてね`);
      answers[x.q.id] = v;
    }
    btn.disabled = true;
    send("game:register", { gender: g, answers }, { onFail: () => (btn.disabled = false) });
  });
  add(
    box,
    h("div", { class: "card" }, h("h3", null, "性別"), gender.el),
    qs.map(x => h("div", { class: "card" }, h("h3", null, x.q.q), x.el)),
    btn,
    h("p", { class: "waitline muted small center" }, waitText(m.registered)),
  );
  if (isHost()) box.append(hostNext("締め切って番号を配る", "まだの人がいたら、答えなしで始まります。いいですか？"));
  return box;
}

function choiceRow(items, cls) {
  let val = null;
  const btns = items.map(it => h("button", { type: "button", class: "choice" }, it.label));
  btns.forEach((b, i) =>
    b.addEventListener("click", () => {
      val = items[i].value;
      btns.forEach(x => x.classList.toggle("on", x === b));
    }),
  );
  return { el: h("div", { class: "choices " + cls }, btns), get: () => val };
}

function ctxFor(m, me) {
  return {
    m,
    me,
    round: m.round,
    nameOf,
    you: V.you,
    others: m.players.filter(p => p.id !== V.you),
    nums: (m.coinsByNum || []).map(x => x.num),
    myNum: me.num,
    submit: (input, opts) => send("game:submit", { input }, opts),
    // 3D の課題
    move: d => client.emitFast("game:move", { d }),
    act: a =>
      new Promise(resolve => {
        const sent = send("game:act", { a }, { onOk: res => resolve(res), onFail: res => resolve(res || null) });
        if (!sent) resolve(null);
      }),
    fullFrame: () =>
      new Promise(resolve => {
        const sent = send("game:rt", {}, { onOk: res => resolve(res.frame || null), onFail: () => resolve(null) });
        if (!sent) resolve(null);
      }),
    onArena: v => {
      dropArena();
      arenaView = v;
    },
    arts: idx => loadArts(m.id, idx),
    openModal,
  };
}
const artCache = new Map();
function loadArts(mid, idx) {
  const k = `${mid}:${idx}`;
  if (!artCache.has(k)) {
    const p = new Promise((resolve, reject) => {
      const sent = send("game:art", { idx }, { onOk: res => resolve(res.arts || {}), onFail: () => reject(new Error("art")) });
      if (!sent) reject(new Error("offline"));
    });
    p.catch(() => artCache.delete(k));
    artCache.set(k, p);
  }
  return artCache.get(k);
}

function roundHead(m) {
  const c = D.challengeById(m.round.id);
  return h(
    "div",
    { class: "card round-head" },
    h("p", { class: "sub" }, `${m.roundIdx + 1}回目 ／ 全${m.rounds.length}回`),
    h("h2", null, c.name),
    h("p", { class: "small" }, c.how),
    h("p", { class: "small reward" }, "🪙 ", c.reward),
  );
}

function roundView(m, me) {
  const r = m.round;
  const C = ctxFor(m, me);
  // 3D の課題のあいだは 3D だけ（画面いっぱい）
  if (r.step === "play") return ROUNDS[r.id].input(C);
  // まず説明（動く3コマ）→ みんなが「わかった」を押すと始まる
  if (r.step === "intro") {
    const box = h("div", { class: "stack" }, h("p", { class: "sub center" }, `${m.roundIdx + 1}回目 ／ 全${m.rounds.length}回`));
    const card = howtoCard(r.id);
    playStop = card.stop;
    box.append(card.el);
    if (r.mine?.ready) box.append(h("div", { class: "card center" }, h("p", { class: "big-msg" }, "準備OK！"), h("p", { class: "waitline muted" }, waitText(r.readyN))));
    else {
      const ok = h("button", { type: "button", class: "btn primary big", id: "intro-ok" }, "わかった！");
      ok.addEventListener("click", () => {
        ok.disabled = true;
        send("game:ready", {}, { onFail: () => (ok.disabled = false) });
      });
      box.append(ok, h("p", { class: "waitline muted small center" }, waitText(r.readyN)));
    }
    if (isHost()) box.append(hostNext("すぐ始める"));
    return box;
  }
  const box = h("div", { class: "stack" }, roundHead(m));
  if (r.step === "reveal") {
    box.append(h("div", { class: "result" }, h("h3", { class: "res-title" }, "結果"), ROUNDS[r.id].result(C, r.result, r.idx)));
    const last = m.roundIdx + 1 >= m.rounds.length;
    const shopNext = (m.shopPlan || []).includes(m.roundIdx + 1);
    if (isHost()) box.append(hostNext(last ? "最後のお買い物へ" : shopNext ? "お買い物の時間へ" : "次の課題へ"));
    else box.append(h("p", { class: "center muted" }, "ホストが進めるのを待っています…"));
    return box;
  }
  if (r.mine?.sent) {
    box.append(h("div", { class: "card center" }, h("p", { class: "big-msg" }, "出しました！"), h("p", { class: "waitline muted" }, waitText(r.done)), h("p", { class: "small muted" }, "待つあいだに、店やメモを見たり、告発したりできます。")));
  } else {
    box.append(h("div", { class: "card input-card" }, ROUNDS[r.id].input(C)), h("p", { class: "waitline muted small center" }, waitText(r.done)));
  }
  if (isHost()) box.append(hostNext("締め切る", "まだの人がいても締め切りますか？"));
  return box;
}

function shopPhaseView(m) {
  const box = h("div", { class: "stack" });
  const final = m.shop?.kind !== "mid";
  const left = m.rounds.length - (m.shop?.next || 0);
  box.append(
    h(
      "div",
      { class: "card center shop-phase" },
      h("p", { class: "sub" }, `お買い物 ${m.shop?.no || 1} / ${m.shop?.total || 1}`),
      h("h2", null, final ? "最後のお買い物" : "お買い物の時間"),
      final ? h("p", null, "コインは最後には価値がありません。ここで使い切ろう！") : h("p", null, `ためたコインで手がかりを買おう。残りの課題は ${left}回`),
      h("p", { class: "small muted" }, final ? "この時間の告発は、残りの課題の点がつきません。" : `いま告発すると、当たったとき ${D.SCORE.accuseHit + left}点。`),
      h("div", { class: "row-btns" }, h("button", { type: "button", class: "btn primary big", id: "open-shop", onclick: () => $('#tabs [data-tab="shop"]').click() }, "🛒 店を開く")),
    ),
  );
  if (isHost()) box.append(final ? hostNext("判決へ進む", "最後のお買い物を終わって判決に進みますか？") : hostNext("次の課題へ", "お買い物を終わって次の課題に進みますか？"));
  else box.append(h("p", { class: "center muted" }, "時間になるか、ホストが進めると次へ"));
  return box;
}

function judgeView(m, me) {
  const box = h("div", { class: "stack" });
  if (me.judged) {
    box.append(h("div", { class: "card center" }, h("p", { class: "big-msg" }, "判決を出しました！"), h("p", { class: "waitline muted" }, waitText(m.judged))));
    if (isHost()) box.append(hostNext("締め切って発表へ", "まだの人がいても締め切りますか？"));
    return box;
  }
  const accused = new Map((me.accused || []).map(a => [a.num, a.id]));
  const memo = store.load("memo:" + m.id, {});
  const nums = (m.coinsByNum || []).map(x => x.num).filter(n => n !== me.num);
  const opts = m.players.filter(p => p.id !== V.you);
  const warn = h("p", { class: "warn-text small" });
  const sels = nums.map(n => {
    const s = h("select", { class: "sel" }, h("option", { value: "" }, "— えらぶ —"), opts.map(p => h("option", { value: p.id }, p.name)));
    if (accused.has(n)) {
      // 告発した番号は選ぶ欄ではなく名前を出す（自分の名前で告発＝かく乱したときも出せるように）
      return { n, s: null, fixed: accused.get(n) };
    } else {
      const guess = opts.find(p => memo[`${n}:${p.id}`] === "○");
      if (guess) s.value = guess.id;
    }
    s.addEventListener("change", check);
    return { n, s };
  });
  function check() {
    const vals = sels.map(x => (x.s ? x.s.value : x.fixed)).filter(Boolean);
    warn.textContent = vals.length !== new Set(vals).size ? "⚠ 同じ人が2か所に入っています" : "";
  }
  check();
  const btn = h("button", { type: "button", class: "btn primary big send" }, "判決を出す");
  btn.addEventListener("click", () => {
    const empty = sels.filter(x => x.s && !x.s.value).length;
    if (empty && !confirm(`${empty}か所が空いています。このまま出しますか？`)) return;
    btn.disabled = true;
    send("game:judge", { sheet: Object.fromEntries(sels.filter(x => x.s).map(x => [x.n, x.s.value || null])) }, { onFail: () => (btn.disabled = false) });
  });
  box.append(
    h("div", { class: "card" }, h("h2", null, "判決"), h("p", { class: "small" }, "それぞれの番号は誰？ 告発した番号は変えられません。メモの ○ は先に入れてあります。")),
    h(
      "div",
      { class: "card" },
      sels.map(x => h("label", { class: "judge-row" }, h("span", { class: "num-tag" }, `囚人${x.n}`), x.s || h("b", { class: "judge-fixed" }, nameOf(x.fixed)), x.s ? null : h("span", { class: "badge" }, "告発済み"))),
      warn,
    ),
    btn,
    h("p", { class: "waitline muted small center" }, waitText(m.judged)),
  );
  if (isHost()) box.append(hostNext("締め切って発表へ", "まだの人がいても締め切りますか？"));
  return box;
}

const lastShown = { k: -1, id: "" };
function revealView(m) {
  const rows = m.reveal.rows;
  const N = (m.coinsByNum || []).length;
  const box = h("div", { class: "stack" });
  const latest = rows[rows.length - 1];
  const fresh = latest && !(lastShown.id === m.id && lastShown.k === rows.length);
  lastShown.id = m.id;
  lastShown.k = rows.length;
  if (!rows.length) box.append(h("div", { class: "card center" }, h("h2", null, "発表"), h("p", null, "1人ずつ、正体を明かしていきます。")));
  if (latest) {
    const nameEl = h("p", { class: "reveal-name" + (fresh ? " wait" : "") }, nameOf(latest.id));
    box.append(h("div", { class: "card reveal-card" }, h("p", { class: "reveal-num" }, `囚人${latest.num} は……`), nameEl, hitLine(latest)));
    if (fresh) setTimeout(() => nameEl.classList.remove("wait"), 1400);
  }
  if (rows.length > 1) box.append(h("div", { class: "card" }, h("p", { class: "sub" }, "ここまで"), rows.slice(0, -1).map(r => h("div", { class: "line" }, h("span", { class: "num-tag" }, `囚人${r.num}`), h("b", null, ` ${nameOf(r.id)}`), h("span", { class: "muted small" }, ` 当てた ${r.hit.length}人`)))));
  if (isHost()) box.append(hostNext(rows.length === 0 ? "発表をはじめる" : rows.length < N ? "次の番号を発表" : "結果を見る"));
  else box.append(h("p", { class: "center muted" }, "ホストが発表しています…"));
  return box;
}
function hitLine(r) {
  return h(
    "div",
    { class: "hits" },
    h("p", null, "当てた人：", r.hit.length ? r.hit.map(nameOf).join("、") : "だれも当てられなかった！"),
    r.accHit.length ? h("p", { class: "small" }, "🎯 告発で当てた：", r.accHit.map(nameOf).join("、")) : null,
    r.accMiss.length ? h("p", { class: "small muted" }, "外れた告発：", r.accMiss.map(nameOf).join("、")) : null,
  );
}

function endView(m) {
  const sc = m.reveal.scores || [];
  const box = h("div", { class: "stack" });
  box.append(
    h(
      "div",
      { class: "card" },
      h("h2", null, "結果"),
      h(
        "ol",
        { class: "scores" },
        sc.map(s =>
          h(
            "li",
            { class: s.id === V.you ? "me" : "" },
            h("span", { class: "rank" }, `${s.rank}位`),
            h("b", { class: "sname" }, nameOf(s.id)),
            h("span", { class: "total" }, `${s.total}点`),
            h("span", { class: "detail" }, `判決で当てた ${s.judgeHit}（×${D.SCORE.judgeHit}）・告発で当てた ${s.accHit}（${s.accBonus}点）・外れた告発 ${s.accMiss}（×${D.SCORE.accuseMiss}）・隠した ${s.hidden}（×${D.SCORE.hidden}）・コイン ${s.coins}`),
          ),
        ),
      ),
    ),
    h("div", { class: "card" }, h("p", { class: "sub" }, "正体"), m.reveal.rows.map(r => h("div", { class: "line" }, h("span", { class: "num-tag" }, `囚人${r.num}`), h("b", null, ` ${nameOf(r.id)}`), h("span", { class: "muted small" }, ` 当てた ${r.hit.length}人`)))),
  );
  if (isHost()) {
    const b = h("button", { type: "button", class: "btn primary big", id: "to-lobby" }, "待合室にもどる（もう一度）");
    b.addEventListener("click", () => {
      b.disabled = true;
      send("game:lobby", {}, { onFail: () => (b.disabled = false) });
    });
    box.append(h("div", { class: "row-btns" }, b));
  } else box.append(h("p", { class: "center muted" }, "ホストが待合室にもどすと、もう一度あそべます"));
  return box;
}

// ── 店 ──
function renderShop(m, me, trading) {
  const open = m.phase === "shop";
  const key = [m.id, me.coins, me.clues?.length, me.checkUsed, me.shield, open, m.roundIdx, me.num].join("|");
  keyed("shop", key, () => {
    const p = clear(panes.shop);
    trading = open; // 買えるのはお買い物の時間だけ
    p.append(
      h(
        "div",
        { class: "card" },
        h("h2", null, `店\u3000🪙 ${me.coins ?? 0}コイン`),
        h("p", { class: "small" }, "買ったことは番号つきで全員に出ます。中身はあなただけ（本当のことを教えても、ウソを教えてもOK）。"),
      ),
    );
    if (!open && me.num) {
      const after = (m.shopPlan || []).find(k => k > m.roundIdx);
      p.append(h("div", { class: "card center shop-closed" }, h("p", { class: "big-msg" }, "🔒 いまは買えません"), h("p", null, after ? `次のお買い物は ${after}回目の課題のあと` : "次は最後のお買い物（全部の課題のあと）"), h("p", { class: "small muted" }, "品物と値段は下で見られます。告発はいつでもできます")));
    } else if (!me.num) p.append(h("p", { class: "center muted" }, "いまは買えません"));
    for (const it of D.ITEMS) {
      const why = !trading || !me.num ? "" : me.coins < it.price ? "コインが足りません" : it.id === "check" && me.checkUsed ? "もう使いました" : it.id === "shield" && me.shield ? "持っています" : "";
      const btn = h("button", { type: "button", class: "btn primary", disabled: !trading || !me.num || !!why, onclick: () => openBuy(it) }, why || "買う");
      p.append(h("div", { class: "card item" }, h("div", { class: "item-head" }, h("b", null, it.name), h("span", { class: "price" }, `🪙${it.price}`)), h("p", { class: "small" }, it.desc), btn));
    }
    p.append(cluesCard(me));
  });
}

function cluesCard(me) {
  const list = [...(me.clues || [])].reverse();
  return h("div", { class: "card" }, h("h3", null, "買った手がかり"), list.length ? h("ul", { class: "clues" }, list.map(c => h("li", null, h("span", { class: "muted small" }, c.at + " "), c.text))) : h("p", { class: "muted small" }, "まだありません"));
}

function numPicker(nums, { multi = 1 } = {}) {
  const sel = [];
  const btns = nums.map(n => h("button", { type: "button", class: "choice" }, `囚人${n}`));
  btns.forEach((b, i) =>
    b.addEventListener("click", () => {
      const n = nums[i];
      const at = sel.indexOf(n);
      if (at >= 0) sel.splice(at, 1);
      else {
        sel.push(n);
        if (sel.length > multi) sel.shift();
      }
      btns.forEach((x, j) => x.classList.toggle("on", sel.includes(nums[j])));
    }),
  );
  return { el: h("div", { class: "choices nums" }, btns), get: () => [...sel] };
}

function openBuy(it) {
  const m = V.match;
  const me = m.me;
  const others = (m.coinsByNum || []).map(x => x.num).filter(n => n !== me.num);
  const parts = [];
  let get = () => ({});
  if (it.id === "ans") {
    const np = numPicker(others);
    const qp = choiceRow(m.regQs.map(id => ({ label: D.REG_QUESTIONS.find(q => q.id === id).q, value: id })), "grid");
    parts.push(h("h3", null, "番号"), np.el, h("h3", null, "質問"), qp.el);
    get = () => {
      const [n] = np.get();
      if (!n) throw new Error("番号を選んでね");
      if (!qp.get()) throw new Error("質問を選んでね");
      return { num: n, q: qp.get() };
    };
  } else if (it.id === "gender") {
    const np = numPicker(others, { multi: 2 });
    parts.push(h("h3", null, "比べる番号を2つ"), np.el);
    get = () => {
      const s = np.get();
      if (s.length !== 2) throw new Error("番号を2つ選んでね");
      return { a: s[0], b: s[1] };
    };
  } else if (it.id === "name" || it.id === "clear") {
    const np = numPicker(others);
    parts.push(h("h3", null, "番号"), np.el);
    get = () => {
      const [n] = np.get();
      if (!n) throw new Error("番号を選んでね");
      return { num: n };
    };
  } else if (it.id === "check") {
    const np = numPicker(others);
    const pp = choiceRow(m.players.filter(p => p.id !== V.you).map(p => ({ label: p.name, value: p.id })), "names");
    parts.push(h("h3", null, "番号"), np.el, h("h3", null, "この人？"), pp.el);
    get = () => {
      const [n] = np.get();
      if (!n) throw new Error("番号を選んでね");
      if (!pp.get()) throw new Error("名前を選んでね");
      return { num: n, id: pp.get() };
    };
  }
  const out = h("div", { class: "clue-out" });
  const btn = h("button", { type: "button", class: "btn primary big", id: "buy-go" }, `買う（🪙${it.price}）`);
  btn.addEventListener("click", () => {
    let p;
    try {
      p = get();
    } catch (e) {
      return toast(e.message);
    }
    btn.disabled = true;
    send(
      "game:buy",
      { item: it.id, ...p },
      {
        onOk: res => {
          btn.remove();
          out.append(h("p", { class: "sub" }, "分かったこと"), h("p", { class: "clue-text" }, res.clue?.text || ""), h("p", { class: "muted small" }, "メモの「買った手がかり」にも残ります"));
        },
        onFail: () => (btn.disabled = false),
      },
    );
  });
  openModal(h("div", { class: "stack" }, h("h2", null, it.name), h("p", { class: "small" }, it.desc), parts, btn, out));
}

// ── 告発 ──
$("#accuse-fab").addEventListener("click", () => {
  const m = V?.match;
  if (!m?.me?.num) return;
  const me = m.me;
  const done = new Set((me.accused || []).map(a => a.num));
  const nums = (m.coinsByNum || []).map(x => x.num).filter(n => n !== me.num && !done.has(n));
  if (!nums.length) return toast("全部の番号をもう告発しました");
  const bonus = m.phase === "round" ? Math.max(0, m.rounds.length - m.roundIdx - 1) : m.phase === "shop" && m.shop?.kind === "mid" ? Math.max(0, m.rounds.length - (m.shop.next ?? m.rounds.length)) : 0;
  const np = numPicker(nums);
  const pp = choiceRow(
    m.players.map(p => ({ label: p.id === V.you ? `${p.name}（自分・かく乱）` : p.name, value: p.id })),
    "names",
  );
  const btn = h("button", { type: "button", class: "btn danger big", id: "accuse-go" }, "これお前だろ！");
  btn.addEventListener("click", () => {
    const [n] = np.get();
    if (!n) return toast("番号を選んでね");
    if (!pp.get()) return toast("名前を選んでね");
    if (!confirm(`「囚人${n}は ${nameOf(pp.get())}」と告発します。取り消せません。いいですか？`)) return;
    btn.disabled = true;
    send("game:accuse", { num: n, id: pp.get() }, { onOk: () => (closeModal(), toast("告発しました！")), onFail: () => (btn.disabled = false) });
  });
  openModal(
    h(
      "div",
      { class: "stack" },
      h("h2", null, "これお前だろ！"),
      h("p", { class: "small" }, `告発は番号つきで全員に出ます。当たり外れは最後の発表まで出ません。`),
      h("p", { class: "small" }, `いま当てると ${D.SCORE.accuseHit + bonus}点（外れたら ${D.SCORE.accuseMiss}点）。告発した番号は判決で変えられません。`),
      h("h3", null, "番号"),
      np.el,
      h("h3", null, "この人！"),
      pp.el,
      btn,
    ),
  );
});

// ── メモ（推理の表） ──
const MARKS = ["", "○", "×", "△"];
function renderMemo(m, me) {
  const key = [m.id, me.num, me.clues?.length, me.accused?.length, m.phase, (m.coinsByNum || []).length].join("|");
  keyed("memo", key, () => {
    const p = clear(panes.memo);
    const nums = (m.coinsByNum || []).map(x => x.num);
    if (!nums.length) return p.append(h("p", { class: "center muted" }, "番号が配られたら使えます"));
    const memo = store.load("memo:" + m.id, {});
    const fixed = {};
    for (const n of nums) for (const pl of m.players) if (n === me.num || pl.id === V.you) fixed[`${n}:${pl.id}`] = n === me.num && pl.id === V.you ? "○" : "×";
    for (const c of me.clues || []) if (c.mark) fixed[`${c.mark.num}:${c.mark.id}`] = c.mark.yes ? "○" : "×";
    const acc = new Map((me.accused || []).map(a => [`${a.num}:${a.id}`, true]));
    const table = h(
      "table",
      { class: "memo" },
      h("thead", null, h("tr", null, h("th", null, ""), m.players.map(pl => h("th", { title: pl.name }, h("span", null, pl.name.slice(0, 4)))))),
      h(
        "tbody",
        null,
        nums.map(n =>
          h(
            "tr",
            { class: n === me.num ? "mine" : "" },
            h("th", null, `囚${n}`),
            m.players.map(pl => {
              const k = `${n}:${pl.id}`;
              const f = fixed[k];
              const td = h("td", { class: (f ? "fixed " : "") + (acc.has(k) ? "acc" : "") }, f || memo[k] || "");
              if (!f)
                td.addEventListener("click", () => {
                  const cur = MARKS.indexOf(memo[k] || "");
                  memo[k] = MARKS[(cur + 1) % MARKS.length];
                  if (!memo[k]) delete memo[k];
                  store.save("memo:" + m.id, memo);
                  td.textContent = memo[k] || "";
                });
              return td;
            }),
          ),
        ),
      ),
    );
    p.append(
      h("div", { class: "card" }, h("h2", null, "メモ"), h("p", { class: "small muted" }, "マスを押すと ○ → × → △ → 空 と変わります。太字は確かな手がかり（自分・買った手がかり）。枠は自分の告発。この端末だけに残ります。"), h("div", { class: "memo-wrap" }, table)),
      h("div", { class: "card" }, h("h3", null, "自分の告発"), (me.accused || []).length ? h("ul", { class: "clues" }, me.accused.map(a => h("li", null, h("span", { class: "muted small" }, a.at + " "), `囚人${a.num}は ${nameOf(a.id)}`))) : h("p", { class: "muted small" }, "まだありません")),
      cluesCard(me),
    );
  });
}

// ── 記録（コインの表・これまでの結果・お知らせ） ──
function renderLog(m, me) {
  const key = [m.id, m.feed.at(-1)?.i, m.history.length, m.round?.step, JSON.stringify(m.coinsByNum || []), (me.mail || []).length].join("|");
  keyed("log", key, () => {
    const p = clear(panes.log);
    if (m.coinsByNum)
      p.append(h("div", { class: "card" }, h("h3", null, "番号ごとのコイン"), h("div", { class: "coin-grid" }, m.coinsByNum.map(x => h("span", { class: "coin-chip" + (x.num === me.num ? " mine" : "") }, h("small", null, `囚人${x.num}`), h("b", null, `🪙${x.coins}`))))));
    const past = [...m.history];
    if (m.round?.step === "reveal") past.push({ idx: m.round.idx, id: m.round.id, data: m.round.data, result: m.round.result });
    p.append(
      h(
        "div",
        { class: "card" },
        h("h3", null, "これまでの結果"),
        past.length
          ? h(
              "div",
              { class: "past" },
              past.map(x =>
                h(
                  "button",
                  { type: "button", class: "btn small", onclick: () => openModal(h("div", { class: "stack" }, h("h2", null, `${x.idx + 1}回目 ${D.challengeById(x.id).name}`), ROUNDS[x.id].result(ctxFor(V.match, V.match.me), x.result, x.idx))) },
                  `${x.idx + 1}. ${D.challengeById(x.id).name}`,
                ),
              ),
            )
          : h("p", { class: "muted small" }, "まだありません"),
      ),
    );
    if ((me.mail || []).length) p.append(h("div", { class: "card" }, h("h3", null, "密書（あなたの手紙と返事）"), [...me.mail].reverse().map(mailLine)));
    p.append(h("div", { class: "card" }, h("h3", null, "お知らせ"), h("ul", { class: "feed" }, [...m.feed].reverse().map(f => h("li", null, f.at ? h("span", { class: "muted small" }, f.at + " ") : null, f.text)))));
    p.append(h("div", { class: "row-btns" }, h("button", { type: "button", class: "btn", onclick: openMovie }, "▶ 遊び方ムービーをもう一度")));
    p.append(h("div", { class: "row-btns" }, h("button", { type: "button", class: "btn ghost", onclick: () => confirm("試合のとちゅうで部屋を出ますか？（同じ名前で入れば戻れます）") && client.leave() }, "部屋を出る")));
  });
}

// ── 小窓 ──
let modalStop = null;
function openModal(el, onClose = null) {
  modalStop?.();
  modalStop = onClose;
  const body = clear($("#modal-body"));
  body.append(el);
  $("#modal").hidden = false;
}
function closeModal() {
  modalStop?.();
  modalStop = null;
  $("#modal").hidden = true;
  clear($("#modal-body"));
}
/** 遊び方ムービーを自分だけで見る（待合室・記録から） */
function openMovie() {
  const mv = createMovie({ onDone: () => closeModal(), doneLabel: "閉じる" });
  openModal(h("div", { class: "stack" }, h("h2", null, "遊び方"), mv.el), mv.stop);
}
$("#modal-x").addEventListener("click", closeModal);
$("#modal").addEventListener("click", e => e.target === $("#modal") && closeModal());

// ── はじめに ──
if (client.seat) {
  $("#home").hidden = true;
  $("#room").hidden = false;
  $("#main").textContent = "つなぎ直しています…";
  client.resume();
} else showHome();
