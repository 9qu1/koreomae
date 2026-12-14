// 囚人番号X：課題ごとの説明（動く3コマ）。課題の前に、みんなが「わかった」を押すまで出す
//   howtoCard(id) → { el, stop() }。3コマを自動でくり返す（押すと次のコマ）
//   ★自作の小さな部品だけで描く（実際の画面に近い形：番号の札・結果の行・十字ボタン）
import { h } from "./dom.js?v=3013fd2";
import { challengeById, NUM_COLORS } from "./shared/data.js?v=3013fd2";
import { drawSvg } from "./movie.js?v=3013fd2";

const tag = (n, cls = "") => h("span", { class: "num-tag " + cls }, n === 0 ? "コンピュータ" : `囚人${n}`);
const pill = (t, cls = "") => h("span", { class: "ht-pill " + cls }, t);
const bubble = t => h("div", { class: "mv-bubble l mv-pop d1" }, t);
const row = (...k) => h("div", { class: "ht-row" }, k);
const col = (...k) => h("div", { class: "ht-col" }, k);
const coin = t => h("span", { class: "ht-coin mv-pop d2" }, t);
const pad = () => h("div", { class: "ht-pad" }, ["▲", "◀", "▶", "▼"].map(x => h("span", null, x)));
/** マス目（陣取りの説明）: cells は "0"=空き "1"=陣地 "2"=線 の文字の並び（6×6） */
const grid = (frames, cls = "") =>
  h(
    "div",
    { class: "ht-grid " + cls },
    Array.from({ length: 36 }, (_, i) =>
      h(
        "span",
        { style: frames.map((f, k) => `--c${k}:${f[i] === "1" ? NUM_COLORS[2] : f[i] === "2" ? "#9cc3f7" : "#3a3d47"}`).join(";") },
      ),
    ),
  );

const runner = (n, cls = "") => h("span", { class: "ht-runner " + cls }, String(n));

