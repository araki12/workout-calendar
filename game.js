// ガチャ・コイン機能。app.js より先に読み込まれ、app.js の initGame() から初期化される。
const GACHA_COST = 50;
const GACHA_COST_10 = 450;
const DAY_BONUS = 10;
const PR_BONUS = 10;

const RARITY = {
  N: { weight: 60, refund: 10, color: "#6b7280" },
  R: { weight: 28, refund: 25, color: "#3b82f6" },
  SR: { weight: 10, refund: 60, color: "#a855f7" },
  SSR: { weight: 2, refund: 150, color: "#f59e0b" },
};

const LIGHT = { card: "#ffffff", text: "#222222", border: "#dddddd", muted: "#666666", onAccent: "#ffffff" };
const theme = (id, rarity, name, vars) => ({ id, type: "theme", rarity, name, vars: { ...LIGHT, ...vars } });
const title = (id, rarity, name) => ({ id, type: "title", rarity, name });

const DEFAULT_THEME = "theme-classic";
const ITEMS = [
  theme(DEFAULT_THEME, "N", "クラシックブルー", { accent: "#2563eb", soft: "#dbeafe", bg: "#f4f5f7" }),
  theme("theme-mint", "N", "ミント", { accent: "#0d9488", soft: "#ccfbf1", bg: "#f0fdfa" }),
  theme("theme-sunset", "R", "夕焼け", { accent: "#f97316", soft: "#ffedd5", bg: "#fff7ed" }),
  theme("theme-forest", "R", "フォレスト", { accent: "#16a34a", soft: "#dcfce7", bg: "#f0fdf4" }),
  theme("theme-sakura", "R", "さくら", { accent: "#ec4899", soft: "#fce7f3", bg: "#fdf2f8" }),
  theme("theme-dark", "SR", "ダーク", {
    accent: "#60a5fa", soft: "#1e3a5f", bg: "#0f172a", card: "#1e293b", text: "#e2e8f0", border: "#334155", muted: "#94a3b8", onAccent: "#0f172a",
  }),
  theme("theme-neon", "SR", "ネオン", {
    accent: "#a3e635", soft: "#365314", bg: "#0a0a0a", card: "#171717", text: "#f5f5f5", border: "#404040", muted: "#a3a3a3", onAccent: "#111111",
  }),
  theme("theme-gold", "SSR", "ゴールド", {
    accent: "#eab308", soft: "#422006", bg: "#1c1917", card: "#292524", text: "#fafaf9", border: "#57534e", muted: "#a8a29e", onAccent: "#1c1917",
  }),
  title("title-rookie", "N", "駆け出しトレーニー"),
  title("title-gym", "N", "今日もジムへ"),
  title("title-keep", "R", "継続は力なり"),
  title("title-protein", "R", "プロテインの申し子"),
  title("title-iron", "SR", "鉄の意志"),
  title("title-chest", "SR", "大胸筋の覇者"),
  title("title-legend", "SSR", "伝説のマッスル"),
];
const itemById = (id) => ITEMS.find((i) => i.id === id);
const GACHA_POOL = ITEMS.filter((i) => i.id !== DEFAULT_THEME);

const PRESETS = {
  chest: ["ベンチプレス", "ダンベルフライ", "腕立て伏せ", "インクラインプレス", "ディップス"],
  shoulder: ["ショルダープレス", "サイドレイズ", "フロントレイズ", "リアレイズ", "アップライトロウ"],
  arm: ["アームカール", "ハンマーカール", "トライセプスエクステンション", "ナローグリップ腕立て", "プレスダウン"],
  back: ["デッドリフト", "ラットプルダウン", "ベントオーバーロウ", "懸垂", "シーテッドロウ"],
  leg: ["スクワット", "レッグプレス", "ランジ", "ルーマニアンデッドリフト", "カーフレイズ"],
  other: ["プランク", "クランチ", "レッグレイズ", "バーピー"],
};

