const state = {
  meta: null,
  data: null,
  t: 0, // ms timestamp on timeline
  selectedZone: "advanced-prototyping",
  editId: null,
};

const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

function parseTs(s) { return new Date(s).getTime(); }

function activityColor(id) {
  return (state.data.activityTypes.find(a => a.id === id) || { color: "#868E96" }).color;
}
function activityLabel(id) {
  return (state.data.activityTypes.find(a => a.id === id) || { label: id }).label;
}
function zoneName(id) {
  const z = state.meta.zones.find(z => z.id === id);
  return z ? `${z.name_zh}` : id;
}

function rangeOfData() {
  const es = state.data.entries;
  if (!es.length) {
    const now = Date.now();
    return { min: now - 86400000, max: now + 86400000 };
  }
  let min = Infinity, max = -Infinity;
  es.forEach(e => {
    min = Math.min(min, parseTs(e.start));
    max = Math.max(max, parseTs(e.end || e.start));
  });
  // pad 1h
  return { min: min - 3600000, max: max + 3600000 };
}

function activeEntries(at = state.t) {
  return state.data.entries.filter(e => {
    const a = parseTs(e.start), b = parseTs(e.end || e.start);
    return at >= a && at <= b;
  });
}

function fmt(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function seedDots(zoneEl, count, color) {
  const layer = $("#dotLayer");
  const rect = zoneEl.getBoundingClientRect();
  const parent = $("#mapStage").getBoundingClientRect();
  const dots = [];
  for (let i = 0; i < count; i++) {
    const x = (rect.left - parent.left) / parent.width * 100 + 12 + Math.random() * 76;
    const y = (rect.top - parent.top) / parent.height * 100 + 18 + Math.random() * 64;
    dots.push({ x, y, color });
  }
  return dots;
}

function renderMap() {
  const stage = $("#mapStage");
  const zoneLayer = $("#zoneLayer");
  const dotLayer = $("#dotLayer");
  zoneLayer.innerHTML = "";
  dotLayer.innerHTML = "";

  state.meta.zones.forEach(z => {
    const xs = z.poly.map(p => p[0]);
    const ys = z.poly.map(p => p[1]);
    const left = Math.min(...xs) * 100;
    const top = Math.min(...ys) * 100;
    const width = (Math.max(...xs) - Math.min(...xs)) * 100;
    const height = (Math.max(...ys) - Math.min(...ys)) * 100;
    const el = document.createElement("div");
    el.className = "zone" + (state.selectedZone === z.id ? " active" : "");
    el.style.left = left + "%";
    el.style.top = top + "%";
    el.style.width = width + "%";
    el.style.height = height + "%";
    el.dataset.zone = z.id;
    el.innerHTML = `<span class="label">${z.name_zh}</span>`;
    el.addEventListener("click", () => {
      state.selectedZone = z.id;
      $("#zoneSelect").value = z.id;
      renderMap();
    });
    zoneLayer.appendChild(el);
  });

  // people dots from active entries
  const act = activeEntries();
  act.forEach(e => {
    const zoneEl = zoneLayer.querySelector(`[data-zone="${e.zoneId}"]`);
    if (!zoneEl) return;
    const color = activityColor(e.activity);
    const n = Math.max(0, Math.min(24, Number(e.people) || 0));
    for (let i = 0; i < n; i++) {
      const d = document.createElement("div");
      d.className = "person-dot pulse";
      d.style.background = color;
      // deterministic-ish positions per entry+i
      const hash = (e.id + i).split("").reduce((a,c)=>a + c.charCodeAt(0), 0);
      const zr = zoneEl.getBoundingClientRect();
      const pr = stage.getBoundingClientRect();
      const x = ((zr.left - pr.left) / pr.width) * 100 + 10 + (hash % 70);
      const y = ((zr.top - pr.top) / pr.height) * 100 + 15 + ((hash * 3) % 55);
      d.style.left = x + "%";
      d.style.top = y + "%";
      d.title = `${zoneName(e.zoneId)} · ${activityLabel(e.activity)}`;
      dotLayer.appendChild(d);
    }
  });

  // stats
  const people = act.reduce((s, e) => s + (Number(e.people) || 0), 0);
  const rooms = new Set(act.map(e => e.zoneId)).size;
  $("#statPeople").textContent = people;
  $("#statRooms").textContent = rooms;
  $("#statEvents").textContent = act.length;
  $("#clockReadout").textContent = fmt(state.t);
}

function renderLegend() {
  const box = $("#legend");
  box.innerHTML = state.data.activityTypes.map(a =>
    `<span class="chip"><i style="background:${a.color}"></i>${a.label}</span>`
  ).join("");
}

function renderList() {
  const list = $("#entryList");
  const sorted = [...state.data.entries].sort((a,b) => parseTs(b.start) - parseTs(a.start));
  list.innerHTML = sorted.map(e => {
    const col = activityColor(e.activity);
    const imgs = (e.images || []).slice(0, 4).map(src => `<img src="${src}" alt="">`).join("");
    return `<article class="entry" data-id="${e.id}">
      <div class="bar" style="background:${col}"></div>
      <div>
        <h3>${zoneName(e.zoneId)} · ${activityLabel(e.activity)} · ${e.people}人</h3>
        <p>${fmt(parseTs(e.start))} → ${fmt(parseTs(e.end || e.start))}</p>
        <p>${e.note || "（无备注）"}</p>
        ${imgs ? `<div class="thumbs">${imgs}</div>` : ""}
      </div>
      <div class="ops">
        <button class="btn" data-act="jump">定位时间</button>
        <button class="btn" data-act="edit">编辑</button>
        <button class="btn" data-act="del">删除</button>
      </div>
    </article>`;
  }).join("") || `<p style="color:var(--muted);padding:12px">还没有记录。用右侧表单添加本周观察。</p>`;

  list.onclick = (ev) => {
    const btn = ev.target.closest("button");
    const art = ev.target.closest(".entry");
    if (!btn || !art) return;
    const id = art.dataset.id;
    const e = state.data.entries.find(x => x.id === id);
    if (!e) return;
    const act = btn.dataset.act;
    if (act === "jump") {
      state.t = parseTs(e.start) + 60000;
      syncSlider();
      renderMap();
    } else if (act === "edit") {
      fillForm(e);
      state.editId = e.id;
      toast("已载入编辑");
    } else if (act === "del") {
      state.data.entries = state.data.entries.filter(x => x.id !== id);
      persist();
      renderAll();
      toast("已删除");
    }
  };
}

function fillForm(e) {
  $("#zoneSelect").value = e.zoneId;
  $("#peopleInput").value = e.people;
  $("#activitySelect").value = e.activity;
  $("#noteInput").value = e.note || "";
  const s = new Date(e.start), en = new Date(e.end || e.start);
  const local = d => {
    const p = n => String(n).padStart(2,"0");
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  $("#startInput").value = local(s);
  $("#endInput").value = local(en);
  state.selectedZone = e.zoneId;
}

function formToEntry(images) {
  const start = $("#startInput").value;
  const end = $("#endInput").value || start;
  return {
    id: state.editId || ("e" + Math.random().toString(36).slice(2, 9)),
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    zoneId: $("#zoneSelect").value,
    people: Number($("#peopleInput").value || 0),
    activity: $("#activitySelect").value,
    note: $("#noteInput").value.trim(),
    images: images || [],
  };
}

function readFilesAsDataURLs(fileList) {
  const files = [...fileList];
  return Promise.all(files.map(f => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(f);
  })));
}