const H = {
  portrait: [
    ["ひそかに決まった1人（本名）の似顔絵を描く", () => col(h("p", { class: "ht-note" }, "あなたは「Bさん」を描いてね（ひみつ）"), drawSvg("M50 20 a 22 22 0 1 0 0.1 0 M38 40 L40 42 M60 40 L62 42 M40 62 Q50 70 60 62", "--d:.6s"))],
    ["番号つきの絵を見て、だれの似顔絵か当てる", () => row(col(drawSvg("M50 20 a 22 22 0 1 0 0.1 0 M40 62 Q50 70 60 62", "--d:0s"), tag(3)), h("span", { class: "ht-pill on tap" }, "Bさん？"))],
    ["描いた番号は、その人ではない！", () => col(h("p", { class: "ht-note" }, "囚人3 が描いたのは Bさん → 囚人3 は Bさんではない"), coin("当てた数だけ 🪙"))],
  ],
  oddword: [
    ["1つの番号だけ、お題が少しちがう（自分も分からない）", () => row(col(h("b", null, "りんご"), tag(1)), col(h("b", null, "りんご"), tag(2)), col(h("b", { class: "bad" }, "なし"), tag(3)))],
    ["お題についての一言を、番号つきで出す", () => col(row(tag(1), h("b", null, " 赤い")), row(tag(3), h("b", null, " シャリシャリ")))],
    ["ちがう番号を投票で当てる", () => col(bubble("シャリシャリって なしっぽくない？"), coin("当てたら 🪙3・逃げきったら 🪙5"))],
  ],
  twolie: [
    ["自分のことを3つ書いて、1つだけウソにする", () => col(h("p", { class: "ht-note" }, "1. ラーメンが好き"), h("p", { class: "ht-note" }, "2. 海外に行ったことがある"), h("p", { class: "ht-note bad" }, "3. 左利き（ウソ）"))],
    ["ほかの番号のウソを当てる", () => row(tag(4), h("span", { class: "ht-pill on tap" }, "3がウソ！"))],
    ["本当の2つは、知っている人なら分かる", () => col(bubble("海外行ったことあるのって あの人だけじゃん"), coin("当てた数・だませた数だけ 🪙"))],
  ],
  letters: [
    ["番号を選んで、匿名の手紙を3通まで", () => row(tag(2), h("span", { class: "ht-fly" }, "✉"), tag(6))],
    ["届いた手紙には返事を書ける", () => col(h("p", { class: "ht-note" }, "囚人2から: 組まない？"), h("p", { class: "ht-note mv-pop d1" }, "返事: いいよ"))],
    ["中身は2人だけ。だれがだれに送ったかは出る", () => col(row(tag(2), " → ", tag(6), h("span", { class: "badge" }, "返事あり")), coin("1通 🪙1・返事 🪙1"))],
  ],
  map: [
    ["2本の軸の地図に、自分の点を置く", () => h("div", { class: "ht-map" }, h("span", { class: "x0" }, "甘い"), h("span", { class: "x1" }, "辛い"), h("i", { class: "d1" }, "3"))],
    ["全員の点が番号つきで出る", () => h("div", { class: "ht-map" }, h("span", { class: "x0" }, "甘い"), h("span", { class: "x1" }, "辛い"), h("i", { class: "d1" }, "3"), h("i", { class: "d2" }, "1"), h("i", { class: "d3" }, "5"))],
    ["好みの組み合わせで当てる", () => col(bubble("辛いの好きで夜型って あいつしかいない"))],
  ],
  redlight: [
    ["看守が後ろを向いているあいだに進む", () => h("div", { class: "ht-rl" }, h("b", { class: "ht-guard back" }, "看守"), runner(1, "go"), runner(2, "go2"))],
    ["振り向いたら止まる！ 動くとスタートへ", () => h("div", { class: "ht-rl" }, h("b", { class: "ht-guard look" }, "看守"), runner(1, "stop"), runner(2, "back"), h("span", { class: "ht-boo mv-pop d1" }, "うわっ"))],
    ["早くゴールした順にコイン", () => col(row(pad(), h("p", { class: "ht-note" }, "十字ボタン・矢印キー")), coin("1位 🪙6・2位 🪙4・3位 🪙3"))],
  ],
  zombie: [
    ["はじめは1人だけゾンビ（少し待ってから動く）", () => h("div", { class: "ht-zb" }, h("span", { class: "z" }), h("span", { class: "hu" }), h("span", { class: "hu b" }))],
    ["ゾンビのとなりに行くと、ゾンビになる", () => h("div", { class: "ht-zb near" }, h("span", { class: "z" }), h("span", { class: "hu" }), h("b", { class: "ht-boo mv-pop d2" }, "ぎゃー"))],
    ["最後まで人間なら 🪙6・ゾンビは仲間にした数×2", () => col(row(pad(), h("p", { class: "ht-note" }, "悲鳴で、だれが何番かバレるかも")))],
  ],
  mud: [
    ["向いている方へ泥だんごを投げる", () => h("div", { class: "ht-mud" }, runner(1), h("span", { class: "ball" }), runner(4, "far"))],
    ["当たった人は少し動けない", () => h("div", { class: "ht-mud" }, runner(1), runner(4, "far hit"), h("b", { class: "ht-boo mv-pop d1" }, "いてっ"))],
    ["当てた数だけコイン・一番当てた人に 🪙3", () => col(row(pad(), h("span", { class: "ht-pill on" }, "投げる")), h("p", { class: "ht-note" }, "パソコンはスペースキーでも"))],
  ],
  ice: [
    ["氷の床が外がわから崩れていく", () => h("div", { class: "ht-ice" }, Array.from({ length: 25 }, (_, i) => h("span", { class: [0, 4, 20, 24].includes(i) ? "gone" : [1, 5, 9].includes(i) ? "crack" : "" })))],
    ["人にぶつかると押せる（押した先が穴なら落ちる）", () => row(runner(2), h("b", null, " → "), runner(5, "fall"))],
    ["長く残った順に 🪙6・4・3", () => col(row(pad(), h("p", { class: "ht-note" }, "赤い氷はすぐ落ちる！")))],
  ],
  treasure: [
    ["相棒の宝は見えるけど、自分の宝は見えない", () => row(col(h("span", { class: "ht-chest" }, "🧰"), h("p", { class: "ht-note" }, "囚人4 の宝")), h("p", { class: "ht-note" }, "（自分の宝はどこ？）"))],
    ["VC で教え合う（相棒は番号しか分からない）", () => col(bubble("囚人4！ Cの看板の右にあるよ！"))],
    ["声で教えると、正体がバレるかも", () => col(h("p", { class: "ht-note" }, "見つけたら 🪙5・相棒に 🪙3"), row(pad()))],
  ],
  survey: [
    ["5つの二択に答える", () => row(pill("朝型", "on tap"), pill("夜型"))],
    ["答えは番号つきで全員に出る", () => col(row(h("b", null, "朝型"), tag(1), tag(3)), row(h("b", null, "夜型"), h("span", { class: "mv-pop d1" }, tag(2))))],
    ["雑談とつなげて当てる", () => col(bubble("夜型って言ってたの だれだっけ？"))],
  ],
  draw: [
    ["お題の絵を描く（指でもマウスでも）", () => row(drawSvg("M20 70 L50 30 L80 70 Z M30 70 L30 95 L70 95 L70 70", "--d:.2s"))],
    ["番号つきで並ぶ", () => row(col(drawSvg("M20 60 Q50 10 80 60 Z", "--d:0s"), tag(2)), col(drawSvg("M15 90 L50 20 L85 90", "--d:.3s"), tag(4)))],
    ["絵のクセで「これお前だろ！」", () => col(bubble("この家の描き方、ぜったい あいつ"))],
  ],
  vote: [
    ["お題に合う人に本名で投票（自分には入れられない）", () => row(pill("Aさん"), pill("Bさん", "on tap"), pill("Cさん"))],
    ["だれがだれに入れたかが番号で出る", () => col(row(tag(2), " → ", h("b", null, "Bさん")), row(tag(4), " → ", h("b", null, "Cさん")))],
    ["入れた相手＝その番号の人ではない", () => col(h("p", { class: "ht-note" }, "囚人2 は Bさんではない！"), coin("一番の人に入れた番号に 🪙3"))],
  ],
  tower: [
    ["こっそり 0〜5個 積む", () => h("div", { class: "ht-tower" }, Array.from({ length: 6 }, (_, i) => h("span", { style: `--i:${i}` })))],
    ["合計が限界をこえたら崩れる", () => h("div", { class: "ht-tower fell" }, Array.from({ length: 8 }, (_, i) => h("span", { style: `--i:${i}` })))],
    ["崩れたら、一番多く積んだ番号が −3", () => col(row(tag(3), h("b", { class: "bad" }, " 5個 → −3")), coin("崩れなければ積んだ数だけ 🪙"))],
  ],
  qbox: [
    ["聞きたい番号に質問を送る", () => row(tag(2), h("span", { class: "ht-fly" }, "✉"), tag(5))],
    ["届いた質問に答える（ウソもOK）", () => col(h("p", { class: "ht-note" }, "Q. 最近ハマってることは？"), h("p", { class: "ht-note mv-pop d1" }, "A. ゲーム"))],
    ["Q と A が番号つきで出る", () => col(row(tag(2), " → ", tag(5)), h("p", { class: "ht-note" }, "A. ゲーム"))],
  ],
  minority: [
    ["AかBを選ぶ", () => row(pill("山", "on tap"), pill("海"))],
    ["少ないほうを選んだ人の勝ち", () => row(col(h("b", null, "山 3人"), row(tag(1), tag(3), tag(4))), col(h("b", { class: "good" }, "海 1人"), h("span", { class: "mv-pop d1" }, tag(2))))],
    ["少数派に 🪙5（同じ数なら全員 🪙1）", () => coin("囚人2 🪙+5")],
  ],
  write: [
    ["同じ言葉を手で書く", () => row(drawSvg("M20 30 L80 30 M50 30 L50 90 M30 60 L70 60", "--d:.1s"))],
    ["書き順を再生できる", () => row(drawSvg("M20 30 L80 30 M50 30 L50 90 M30 60 L70 60", "--d:.1s"), h("span", { class: "ht-note" }, "▶ 書き順"))],
    ["字のクセで当てる", () => col(bubble("この「お」の書き方…"))],
  ],
  dilemma: [
    ["相手の番号と組になる（相手はだれか分からない）", () => row(tag(1), h("b", null, " × "), tag(4))],
    ["協力か裏切りかを選ぶ", () => h("table", { class: "ht-table" }, h("tr", null, h("th", null, ""), h("th", null, "相手 協力"), h("th", null, "相手 裏切り")), h("tr", null, h("th", null, "自分 協力"), h("td", null, "3 / 3"), h("td", null, "0 / 5")), h("tr", null, h("th", null, "自分 裏切り"), h("td", null, "5 / 0"), h("td", null, "1 / 1")))],
    ["裏切るタイプか見ぬく", () => col(bubble("囚人4 また裏切ってる…"))],
  ],
  twothirds: [
    ["0〜100 の数を1つ選ぶ", () => row(h("b", { class: "ht-big" }, "33"))],
    ["全員の平均の 3分の2 に一番近い人の勝ち", () => col(h("p", { class: "ht-note" }, "平均 45 → 3分の2 は 30"), row(tag(2), h("b", { class: "good" }, " 33 がいちばん近い")))],
    ["読み合いの深さが出る", () => coin("いちばん近い人に 🪙5")],
  ],
  greed: [
    ["手持ちのコインから好きなだけ入れる", () => row(h("span", { class: "ht-big" }, "🪙 → 🏦"))],
    ["2倍になって返ってくる", () => row(tag(1), h("b", { class: "good" }, " 5枚 → 10枚"))],
    ["でも、一番多く入れた人は半分！", () => row(tag(3), h("b", { class: "bad" }, " 8枚 → 4枚"))],
  ],
  paint: [
    ["自分の陣地から外に出ると、線が引ける", () => grid(["000000011220011020002220000000000000"], "anim1")],
    ["陣地に戻ると、囲んだ中が全部自分の色に", () => grid(["000000011220011020002220000000000000", "000000011110011110001110000000000000"], "anim2")],
    ["ほかの人の線を踏むと、その線は消える・塗った広さでコイン", () => col(row(pad(), h("p", { class: "ht-note" }, "十字ボタン・矢印キー（4方向）／画面をなぞると向きが回る")))],
  ],
  dark: [
    ["停電した監獄でかくれんぼ。鬼は最初 5秒 動けない", () => h("div", { class: "ht-dark" }, h("span", { class: "ht-me" }), h("span", { class: "ht-oni" }))],
    ["鬼は隣の人を「おどかす」で捕まえる", () => h("div", { class: "ht-dark near" }, h("span", { class: "ht-me" }), h("span", { class: "ht-oni" }), h("b", { class: "ht-boo mv-pop d2" }, "わっ！"))],
    ["ライトで遠くまで見えるけど、光るので見つかりやすい", () => col(row(pad(), h("span", { class: "ht-pill on" }, "🔦 ライト")), h("p", { class: "ht-note" }, "逃げ切ったら 🪙5・鬼は捕まえた数×2"))],
  ],
  blend: [
    ["コンピュータの囚人にまぎれる（見た目は同じ・番号なし）", () => h("div", { class: "ht-crowd" }, Array.from({ length: 9 }, (_, i) => h("span", { class: i === 4 ? "me" : "", style: `--i:${i}` })))],
    ["作業場所に 3秒 止まると作業1つ（3つまで）", () => col(h("div", { class: "ht-spot" }, "洗濯場"), h("div", { class: "arena-prog show ht-prog" }, h("span")))],
    ["看守は怪しい人を「捕まえる」。コンピュータなら 3秒 動けない", () => col(row(pad(), h("span", { class: "ht-pill blue" }, "捕まえる")), h("p", { class: "ht-note" }, "作業1つ 🪙1・逃げ切り 🪙3・看守は捕まえた数×3"))],
  ],
};

