// 囚人番号X：画面とサーバーの両方が使う決まりごと（質問・お題・品物・課題の説明）
//   サーバー（src/match.js）もこのファイルを import する。数や値段を変えるときはここだけ直す
//   ★公開する画面のファイルなので、PC の場所や参考にしたゲームの名前を書かない

export const GAME_NAME = "囚人番号X";
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const START_COINS = 10;

/** 事前の登録で聞く質問（試合ごとに REG_PICK 個を選ぶ・全員が同じ質問に答える） */
export const REG_PICK = 3;
export const REG_QUESTIONS = [
  { id: "color", q: "好きな色", opts: ["赤", "青", "緑", "黄色", "紫", "ピンク", "オレンジ", "黒", "白", "水色"] },
  { id: "food", q: "最近ハマってる食べ物", text: true },
  { id: "breakfast", q: "朝はパン派？ごはん派？", opts: ["パン", "ごはん", "食べない"] },
  { id: "season", q: "好きな季節", opts: ["春", "夏", "秋", "冬"] },
  { id: "want", q: "いま一番ほしいもの", text: true },
  { id: "game", q: "よく遊ぶゲーム", text: true },
  { id: "dislike", q: "苦手な食べ物", text: true },
  { id: "wake", q: "休みの日に起きる時間", opts: ["7時より前", "7〜9時", "9〜11時", "11〜13時", "13時より後"] },
  { id: "animal", q: "好きな動物", text: true },
  { id: "trip", q: "行ってみたいところ", opts: ["韓国", "台湾", "アメリカ", "ハワイ", "ヨーロッパ", "東南アジア", "北海道", "沖縄"] },
  { id: "drink", q: "よく飲むもの", opts: ["お茶", "水", "コーヒー", "紅茶", "ジュース", "炭酸", "エナドリ", "お酒"] },
  { id: "sleep", q: "ふだん寝る時間", opts: ["22時より前", "22〜24時", "0〜2時", "2〜4時", "4時より後"] },
  { id: "pet", q: "犬派？猫派？", opts: ["犬", "猫", "どっちも", "どっちも苦手"] },
  { id: "conv", q: "よく行くコンビニ", opts: ["セブン", "ファミマ", "ローソン", "ほか"] },
];
export const REG_TEXT_MAX = 10;
export const GENDERS = ["男子", "女子"];

/** 店の品物（値段はコイン） */
export const ITEMS = [
  { id: "ans", name: "登録の答え", price: 3, desc: "番号と質問を選ぶと、その番号の人が登録した答えが分かる" },
  { id: "gender", name: "性別くらべ", price: 4, desc: "2つの番号を選ぶと、同じ性別か ちがう性別かが分かる（自分の番号は選べない）" },
  { id: "name", name: "名前のヒント", price: 4, desc: "番号を選ぶと、その人の名前について本当のことが1つ分かる" },
  { id: "clear", name: "消去のヒント", price: 6, desc: "番号を選ぶと「その番号は〇〇さんではない」が1つ分かる" },
  { id: "check", name: "直接たしかめ", price: 15, desc: "「囚人〇は〇〇さん？」に はい／いいえ で答えてもらえる（1試合1回まで）", once: true },
  { id: "shield", name: "黙秘", price: 6, desc: "自分への「直接たしかめ」を1回だけ断る（持てるのは1つまで）" },
];
export const itemById = id => ITEMS.find(x => x.id === id) || null;

/** 点のつけ方（仮・遊んでみて直す） */
export const SCORE = {
  judgeHit: 2, // 判決で当てた
  accuseHit: 3, // 告発で当てた（＋残りのラウンド数）
  accuseMiss: -2, // 告発で外した
  hidden: 1, // 自分を外した人1人につき
};

