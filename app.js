const CATEGORIES = [
  { id: "chest", label: "胸", color: "#ef4444" },
  { id: "shoulder", label: "肩", color: "#f59e0b" },
  { id: "arm", label: "腕", color: "#10b981" },
  { id: "back", label: "背中", color: "#3b82f6" },
  { id: "leg", label: "足", color: "#8b5cf6" },
  { id: "other", label: "その他", color: "#6b7280" },
];
const STORAGE_KEY = "workout-calendar:v1";

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[5];

let data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
const now = new Date();
let year = now.getFullYear();
let month = now.getMonth();
let selected = key(now.getFullYear(), now.getMonth(), now.getDate());

const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

function renderCalendar() {
  $("title").textContent = `${year}年${month + 1}月`;
  const days = $("days");
  days.innerHTML = "";
  const first = new Date(year, month, 1).getDay();
  const last = new Date(year, month + 1, 0).getDate();
  const today = key(now.getFullYear(), now.getMonth(), now.getDate());

  for (let i = 0; i < first; i++) days.insertAdjacentHTML("beforeend", '<div class="day empty"></div>');
  for (let d = 1; d <= last; d++) {
    const k = key(year, month, d);
    const btn = document.createElement("button");
    btn.className = "day" + (k === today ? " today" : "") + (k === selected ? " selected" : "");
    btn.innerHTML = `<span>${d}</span><span class="dots"></span>`;
    const cats = [...new Set((data[k] || []).map((e) => e.category))];
    const dots = btn.querySelector(".dots");
    cats.forEach((c) => {
      const dot = document.createElement("i");
      dot.className = "dot";
      dot.style.background = catOf(c).color;
      dots.appendChild(dot);
    });
    btn.onclick = () => { selected = k; render(); };
    days.appendChild(btn);
  }
}

function renderDetail() {
  $("detail").hidden = false;
  const [y, m, d] = selected.split("-").map(Number);
  $("selected").textContent = `${y}年${m}月${d}日`;
  const list = $("list");
  list.innerHTML = "";
  const entries = data[selected] || [];
  if (!entries.length) list.innerHTML = "<li>記録なし</li>";
  entries.forEach((e, i) => {
    const cat = catOf(e.category);
    const li = document.createElement("li");
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.style.background = cat.color;
    tag.textContent = e.category === "other" && e.custom ? e.custom : cat.label;
    const info = document.createElement("span");
    info.className = "info";
    info.textContent = `${e.name}  ${e.reps}回`;
    const del = document.createElement("button");
    del.className = "del";
    del.textContent = "削除";
    del.onclick = () => {
      data[selected].splice(i, 1);
      if (!data[selected].length) delete data[selected];
      save();
      render();
    };
    li.append(tag, info, del);
    list.appendChild(li);
  });
}

function render() { renderCalendar(); renderDetail(); }

function shiftMonth(delta) {
  month += delta;
  if (month < 0) { month = 11; year--; }
  if (month > 11) { month = 0; year++; }
  renderCalendar();
}

$("prev").onclick = () => shiftMonth(-1);
$("next").onclick = () => shiftMonth(1);

$("category").innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join("");
$("category").onchange = () => { $("customWrap").hidden = $("category").value !== "other"; };

$("add").onclick = () => {
  $("form").reset();
  $("customWrap").hidden = true;
  $("dialog").showModal();
};
$("cancel").onclick = () => $("dialog").close();

$("form").onsubmit = () => {
  const category = $("category").value;
  (data[selected] ||= []).push({
    category,
    custom: category === "other" ? $("custom").value.trim() : "",
    name: $("name").value.trim(),
    reps: Number($("reps").value),
  });
  save();
  render();
};

render();