export function howtoCard(id) {
  const c = challengeById(id);
  const frames = H[id] || [];
  let i = 0;
  let timer = 0;
  const stageEl = h("div", { class: "ht-stage" });
  const capEl = h("p", { class: "ht-cap" });
  const dots = frames.map(() => h("span"));
  const show = k => {
    clearTimeout(timer);
    i = ((k % frames.length) + frames.length) % frames.length;
    const [cap, build] = frames[i];
    stageEl.textContent = "";
    stageEl.append(build());
    capEl.textContent = `${i + 1}. ${cap}`;
    dots.forEach((d, j) => d.classList.toggle("on", j === i));
    timer = setTimeout(() => show(i + 1), 3600);
  };
  stageEl.addEventListener("click", () => show(i + 1));
  const el = h("div", { class: "howto-card" }, h("h2", null, c.name), stageEl, capEl, h("div", { class: "ht-dots" }, dots), h("p", { class: "small muted" }, c.how), h("p", { class: "small reward" }, "🪙 ", c.reward));
  if (frames.length) show(0);
  return { el, stop: () => clearTimeout(timer) };
}

// ── トップページの「ゲームのようす」: 課題の動く3コマを、課題を変えながら自動で流しつづける ──
//   音なし・押すと次へ・下の札で好きな課題に飛べる。画面が見えていないあいだは止まる
export const SHOW_ORDER = ["paint", "portrait", "zombie", "draw", "redlight", "oddword", "dark", "twolie", "mud", "survey", "treasure", "map", "blend", "letters", "ice", "tower", "vote", "qbox", "write", "minority", "dilemma", "greed", "twothirds"];
export function createShowcase({ frameMs = 2600 } = {}) {
  let ci = 0;
  let fi = 0;
  let timer = 0;
  const stageEl = h("div", { class: "ht-stage show-stage" });
  const nameEl = h("p", { class: "show-name" });
  const capEl = h("p", { class: "ht-cap show-cap" });
  const chips = SHOW_ORDER.map((id, k) => {
    const c = challengeById(id);
    const b = h("button", { type: "button", class: "show-chip" + (c.rt ? " is3d" : "") }, c.name);
    b.addEventListener("click", () => go(k, 0));
    return b;
  });
  const go = (k, f) => {
    clearTimeout(timer);
    ci = ((k % SHOW_ORDER.length) + SHOW_ORDER.length) % SHOW_ORDER.length;
    fi = f;
    const id = SHOW_ORDER[ci];
    const c = challengeById(id);
    const frames = H[id];
    const [cap, build] = frames[fi];
    stageEl.textContent = "";
    stageEl.append(build());
    nameEl.textContent = "";
    nameEl.append(h("span", { class: "show-kind" + (c.rt ? " is3d" : "") }, c.rt ? "3D" : "2D"), " ", c.name);
    capEl.textContent = cap;
    chips.forEach((b, j) => b.classList.toggle("on", j === ci));
    timer = setTimeout(tick, frameMs);
  };
  const tick = () => {
    if (document.hidden || !el.isConnected) {
      timer = setTimeout(tick, 1000); // 見えていないあいだは進めない
      return;
    }
    const n = H[SHOW_ORDER[ci]].length;
    if (fi + 1 < n) go(ci, fi + 1);
    else go(ci + 1, 0);
  };
  stageEl.addEventListener("click", () => tick());
  const el = h("section", { class: "card showcase", "aria-label": "ゲームのようす" }, h("p", { class: "sub" }, "こんな課題で、正体をあばく"), nameEl, stageEl, capEl, h("div", { class: "show-chips" }, chips));
  go(0, 0);
  return { el, stop: () => clearTimeout(timer) };
}
