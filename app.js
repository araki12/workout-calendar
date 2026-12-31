const CATEGORIES = [
  { id: "chest", label: "胸", color: "#ef4444" },
  { id: "shoulder", label: "肩", color: "#f59e0b" },
  { id: "arm", label: "腕", color: "#10b981" },
  { id: "back", label: "背中", color: "#3b82f6" },
  { id: "leg", label: "足", color: "#8b5cf6" },
  { id: "other", label: "その他", color: "#6b7280" },
];
const KEY = "workout-calendar:v2";
const OLD_KEY = "workout-calendar:v1";

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const dateKey = (dt) => key(dt.getFullYear(), dt.getMonth(), dt.getDate());
const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const norm = (s) => s.trim().toLowerCase();

function normalizeEntry(e) {
  return {
    id: e.id || uid(),
    category: e.category,
    custom: e.custom || "",
    name: String(e.name || ""),
    weight: Number(e.weight) || 0,
    sets: Number(e.sets) || 1,
    reps: Number(e.reps) || 0,
  };
}

function load() {
  try {
    const v2 = localStorage.getItem(KEY);
    if (v2) {
      const d = JSON.parse(v2);
      return { entries: d.entries || {}, days: d.days || {}, game: d.game, exercises: d.exercises || [], routines: d.routines || [] };
    }
    const v1 = localStorage.getItem(OLD_KEY);
    if (v1) {
      const old = JSON.parse(v1);
      const entries = {};
      for (const [k, list] of Object.entries(old)) entries[k] = list.map(normalizeEntry);
      return { entries, days: {}, exercises: [], routines: [] };
    }
  } catch {
    // 壊れたデータは空として扱う
  }
  return { entries: {}, days: {}, exercises: [], routines: [] };
}

let data = load();
ensureGame();
const save = () => localStorage.setItem(KEY, JSON.stringify(data));

const now = new Date();
let year = now.getFullYear();
let month = now.getMonth();
let selected = dateKey(now);
let editingId = null;

const METRICS = [
  { key: "weight", input: "bodyweight", label: "体重", unit: "kg" },
  { key: "fat", input: "bodyfat", label: "体脂肪率", unit: "%" },
  { key: "muscle", input: "muscle", label: "筋肉量", unit: "kg" },
  { key: "water", input: "water", label: "水分量", unit: "%" },
];

const sortedDates = () => Object.keys(data.entries).filter((k) => data.entries[k].length).sort();

function fmtEntry(e) {
  return [e.weight > 0 ? `${e.weight}kg` : null, `${e.reps}回`, `${e.sets}セット`].filter(Boolean).join(" × ");
}

function tagLabel(e) {
  return e.category === "other" && e.custom ? e.custom : catOf(e.category).label;
}

function lastRecord(name, beforeDate, excludeId) {
  const n = norm(name);
  if (!n) return null;
  const dates = sortedDates().filter((k) => k < beforeDate).reverse();
  for (const k of dates) {
    const found = data.entries[k].filter((e) => norm(e.name) === n && e.id !== excludeId);
    if (found.length) return { date: k, entry: found[found.length - 1] };
  }
  return null;
}

// 過去の同名種目より重量(重量なしは回数)が大きければ自己ベスト
function isPR(date, index, entry) {
  const n = norm(entry.name);
  const useWeight = entry.weight > 0;
  let prior = 0;
  let best = 0;
  for (const k of sortedDates()) {
    if (k > date) break;
    data.entries[k].forEach((e, i) => {
      if (k === date && i >= index) return;
      if (norm(e.name) !== n || (e.weight > 0) !== useWeight) return;
      prior++;
      best = Math.max(best, useWeight ? e.weight : e.reps);
    });
  }
  return prior > 0 && (useWeight ? entry.weight : entry.reps) > best;
}