/** 課題（ラウンド）。steps の秒は入力の持ち時間。全員が出したら早く進む */
export const CHALLENGES = [
  { id: "survey", name: "二択アンケート", how: "5つの二択に答えてね。答えは番号つきで全員に出るよ", reward: "答えた人に 3コイン", steps: [{ key: "input", sec: 45 }] },
  { id: "draw", name: "番号つき画廊", how: "お題の絵を描いてね。番号つきで並ぶよ", reward: "描いた人に 4コイン", steps: [{ key: "input", sec: 90 }] },
  { id: "vote", name: "一番〇〇な人", how: "お題に一番合う人に本名で投票してね。自分には入れられないよ", reward: "一番票を集めた人に入れた人に 3コイン（選ばれた人には入らない）", steps: [{ key: "input", sec: 30 }] },
  { id: "tower", name: "積み上げタワー", how: "こっそり 0〜5個積んでね。合計が限界をこえたら崩れて、一番多く積んだ番号は 3コイン失うよ", reward: "崩れなければ、積んだ数だけコイン", steps: [{ key: "input", sec: 30 }] },
  { id: "qbox", name: "匿名質問箱", how: "聞きたい番号を選んで質問を書いてね。そのあと、届いた質問に答えるよ（ウソもOK）", reward: "答えた人に 3コイン", steps: [{ key: "ask", sec: 60 }, { key: "answer", sec: 60 }] },
  { id: "minority", name: "少数派が勝ち", how: "AかBを選んでね。少ないほうを選んだ人の勝ち", reward: "少ないほうに 5コイン（同じ数なら全員 1コイン）", steps: [{ key: "input", sec: 30 }] },
  { id: "write", name: "手書き", how: "お題の言葉を手で書いてね。書き順もあとで再生されるよ", reward: "書いた人に 3コイン", steps: [{ key: "input", sec: 40 }] },
  { id: "dilemma", name: "囚人のジレンマ", how: "相手の番号と組になって「協力」か「裏切り」を選んでね", reward: "2人とも協力 3・裏切った人 5／裏切られた人 0・2人とも裏切り 1", steps: [{ key: "input", sec: 30 }] },
  { id: "twothirds", name: "平均の3分の2", how: "0〜100の数を1つ選んでね。全員の平均の3分の2に一番近い人の勝ち", reward: "一番近い人に 5コイン", steps: [{ key: "input", sec: 30 }] },
  // ── 3D（動く課題）。play のあいだは、みんなの位置をサーバーが動かして配る ──
  { id: "paint", name: "陣取り", how: "歩いた線で囲むと、中が全部自分の色になるよ。ほかの人の線を踏むと、その線は消える", reward: "塗った広さに応じてコイン", steps: [{ key: "play", sec: 63 }], rt: true },
  { id: "dark", name: "消灯後", how: "停電した夜の監獄でかくれんぼ。鬼は後ろから近づいて「おどかす」。逃げる人はライトで照らせるけど、光ると見つかりやすい", reward: "逃げ切ったら 5コイン・鬼は捕まえた数×2", steps: [{ key: "play", sec: 78 }], rt: true },
  { id: "blend", name: "まぎれ込み", how: "中庭のコンピュータの囚人にまぎれて、作業場所で作業してね。看守は怪しい囚人を「捕まえる」。まちがえると少し動けない", reward: "作業1つ 1コイン（3つまで）・捕まらなければ 3コイン・看守は捕まえた数×3", steps: [{ key: "play", sec: 93 }], rt: true },
  { id: "greed", name: "欲ばり金庫", how: "手持ちのコインから好きなだけ入れてね。2倍になって返ってくるけど、一番多く入れた人（同じ額ならその全員）は半分しか返ってこないよ", reward: "入れた分が2倍（一番の人は半分）", steps: [{ key: "input", sec: 40 }], last: true },
];
export const challengeById = id => CHALLENGES.find(c => c.id === id) || null;
export const DEFAULT_ROUNDS = ["survey", "draw", "paint", "vote", "tower", "dark", "qbox", "blend", "write", "greed"];

// ── 3D（動く課題）の決まり ──
export const TICK_MS = 160; // サーバーが1マス動かす間隔（全員同じ速さ・4方向だけ）
export const START_SEC = 3; // はじめの「よーい」（だれも動けない）
export const DARK_FREEZE_SEC = 5; // 消灯後: 鬼はさらにこの秒数だけ動けない（逃げる時間）
export const DARK_BATTERY_SEC = 40; // ライトの電池（つけっぱなしで何秒もつか）
export const BLEND_TASK_SEC = 3; // まぎれ込み: 作業場所に止まって何秒で作業1つ
export const BLEND_STUN_SEC = 3; // まぎれ込み: コンピュータを捕まえたら動けない秒数
export const BLEND_SPOTS = ["洗濯場", "食堂", "図書室", "運動場", "掃除用具"];
/** 陣取りの色（囚人番号ごと） */
export const NUM_COLORS = ["#777", "#e5484d", "#3e8cf0", "#30a46c", "#f5d90a", "#8e4ec6", "#ff8b3d", "#12a594", "#e93d82"];