const rand = (n) => Math.floor(Math.random() * n);
function weightedPick(list, weightOf) {
  let r = Math.random() * list.reduce((s, x) => s + weightOf(x), 0);
  for (const x of list) {
    r -= weightOf(x);
    if (r < 0) return x;
  }
  return list[list.length - 1];
}

function ensureGame() {
  data.game = { spent: 0, bonus: 0, items: {}, theme: DEFAULT_THEME, title: null, ...data.game };
  data.game.items[DEFAULT_THEME] ||= 1;
}

// 獲得コインは記録から毎回計算する（削除すれば減るので、追加→削除の水増しができない）
function earnedCoins() {
  let coins = 0;
  const best = new Map();
  for (const k of sortedDates()) {
    coins += DAY_BONUS;
    for (const e of data.entries[k]) {
      const volume = Math.max(e.weight, 1) * e.reps * e.sets;
      coins += 5 + Math.min(20, Math.floor(volume / 100));
      const useWeight = e.weight > 0;
      const id = `${norm(e.name)}|${useWeight}`;
      const v = useWeight ? e.weight : e.reps;
      if (best.has(id) && v > best.get(id)) coins += PR_BONUS;
      best.set(id, Math.max(best.get(id) || 0, v));
    }
  }
  return coins;
}
const coinBalance = () => earnedCoins() + data.game.bonus - data.game.spent;

// ---- メニューガチャ ----
function buildPool() {
  const pool = new Map();
  for (const k of sortedDates()) {
    for (const e of data.entries[k]) if (e.name) pool.set(norm(e.name), { name: e.name, category: e.category, custom: e.custom, last: e });
  }
  for (const [category, names] of Object.entries(PRESETS)) {
    names.forEach((name) => {
      if (!pool.has(norm(name))) pool.set(norm(name), { name, category, custom: category === "other" ? "体幹" : "", last: null });
    });
  }
  return [...pool.values()];
}