function persist() {
  localStorage.setItem("octo-space-log", JSON.stringify(state.data));
}

function loadLocal() {
  try {
    const raw = localStorage.getItem("octo-space-log");
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

function syncSlider() {
  const { min, max } = rangeOfData();
  const slider = $("#timeSlider");
  slider.min = String(min);
  slider.max = String(max);
  slider.value = String(Math.min(max, Math.max(min, state.t || min)));
  state.t = Number(slider.value);
  $("#tickStart").textContent = fmt(min);
  $("#tickEnd").textContent = fmt(max);
}

function populateSelects() {
  $("#zoneSelect").innerHTML = state.meta.zones.map(z =>
    `<option value="${z.id}">${z.name_zh} / ${z.name}</option>`
  ).join("");
  $("#activitySelect").innerHTML = state.data.activityTypes.map(a =>
    `<option value="${a.id}">${a.label}</option>`
  ).join("");
}

function renderAll() {
  syncSlider();
  renderLegend();
  renderMap();
  renderList();
}

async function boot() {
  const [meta, base] = await Promise.all([
    fetch("./assets/map-meta.json").then(r => r.json()),
    fetch("./data/entries.json").then(r => r.json()),
  ]);
  state.meta = meta;
  state.data = loadLocal() || base;
  // default t = middle of first day with data or now
  const { min, max } = rangeOfData();
  state.t = min + (max - min) * 0.35;

  $("#mapImg").src = meta.image;
  populateSelects();
  renderAll();

  $("#timeSlider").addEventListener("input", (e) => {
    state.t = Number(e.target.value);
    renderMap();
  });

  $("#btnPlay").onclick = () => {
    if (state._timer) { clearInterval(state._timer); state._timer = null; $("#btnPlay").textContent = "播放流动"; return; }
    $("#btnPlay").textContent = "暂停";
    state._timer = setInterval(() => {
      const { min, max } = rangeOfData();
      state.t += 15 * 60 * 1000; // +15min
      if (state.t > max) state.t = min;
      syncSlider();
      renderMap();
    }, 400);
  };

  $("#entryForm").onsubmit = async (ev) => {
    ev.preventDefault();
    let images = [];
    const files = $("#imageInput").files;
    if (files && files.length) {
      images = await readFilesAsDataURLs(files);
    } else if (state.editId) {
      const old = state.data.entries.find(e => e.id === state.editId);
      images = (old && old.images) || [];
    }
    const entry = formToEntry(images);
    if (state.editId) {
      state.data.entries = state.data.entries.map(e => e.id === state.editId ? entry : e);
      state.editId = null;
      toast("已更新记录");
    } else {
      state.data.entries.push(entry);
      toast("已添加记录");
    }
    persist();
    $("#imageInput").value = "";
    renderAll();
  };

  $("#btnExport").onclick = () => {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `space-log-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    toast("已导出 JSON，可提交到仓库 data/entries.json");
  };

  $("#btnImport").onclick = () => $("#importFile").click();
  $("#importFile").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const text = await f.text();
    state.data = JSON.parse(text);
    persist();
    renderAll();
    toast("已导入");
  };

  $("#btnReset").onclick = async () => {
    if (!confirm("清除本地修改，恢复仓库示例数据？")) return;
    localStorage.removeItem("octo-space-log");
    state.data = await fetch("./data/entries.json").then(r => r.json());
    renderAll();
    toast("已重置");
  };

  window.addEventListener("resize", () => renderMap());
}

boot().catch(err => {
  console.error(err);
  toast("加载失败：请通过 GitHub Pages 或本地 server 打开");
});