/** 持ち時間（秒）。説明はみんなが「わかった」を押せば、待たずに進む */
export const MOVIE_SEC = 150; // はじめの説明ムービー
export const INTRO_SEC = 20; // 課題ごとの説明
export const MID_SHOP_SEC = 45; // 途中のお買い物（2回）
export const FINAL_SHOP_SEC = 75; // 最後のお買い物
/** 途中のお買い物は「何回目の課題のあと」か（課題の数の3分の1・3分の2のところ。最後のお買い物は別） */
export function shopPlan(R) {
  if (R < 2) return [];
  const a = Math.max(1, Math.round(R / 3));
  const b = Math.round((2 * R) / 3);
  return b > a && b < R ? [a, b] : [a];
}
export const JUDGE_SEC = 120;
export const REGISTER_SEC = 120;

// ── お題 ──
export const SURVEY_PICK = 5;
export const SURVEY_POOL = [
  ["朝型", "夜型"],
  ["山", "海"],
  ["犬", "猫"],
  ["ラーメン", "うどん"],
  ["夏", "冬"],
  ["甘いもの", "しょっぱいもの"],
  ["インドア", "アウトドア"],
  ["電話", "チャット"],
  ["計画を立てる", "行き当たりばったり"],
  ["好物は先に食べる", "好物は最後に食べる"],
  ["目玉焼きは しょうゆ", "目玉焼きは ソース"],
  ["映画は字幕", "映画は吹き替え"],
  ["お風呂は朝", "お風呂は夜"],
  ["紙の本", "電子の本"],
  ["ひとりで行動", "みんなで行動"],
  ["寒がり", "暑がり"],
  ["つぶあん", "こしあん"],
  ["右利き", "左利き"],
  ["スマホは iPhone", "スマホは Android"],
  ["ゲームは ソロ", "ゲームは みんなで"],
  ["きれい好き", "散らかしがち"],
  ["メールの返事は すぐ", "メールの返事は あとで"],
];
export const DRAW_PROMPTS = ["自分の部屋", "最後に食べたもの", "好きな動物", "理想の休日", "自分の顔", "いまの宝物", "好きな食べ物", "最近うれしかったこと", "子どものころの夢", "脱獄の作戦", "朝ごはん", "行ってみたい場所"];
export const WRITE_WORDS = ["おはよう", "ありがとう", "監獄", "脱獄", "囚人番号", "いただきます", "おやすみ", "東京タワー", "あいうえお", "これお前だろ", "ごちそうさま", "こんにちは"];
export const VOTE_PROMPTS = [
  "一番寝坊しそうな人",
  "一番ゲームがうまそうな人",
  "一番お金持ちになりそうな人",
  "一番ウソがうまそうな人",
  "一番先に脱獄しそうな人",
  "怒らせたら一番こわい人",
  "一番モテそうな人",
  "一番料理がうまそうな人",
  "一番迷子になりそうな人",
  "一番夜ふかししてそうな人",
  "一番お化け屋敷で叫びそうな人",
  "無人島に一緒に行きたい人",
];
export const MINORITY_PROMPTS = [
  ["行くなら？", "山", "海"],
  ["どっち？", "赤", "青"],
  ["選ぶなら？", "右", "左"],
  ["食べるなら？", "パン", "ごはん"],
  ["どっち？", "A", "B"],
  ["住むなら？", "都会", "田舎"],
  ["なるなら？", "看守", "囚人"],
  ["飼うなら？", "犬", "猫"],
  ["どっち？", "朝", "夜"],
  ["押すなら？", "○", "×"],
];
export const QBOX_FALLBACK = ["初めて買ったゲームは？", "最近笑ったことは？", "子どものころの習い事は？", "好きだった給食は？", "最近買ったものは？", "休みの日は何してる？", "得意な料理は？", "最近見た夢は？"];
export const QBOX_MAX = 60; // 質問・答えの文字数

export const TOWER_MAX = 5;
export const TOWER_PENALTY = 3;
/** 積み上げタワーの限界（人数 × 2.5 の切り捨て） */
export const towerLimit = n => Math.floor(n * 2.5);

// ── 絵・手書き ──
export const ART_SIZE = 1000; // 座標は 0〜1000 の整数
export const ART_MAX_POINTS = 4000; // 1枚の点の数の上限（送る大きさを抑える）
export const ART_MAX_STROKES = 400;
export const ART_COLORS = ["#1b1b1f", "#e0412f", "#2f6fe0", "#2f9e57"];