// 最近やっていない部位ほど出やすくする
function daysSinceByCategory() {
  const since = {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (const k of sortedDates().reverse()) {
    const days = Math.round((today - new Date(`${k}T00:00:00`)) / 864e5);
    for (const e of data.entries[k]) since[catOf(e.category).id] ??= days;
  }
  CATEGORIES.forEach((c) => (since[c.id] ??= 14));
  return since;
}

function drawMenu(count = 3) {
  const pool = buildPool();
  const since = daysSinceByCategory();
  const picks = [];
  for (let i = 0; i < count; i++) {
    const cands = CATEGORIES.map((c) => ({
      w: 1 + Math.min(since[c.id], 14),
      items: pool.filter((p) => catOf(p.category).id === c.id && !picks.includes(p)),
    })).filter((x) => x.items.length);
    if (!cands.length) break;
    const cat = weightedPick(cands, (x) => x.w);
    picks.push(cat.items[rand(cat.items.length)]);
  }
  return picks;
}

function renderMenuResult(picks) {
  const box = $("menuResult");
  box.innerHTML = "";
  picks.forEach((p) => {
    const entry = p.last
      ? { category: p.category, custom: p.custom, name: p.name, weight: p.last.weight, reps: p.last.reps, sets: p.last.sets }
      : { category: p.category, custom: p.custom, name: p.name, weight: 0, reps: 10, sets: 3 };
    const li = document.createElement("li");
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.style.background = catOf(p.category).color;
    tag.textContent = p.category === "other" && p.custom ? p.custom : catOf(p.category).label;
    const info = document.createElement("span");
    info.className = "info";
    info.textContent = `${p.name}  ${p.last ? "前回 " : "目安 "}${fmtEntry(entry)}`;
    li.append(tag, info, button("記録する", () => openDialog(entry, null)));
    box.appendChild(li);
  });
}

// ---- アイテムガチャ ----
function rollItem() {
  const rarities = Object.keys(RARITY).filter((r) => GACHA_POOL.some((i) => i.rarity === r));
  const rarity = weightedPick(rarities, (r) => RARITY[r].weight);
  const items = GACHA_POOL.filter((i) => i.rarity === rarity);
  return items[rand(items.length)];
}

function pull(times, cost) {
  if (coinBalance() < cost) {
    alert("コインが足りません。トレーニングを記録して貯めましょう！");
    return;
  }
  const g = data.game;
  g.spent += cost;
  const results = [];
  for (let i = 0; i < times; i++) {
    const item = rollItem();
    const had = g.items[item.id] || 0;
    g.items[item.id] = had + 1;
    if (had > 0) g.bonus += RARITY[item.rarity].refund;
    results.push({ item, isNew: had === 0 });
  }
  save();
  renderGame();
  const box = $("itemResult");
  box.innerHTML = "";
  results.forEach(({ item, isNew }) => {
    const li = document.createElement("li");
    li.append(rarityBadge(item.rarity));
    const info = document.createElement("span");
    info.className = "info";
    info.textContent = `${item.name}（${item.type === "theme" ? "テーマ" : "称号"}）`;
    li.appendChild(info);
    const note = document.createElement("span");
    note.className = isNew ? "pr" : "note";
    note.textContent = isNew ? "NEW!" : `かぶり +${RARITY[item.rarity].refund}コイン`;
    li.appendChild(note);
    box.appendChild(li);
  });
}

function rarityBadge(rarity) {
  const b = document.createElement("span");
  b.className = "tag";
  b.style.background = RARITY[rarity].color;
  b.textContent = rarity;
  return b;
}

// ---- 表示 ----
function applyTheme() {
  const t = itemById(data.game.theme) || itemById(DEFAULT_THEME);
  const s = document.documentElement.style;
  const v = t.vars;
  s.setProperty("--accent", v.accent);
  s.setProperty("--soft", v.soft);
  s.setProperty("--bg", v.bg);
  s.setProperty("--card", v.card);
  s.setProperty("--text", v.text);
  s.setProperty("--border", v.border);
  s.setProperty("--muted", v.muted);
  s.setProperty("--on-accent", v.onAccent);
  document.querySelector('meta[name="theme-color"]').setAttribute("content", v.accent);
}

function renderCollection() {
  const box = $("collection");
  box.innerHTML = "";
  const g = data.game;
  ITEMS.forEach((item) => {
    const count = g.items[item.id] || 0;
    const li = document.createElement("li");
    li.append(rarityBadge(item.rarity));
    const info = document.createElement("span");
    info.className = "info";
    info.textContent = count ? `${item.name}（${item.type === "theme" ? "テーマ" : "称号"}）×${count}` : "？？？";
    li.appendChild(info);
    if (count) {
      const key = item.type === "theme" ? "theme" : "title";
      const on = g[key] === item.id;
      li.appendChild(
        button(on ? (item.type === "title" ? "外す" : "使用中") : "使う", () => {
          if (item.type === "theme") g.theme = item.id;
          else g.title = on ? null : item.id;
          save();
          renderGame();
        }),
      );
    } else li.style.opacity = ".5";
    box.appendChild(li);
  });
}

function renderGame() {
  const balance = coinBalance();
  $("coins").textContent = balance;
  $("coinBalance").textContent = balance;
  $("pull1").disabled = balance < GACHA_COST;
  $("pull10").disabled = balance < GACHA_COST_10;
  const t = itemById(data.game.title);
  $("titleBadge").hidden = !t;
  $("titleBadge").textContent = t ? `称号: ${t.name}` : "";
  applyTheme();
  renderCollection();
}

function initGame() {
  $("menuGacha").onclick = () => renderMenuResult(drawMenu(3));
  $("pull1").onclick = () => pull(1, GACHA_COST);
  $("pull10").onclick = () => pull(10, GACHA_COST_10);
}