function streak() {
  const set = new Set(sortedDates());
  const d = new Date();
  if (!set.has(dateKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(dateKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

function renderSummary() {
  $("streak").textContent = streak();
  const prefix = `${year}-${pad(month + 1)}-`;
  $("monthDays").textContent = sortedDates().filter((k) => k.startsWith(prefix)).length;
  $("meDays").textContent = sortedDates().length;
  $("meEntries").textContent = Object.values(data.entries).reduce((s, l) => s + l.length, 0);
  $("meStreak").textContent = streak();
}

function renderCalendar() {
  $("title").textContent = `${year}年${month + 1}月`;
  const days = $("days");
  days.innerHTML = "";
  const first = new Date(year, month, 1).getDay();
  const last = new Date(year, month + 1, 0).getDate();
  const today = dateKey(new Date());

  for (let i = 0; i < first; i++) days.insertAdjacentHTML("beforeend", '<div class="day empty"></div>');
  for (let d = 1; d <= last; d++) {
    const k = key(year, month, d);
    const btn = document.createElement("button");
    btn.className = "day" + (k === today ? " today" : "") + (k === selected ? " selected" : "");
    btn.innerHTML = `<span>${d}</span><span class="dots"></span>`;
    const cats = [...new Set((data.entries[k] || []).map((e) => e.category))];
    const dots = btn.querySelector(".dots");
    cats.forEach((c) => {
      const dot = document.createElement("i");
      dot.className = "dot";
      dot.style.background = catOf(c).color;
      dots.appendChild(dot);
    });
    btn.onclick = () => {
      selected = k;
      render();
    };
    days.appendChild(btn);
  }
}

function button(text, onclick) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = onclick;
  return b;
}

function renderDetail() {
  const [y, m, d] = selected.split("-").map(Number);
  $("selected").textContent = `${y}年${m}月${d}日`;
  const list = $("list");
  list.innerHTML = "";
  const entries = data.entries[selected] || [];
  if (!entries.length) list.innerHTML = "<li>記録なし</li>";
  entries.forEach((e, i) => {
    const li = document.createElement("li");
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.style.background = catOf(e.category).color;
    tag.textContent = tagLabel(e);
    const info = document.createElement("span");
    info.className = "info";
    info.textContent = `${e.name}  ${fmtEntry(e)}`;
    li.append(tag, info);
    if (isPR(selected, i, e)) {
      const pr = document.createElement("span");
      pr.className = "pr";
      pr.textContent = "🏆 自己ベスト";
      li.appendChild(pr);
    }
    li.append(
      button("編集", () => openDialog(e, e.id)),
      button("コピー", () => openDialog(e, null)),
      button("削除", () => {
        data.entries[selected] = entries.filter((x) => x.id !== e.id);
        if (!data.entries[selected].length) delete data.entries[selected];
        save();
        render();
      }),
    );
    list.appendChild(li);
  });

  const prev = sortedDates().filter((k) => k < selected).pop();
  const copyBtn = $("copyPrev");
  copyBtn.hidden = !prev || entries.length > 0;
  if (prev) {
    const [, pm, pd] = prev.split("-").map(Number);
    copyBtn.textContent = `前回のメニューをコピー (${pm}/${pd})`;
    copyBtn.onclick = () => {
      data.entries[selected] = data.entries[prev].map((e) => ({ ...e, id: uid() }));
      save();
      render();
    };
  }

  const meta = data.days[selected] || {};
  METRICS.forEach((m) => ($(m.input).value = meta[m.key] ?? ""));
  $("memo").value = meta.memo ?? "";
}

function saveMeta() {
  const meta = { memo: $("memo").value.trim() };
  METRICS.forEach((m) => {
    const v = $(m.input).value;
    if (v !== "") meta[m.key] = Number(v);
  });
  if (Object.keys(meta).length === 1 && !meta.memo) delete data.days[selected];
  else data.days[selected] = meta;
  save();
  renderChart();
}
METRICS.forEach((m) => ($(m.input).onchange = saveMeta));
$("memo").onchange = saveMeta;

function barRow(label, value, max, color, suffix = "") {
  const row = document.createElement("div");
  row.className = "bar";
  const l = document.createElement("span");
  l.className = "lbl";
  l.textContent = label;
  const fill = document.createElement("span");
  fill.className = "fill";
  fill.style.width = `${max ? (value / max) * 60 : 0}%`;
  fill.style.background = color;
  const v = document.createElement("span");
  v.textContent = value + suffix;
  row.append(l, fill, v);
  return row;
}

function renderStats() {
  $("statTitle").textContent = `${year}年${month + 1}月`;
  const box = $("stats");
  box.className = "stats";
  box.innerHTML = "";
  const prefix = `${year}-${pad(month + 1)}-`;
  const keys = sortedDates().filter((k) => k.startsWith(prefix));

  const h1 = document.createElement("h4");
  h1.textContent = "部位別の種目数";
  box.appendChild(h1);
  const counts = CATEGORIES.map((c) => ({
    c,
    n: keys.reduce((s, k) => s + data.entries[k].filter((e) => catOf(e.category).id === c.id).length, 0),
  }));
  const max = Math.max(...counts.map((x) => x.n));
  counts.forEach(({ c, n }) => box.appendChild(barRow(c.label, n, max, c.color)));

  const h2 = document.createElement("h4");
  h2.textContent = "週ごとのトレーニング日数";
  box.appendChild(h2);
  const weeks = new Map();
  keys.forEach((k) => {
    const day = Number(k.slice(8));
    const w = Math.floor((day + new Date(year, month, 1).getDay() - 1) / 7) + 1;
    weeks.set(w, (weeks.get(w) || 0) + 1);
  });
  const weekCount = Math.ceil((new Date(year, month, 1).getDay() + new Date(year, month + 1, 0).getDate()) / 7);
  for (let w = 1; w <= weekCount; w++) box.appendChild(barRow(`第${w}週`, weeks.get(w) || 0, 7, "var(--accent)", "日"));
}

function renderChart() {
  const box = $("chart");
  box.innerHTML = "";
  const m = METRICS.find((x) => x.key === $("metric").value);
  const prefix = `${year}-${pad(month + 1)}-`;
  const pts = Object.entries(data.days)
    .filter(([k, v]) => k.startsWith(prefix) && v[m.key] > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const note = document.createElement("p");
  note.className = "note";
  box.appendChild(note);
  if (!pts.length) {
    note.textContent = `${year}年${month + 1}月の${m.label}の記録はありません。`;
    return;
  }
  const vals = pts.map(([, v]) => v[m.key]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const latest = vals[vals.length - 1];
  note.textContent = `最新 ${latest}${m.unit}（最小 ${lo} / 最大 ${hi}）`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const pos = pts.map(([k, v]) => [
    10 + ((Number(k.slice(8)) - 1) / Math.max(lastDay - 1, 1)) * 280,
    10 + (hi === lo ? 40 : ((hi - v[m.key]) / (hi - lo)) * 80),
  ]);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 300 100");
  svg.setAttribute("width", "100%");
  const line = document.createElementNS(NS, "polyline");
  line.setAttribute("fill", "none");
  line.style.stroke = "var(--accent)";
  line.setAttribute("stroke-width", "2");
  line.setAttribute("points", pos.map((p) => p.join(",")).join(" "));
  svg.appendChild(line);
  pos.forEach(([x, y]) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", x);
    c.setAttribute("cy", y);
    c.setAttribute("r", 3);
    c.style.fill = "var(--accent)";
    svg.appendChild(c);
  });
  box.insertBefore(svg, note);
}
$("metric").onchange = renderChart;

function render() {
  renderSummary();
  renderCalendar();
  renderDetail();
  renderStats();
  renderChart();
  renderGame();
}

function shiftMonth(delta) {
  month += delta;
  if (month < 0) {
    month = 11;
    year--;
  }
  if (month > 11) {
    month = 0;
    year++;
  }
  renderSummary();
  renderCalendar();
  renderStats();
  renderChart();
}
$("prev").onclick = $("statPrev").onclick = () => shiftMonth(-1);
$("next").onclick = $("statNext").onclick = () => shiftMonth(1);

// ---- 入力ダイアログ ----
const NEW_EXERCISE = "__new__";
$("category").innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join("");
const syncCustom = () => {
  $("customWrap").hidden = $("category").value !== "other";
};
const getExerciseName = () => ($("exercise").value === NEW_EXERCISE ? "" : $("exercise").value);

function fillExercises(category, selectName = "") {
  const sel = $("exercise");
  sel.innerHTML = "";
  const add = (value, label) => sel.appendChild(new Option(label, value));
  add("", "種目を選択…");
  const list = exercisesFor(category);
  list.forEach((e) => add(e.name, e.source === "custom" ? `${e.name} ★` : e.name));
  const match = list.find((e) => norm(e.name) === norm(selectName));
  if (selectName && !match) add(selectName, selectName);
  add(NEW_EXERCISE, "＋ 新しい種目を追加…");
  sel.value = selectName ? (match ? match.name : selectName) : "";
}

function updateExerciseInfo() {
  const name = getExerciseName();
  const ex = name ? findExercise(name) : null;
  const joint = name ? jointOf(name, $("category").value) : null;
  $("exInfo").hidden = !name;
  $("exJoint").textContent = joint ? JOINT_LABELS[joint] : "";
  $("exDesc").textContent = ex?.desc || "";
  $("exDesc").hidden = !ex?.desc;
  $("camBtn").hidden = !name || joint === "none";
}

function updateHint() {
  const hint = $("hint");
  const last = lastRecord(getExerciseName(), selected, editingId);
  if (!last) {
    hint.hidden = true;
    return;
  }
  const [, m, d] = last.date.split("-").map(Number);
  hint.textContent = `前回 (${m}/${d}): ${fmtEntry(last.entry)}`;
  hint.hidden = false;
}

// 過去に同じ種目を記録していれば、重量・回数・セット数を前回値で埋める
function applyLastValues() {
  const name = getExerciseName();
  if (!name || editingId || $("reps").value || $("weight").value) return;
  const n = norm(name);
  for (const k of sortedDates().reverse()) {
    const list = data.entries[k].filter((x) => norm(x.name) === n);
    if (!list.length) continue;
    const e = list[list.length - 1];
    $("weight").value = e.weight || "";
    $("reps").value = e.reps;
    $("sets").value = e.sets;
    if ($("category").value === "other" && !$("custom").value) $("custom").value = e.custom || "";
    break;
  }
}

$("category").onchange = () => {
  syncCustom();
  fillExercises($("category").value);
  updateExerciseInfo();
  updateHint();
};

$("exercise").onchange = () => {
  if ($("exercise").value === NEW_EXERCISE) {
    openExerciseEditor(
      { category: $("category").value },
      {
        onSaved: (name) => {
          fillExercises($("category").value, name);
          afterExerciseChosen();
        },
        onCancel: () => {
          $("exercise").value = "";
          afterExerciseChosen();
        },
      },
    );
    return;
  }
  afterExerciseChosen();
};

function afterExerciseChosen() {
  const ex = findExercise(getExerciseName());
  if (ex?.custom && $("category").value === "other" && !$("custom").value) $("custom").value = ex.custom;
  updateExerciseInfo();
  applyLastValues();
  updateHint();
}

document.querySelectorAll(".stepper button").forEach((b) => {
  b.onclick = () => {
    const input = $(b.dataset.target);
    const next = (Number(input.value) || 0) + Number(b.dataset.step);
    input.value = Math.max(Number(b.dataset.min), Math.round(next * 10) / 10);
  };
});

function openDialog(entry, id) {
  editingId = id;
  const lastCategory = $("category").value;
  $("form").reset();
  const category = catOf(entry?.category || lastCategory).id;
  $("category").value = category;
  fillExercises(category, entry?.name || "");
  $("dialogTitle").textContent = id ? "記録を編集" : "トレーニングを記録";
  if (entry) {
    $("custom").value = entry.custom || "";
    $("weight").value = entry.weight || "";
    $("reps").value = entry.reps ?? "";
    $("sets").value = entry.sets ?? 1;
  }
  syncCustom();
  updateExerciseInfo();
  applyLastValues();
  updateHint();
  $("dialog").showModal();
}

$("add").onclick = () => openDialog(null, null);
$("cancel").onclick = () => $("dialog").close();

$("form").onsubmit = (ev) => {
  const name = getExerciseName();
  if (!name) return ev.preventDefault();
  const category = $("category").value;
  const entry = normalizeEntry({
    id: editingId || undefined,
    category,
    custom: category === "other" ? $("custom").value.trim() : "",
    name,
    weight: $("weight").value,
    reps: $("reps").value,
    sets: $("sets").value,
  });
  const list = (data.entries[selected] ||= []);
  const idx = list.findIndex((e) => e.id === editingId);
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  save();
  render();
};

// ---- 種目の追加・編集 ----
let editingExerciseId = null;
let exerciseCallbacks = {};
let exerciseSaved = false;
let exFilter = "all";

$("exCategory").innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join("");

function openExerciseEditor(ex, callbacks = {}) {
  editingExerciseId = ex.source === "custom" ? ex.id : null;
  exerciseCallbacks = callbacks;
  exerciseSaved = false;
  $("exDialogTitle").textContent = ex.name ? "種目を編集" : "種目を追加";
  $("exCategory").value = catOf(ex.category).id;
  $("exName").value = ex.name || "";
  $("exJointSel").value = ex.joint || (ex.name ? guessJoint(ex.name, ex.category) : "elbow");
  $("exDescInput").value = ex.desc || "";
  $("exDialog").showModal();
}

$("exCancel").onclick = () => $("exDialog").close();
$("exDialog").addEventListener("close", () => {
  if (!exerciseSaved) exerciseCallbacks.onCancel?.();
});

$("exForm").onsubmit = (ev) => {
  const name = $("exName").value.trim();
  const dup = (data.exercises || []).find((e) => norm(e.name) === norm(name) && e.id !== editingExerciseId);
  if (!name || dup) {
    if (dup) alert("同じ名前の種目がすでにあります。");
    return ev.preventDefault();
  }
  const base = {
    name,
    category: $("exCategory").value,
    joint: $("exJointSel").value,
    desc: $("exDescInput").value.trim(),
    custom: $("exCategory").value === "other" ? findExercise(name)?.custom || "" : "",
  };
  const list = (data.exercises ||= []);
  const idx = list.findIndex((e) => e.id === editingExerciseId);
  if (idx >= 0) list[idx] = { ...list[idx], ...base };
  else list.push({ id: uid(), ...base });
  exerciseSaved = true;
  save();
  renderExercises();
  exerciseCallbacks.onSaved?.(name);
};

$("exAdd").onclick = () => openExerciseEditor({ category: exFilter === "all" ? "chest" : exFilter });

function renderExercises() {
  const chips = $("exFilter");
  chips.innerHTML = "";
  [{ id: "all", label: "すべて" }, ...CATEGORIES].forEach((c) => {
    const b = button(c.label, () => {
      exFilter = c.id;
      renderExercises();
    });
    if (c.id === exFilter) b.className = "active";
    chips.appendChild(b);
  });

  const list = $("exList");
  list.innerHTML = "";
  const items = allExercises().filter((e) => exFilter === "all" || catOf(e.category).id === exFilter);
  items.sort((a, b) => CATEGORIES.findIndex((c) => c.id === catOf(a.category).id) - CATEGORIES.findIndex((c) => c.id === catOf(b.category).id));
  if (!items.length) list.innerHTML = "<li>種目がありません</li>";
  items.forEach((e) => {
    const cat = catOf(e.category);
    const li = document.createElement("li");
    li.className = "exitem";
    const top = document.createElement("div");
    top.className = "top";
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.style.background = cat.color;
    tag.textContent = cat.label;
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = e.source === "custom" ? `${e.name} ★` : e.name;
    top.append(tag, name);
    const desc = document.createElement("div");
    desc.className = "desc";
    desc.textContent = e.desc || "説明なし";
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = `カメラ計測: ${JOINT_LABELS[e.joint] || "自動"}`;
    const btns = document.createElement("div");
    btns.className = "btns";
    btns.append(
      button("記録する", () => {
        showPage("calendar");
        openDialog({ category: e.category, name: e.name, custom: e.custom }, null);
      }),
      button("編集", () => openExerciseEditor(e)),
    );
    if (e.source === "custom") {
      btns.appendChild(
        button(isPresetName(e.name) ? "初期値に戻す" : "削除", () => {
          if (!confirm(`「${e.name}」を${isPresetName(e.name) ? "初期値に戻します" : "削除します"}。記録済みのデータは消えません。よろしいですか？`)) return;
          data.exercises = data.exercises.filter((x) => x.id !== e.id);
          save();
          renderExercises();
        }),
      );
    }
    li.append(top, desc, meta, btns);
    list.appendChild(li);
  });
}

// ---- 画面切り替え（下部タブ） ----
const PAGES = ["calendar", "exercises", "gacha", "me"];
function showPage(name) {
  if (!PAGES.includes(name)) name = "calendar";
  PAGES.forEach((p) => ($(`page-${p}`).hidden = p !== name));
  document.querySelectorAll(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
  history.replaceState(null, "", `#${name}`);
  window.scrollTo(0, 0);
  if (name === "exercises") renderExercises();
}
document.querySelectorAll(".tabbar button").forEach((b) => (b.onclick = () => showPage(b.dataset.page)));

// ---- ルーティン（メニューの保存・呼び出し） ----
const cleanRoutineItem = (e) => ({
  category: catOf(e.category).id,
  custom: String(e.custom || ""),
  name: String(e.name || ""),
  weight: Number(e.weight) || 0,
  sets: Number(e.sets) || 1,
  reps: Number(e.reps) || 0,
});

function renderRoutines() {
  const ul = $("routineList");
  ul.innerHTML = "";
  const list = (data.routines ||= []);
  if (!list.length) ul.innerHTML = "<li>まだありません。記録のある日で「この日を保存」を押してください。</li>";
  list.forEach((r) => {
    const li = document.createElement("li");
    li.className = "exitem";
    const top = document.createElement("div");
    top.className = "top";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = r.name;
    top.appendChild(name);
    const desc = document.createElement("div");
    desc.className = "desc";
    desc.textContent = r.items.map((e) => e.name).join("、");
    const btns = document.createElement("div");
    btns.className = "btns";
    btns.append(
      button("この日に追加", () => {
        (data.entries[selected] ||= []).push(...r.items.map((e) => ({ ...e, id: uid() })));
        save();
        $("routineDialog").close();
        render();
      }),
      button("名前変更", () => {
        const n = (prompt("ルーティン名", r.name) || "").trim();
        if (!n) return;
        r.name = n;
        save();
        renderRoutines();
      }),
      button("削除", () => {
        if (!confirm(`「${r.name}」を削除します。記録済みのデータは消えません。`)) return;
        data.routines = data.routines.filter((x) => x.id !== r.id);
        save();
        renderRoutines();
      }),
    );
    li.append(top, desc, btns);
    ul.appendChild(li);
  });
}

$("routineAdd").onclick = () => {
  renderRoutines();
  $("routineDialog").showModal();
};
$("routineClose").onclick = () => $("routineDialog").close();
$("routineSave").onclick = () => {
  const items = (data.entries[selected] || []).map(cleanRoutineItem);
  if (!items.length) return alert("この日に記録がありません。先にメニューを記録してください。");
  const name = (prompt("ルーティン名（例: 胸の日）") || "").trim();
  if (!name) return;
  const list = (data.routines ||= []);
  const same = list.find((r) => r.name === name);
  if (same) {
    if (!confirm(`「${name}」はすでにあります。上書きしますか？`)) return;
    same.items = items;
  } else list.push({ id: uid(), name, items });
  save();
  alert(`「${name}」を保存しました（${items.length}種目）`);
};

// ---- 休憩タイマー ----
let timerEnd = 0;
let timerHandle = null;
let audioCtx = null;

function beep() {
  try {
    const ctx = audioCtx;
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      o.connect(ctx.destination);
      o.frequency.value = 880;
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.15);
    });
  } catch {
    // 音が鳴らせなくても続行
  }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

const fmtTime = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;

function tick() {
  const left = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
  $("timerDisplay").textContent = fmtTime(left);
  $("timerBadge").textContent = fmtTime(left);
  if (left === 0) {
    clearInterval(timerHandle);
    timerHandle = null;
    document.querySelector(".timer").classList.add("done");
    $("timerDisplay").textContent = "休憩終了";
    $("timerBadge").textContent = "終了";
    beep();
  }
}

function stopTimer() {
  clearInterval(timerHandle);
  timerHandle = null;
  document.querySelector(".timer").classList.remove("done");
  $("timerDisplay").textContent = "--:--";
  $("timerBadge").textContent = "--";
}

document.querySelectorAll("[data-sec]").forEach((b) => {
  b.onclick = () => {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    stopTimer();
    timerEnd = Date.now() + Number(b.dataset.sec) * 1000;
    timerHandle = setInterval(tick, 250);
    tick();
  };
});
$("timerStop").onclick = stopTimer;

// ---- 書き出し / 読み込み ----
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

$("exportJson").onclick = () => download(`workout-${selected}.json`, JSON.stringify(data, null, 2), "application/json");

$("exportCsv").onclick = () => {
  const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [["日付", "部位", "トレーニング名", "重量(kg)", "回数", "セット"]];
  sortedDates().forEach((k) =>
    data.entries[k].forEach((e) => rows.push([k, tagLabel(e), e.name, e.weight, e.reps, e.sets])),
  );
  download("workout.csv", "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\n"), "text/csv");
};

$("importBtn").onclick = () => $("importFile").click();
$("importFile").onchange = async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = "";
  if (!file) return;
  try {
    const incoming = JSON.parse(await file.text());
    if (typeof incoming.entries !== "object" || incoming.entries === null) throw new Error("形式が違います");
    if (!confirm("読み込んだデータを現在のデータに統合します。よろしいですか？")) return;
    for (const [k, list] of Object.entries(incoming.entries)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(list)) continue;
      const cur = (data.entries[k] ||= []);
      list.map(normalizeEntry).forEach((e) => {
        if (!cur.some((c) => c.id === e.id)) cur.push(e);
      });
    }
    Object.assign(data.days, incoming.days || {});
    (incoming.routines || []).forEach((r) => {
      if (!r || typeof r.name !== "string" || !Array.isArray(r.items)) return;
      if ((data.routines ||= []).some((c) => c.id === r.id || c.name === r.name)) return;
      data.routines.push({ id: r.id || uid(), name: r.name, items: r.items.map(cleanRoutineItem) });
    });
    (incoming.exercises || []).forEach((x) => {
      if (!x || typeof x.name !== "string" || !x.name.trim()) return;
      if (data.exercises.some((c) => c.id === x.id || norm(c.name) === norm(x.name))) return;
      data.exercises.push({
        id: x.id || uid(),
        name: x.name.trim(),
        category: catOf(x.category).id,
        joint: JOINT_LABELS[x.joint] ? x.joint : "auto",
        desc: String(x.desc || ""),
        custom: String(x.custom || ""),
      });
    });
    const g = incoming.game;
    if (g && typeof g === "object") {
      Object.entries(g.items || {}).forEach(([id, n]) => {
        if (itemById(id)) data.game.items[id] = Math.max(data.game.items[id] || 0, Number(n) || 0);
      });
      data.game.spent = Math.max(data.game.spent, Number(g.spent) || 0);
      data.game.bonus = Math.max(data.game.bonus, Number(g.bonus) || 0);
    }
    save();
    render();
  } catch (e) {
    alert("読み込みに失敗しました: " + e.message);
  }
};

initGame();
initCamera();
render();
showPage(location.hash.slice(1));

