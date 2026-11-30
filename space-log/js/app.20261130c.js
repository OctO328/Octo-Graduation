const state = {
  meta: null,
  data: null,
  t: 0,
  selectedStation: "ap-bench-b",
  editId: null,
  _timer: null,
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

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
function stationById(id) { return state.meta.stations.find(s => s.id === id); }
function roomById(id) { return state.meta.rooms.find(r => r.id === id); }
function stationLabel(id) {
  const s = stationById(id);
  if (!s) return id || "未指定工位";
  const r = roomById(s.roomId);
  return `${r ? r.name_zh : ""} · ${s.name_zh}`;
}
function polyToBox(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  return {
    left: Math.min(...xs) * 100,
    top: Math.min(...ys) * 100,
    width: (Math.max(...xs) - Math.min(...xs)) * 100,
    height: (Math.max(...ys) - Math.min(...ys)) * 100,
  };
}
function kindStyle(kind) {
  return ({
    bench: "rgba(61,139,255,.16)",
    machine: "rgba(250,176,5,.18)",
    collab: "rgba(123,97,255,.16)",
    storage: "rgba(134,142,150,.14)",
    circulation: "rgba(173,181,189,.10)",
  })[kind] || "rgba(255,255,255,.06)";
}

function migrateEntry(e) {
  // v1 zoneId -> v2 roomId/stationId
  if (e.stationId) return e;
  if (e.zoneId === "advanced-prototyping") {
    return { ...e, roomId: "advanced-prototyping", stationId: "ap-bench-b" };
  }
  if (e.zoneId === "electronic-lab") {
    return { ...e, roomId: "electronic-lab", stationId: "el-bench-a" };
  }
  return { ...e, roomId: e.roomId || "advanced-prototyping", stationId: e.stationId || "ap-bench-b" };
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
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function populateSelects() {
  const grouped = state.meta.rooms.map(r => {
    const opts = state.meta.stations
      .filter(s => s.roomId === r.id)
      .map(s => `<option value="${s.id}">${s.name_zh}（${s.kind}）</option>`)
      .join("");
    return `<optgroup label="${r.name_zh}">${opts}</optgroup>`;
  }).join("");
  $("#stationSelect").innerHTML = grouped;
  $("#activitySelect").innerHTML = state.data.activityTypes
    .map(a => `<option value="${a.id}">${a.label}</option>`).join("");
  $("#stationSelect").value = state.selectedStation;
}

function renderMap() {
  const stage = $("#mapStage");
  const stationLayer = $("#stationLayer");
  const roomLayer = $("#roomLayer");
  const dotLayer = $("#dotLayer");
  stationLayer.innerHTML = "";
  roomLayer.innerHTML = "";
  dotLayer.innerHTML = "";

  // room washes
  state.meta.rooms.forEach(r => {
    const [x0, y0, x1, y1] = r.bounds;
    const el = document.createElement("div");
    el.className = "room-wash";
    el.style.left = x0 * 100 + "%";
    el.style.top = y0 * 100 + "%";
    el.style.width = (x1 - x0) * 100 + "%";
    el.style.height = (y1 - y0) * 100 + "%";
    el.style.setProperty("--room", r.color);
    el.innerHTML = `<span class="room-tag">${r.name_zh}</span>`;
    roomLayer.appendChild(el);
  });

  // stations
  state.meta.stations.forEach(s => {
    const box = polyToBox(s.poly);
    const el = document.createElement("div");
    el.className = "station" + (state.selectedStation === s.id ? " active" : "");
    el.style.left = box.left + "%";
    el.style.top = box.top + "%";
    el.style.width = box.width + "%";
    el.style.height = box.height + "%";
    el.style.background = kindStyle(s.kind);
    el.dataset.station = s.id;
    el.innerHTML = `<span class="st-label">${s.name_zh}</span>`;
    el.title = stationLabel(s.id);
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      state.selectedStation = s.id;
      $("#stationSelect").value = s.id;
      renderMap();
      toast("已选：" + stationLabel(s.id));
    });
    stationLayer.appendChild(el);
  });

  // people dots inside stations
  const act = activeEntries();
  const stageRect = stage.getBoundingClientRect();
  act.forEach(e => {
    const st = stationById(e.stationId);
    if (!st) return;
    const stEl = stationLayer.querySelector(`[data-station="${e.stationId}"]`);
    if (!stEl) return;
    const color = activityColor(e.activity);
    const n = Math.max(0, Math.min(20, Number(e.people) || 0));
    const zr = stEl.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const hash = (e.id + ":" + i).split("").reduce((a, c) => a + c.charCodeAt(0), 0);
      const d = document.createElement("div");
      d.className = "person-dot pulse";
      d.style.background = color;
      const x = ((zr.left - stageRect.left) / stageRect.width) * 100 + 8 + (hash % 78) * 0.9;
      const y = ((zr.top - stageRect.top) / stageRect.height) * 100 + 12 + ((hash * 5) % 70) * 0.9;
      d.style.left = Math.min(96, Math.max(3, x)) + "%";
      d.style.top = Math.min(94, Math.max(4, y)) + "%";
      d.title = `${stationLabel(e.stationId)} · ${activityLabel(e.activity)} · ${e.people}人`;
      dotLayer.appendChild(d);
    }
  });

  // occupancy badges on stations
  const countBy = {};
  act.forEach(e => {
    countBy[e.stationId] = (countBy[e.stationId] || 0) + (Number(e.people) || 0);
  });
  Object.entries(countBy).forEach(([sid, n]) => {
    const el = stationLayer.querySelector(`[data-station="${sid}"]`);
    if (!el) return;
    const b = document.createElement("span");
    b.className = "occ-badge";
    b.textContent = n;
    el.appendChild(b);
  });

  const people = act.reduce((s, e) => s + (Number(e.people) || 0), 0);
  const stations = new Set(act.map(e => e.stationId)).size;
  const rooms = new Set(act.map(e => (stationById(e.stationId) || {}).roomId)).size;
  $("#statPeople").textContent = people;
  $("#statStations").textContent = stations;
  $("#statRooms").textContent = rooms;
  $("#statEvents").textContent = act.length;
  $("#clockReadout").textContent = fmt(state.t);
  $("#selectedReadout").textContent = stationLabel(state.selectedStation);
}

function renderLegend() {
  $("#legend").innerHTML = state.data.activityTypes.map(a =>
    `<span class="chip"><i style="background:${a.color}"></i>${a.label}</span>`
  ).join("") +
    `<span class="chip">工位可点选</span><span class="chip">数字角标=该工位人数</span>`;
}

function renderList() {
  const list = $("#entryList");
  const sorted = [...state.data.entries].sort((a, b) => parseTs(b.start) - parseTs(a.start));
  list.innerHTML = sorted.map(e => {
    const col = activityColor(e.activity);
    const imgs = (e.images || []).slice(0, 4).map(src => `<img src="${src}" alt="">`).join("");
    return `<article class="entry" data-id="${e.id}">
      <div class="bar" style="background:${col}"></div>
      <div>
        <h3>${stationLabel(e.stationId)} · ${activityLabel(e.activity)} · ${e.people}人</h3>
        <p>${fmt(parseTs(e.start))} → ${fmt(parseTs(e.end || e.start))}</p>
        <p>${e.note || "（无备注）"}</p>
        ${imgs ? `<div class="thumbs">${imgs}</div>` : ""}
      </div>
      <div class="ops">
        <button class="btn" data-act="jump">定位</button>
        <button class="btn" data-act="edit">编辑</button>
        <button class="btn" data-act="del">删除</button>
      </div>
    </article>`;
  }).join("") || `<p style="color:var(--muted);padding:12px">还没有记录。点击地图工位后保存观察。</p>`;

  list.onclick = (ev) => {
    const btn = ev.target.closest("button");
    const art = ev.target.closest(".entry");
    if (!btn || !art) return;
    const e = state.data.entries.find(x => x.id === art.dataset.id);
    if (!e) return;
    const act = btn.dataset.act;
    if (act === "jump") {
      state.t = parseTs(e.start) + 60000;
      state.selectedStation = e.stationId;
      $("#stationSelect").value = e.stationId;
      syncSlider();
      renderMap();
    } else if (act === "edit") {
      fillForm(e);
      state.editId = e.id;
      state.selectedStation = e.stationId;
      renderMap();
      toast("已载入编辑");
    } else if (act === "del") {
      state.data.entries = state.data.entries.filter(x => x.id !== e.id);
      persist();
      renderAll();
      toast("已删除");
    }
  };
}

function fillForm(e) {
  $("#stationSelect").value = e.stationId;
  $("#peopleInput").value = e.people;
  $("#activitySelect").value = e.activity;
  $("#noteInput").value = e.note || "";
  const local = d => {
    const p = n => String(n).padStart(2, "0");
    const x = new Date(d);
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
  };
  $("#startInput").value = local(e.start);
  $("#endInput").value = local(e.end || e.start);
}

function formToEntry(images) {
  const start = $("#startInput").value;
  const end = $("#endInput").value || start;
  const stationId = $("#stationSelect").value;
  const st = stationById(stationId);
  return {
    id: state.editId || ("e" + Math.random().toString(36).slice(2, 9)),
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    roomId: st ? st.roomId : "",
    stationId,
    people: Number($("#peopleInput").value || 0),
    activity: $("#activitySelect").value,
    note: $("#noteInput").value.trim(),
    images: images || [],
  };
}

function readFilesAsDataURLs(fileList) {
  return Promise.all([...fileList].map(f => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(f);
  })));
}

function persist() {
  localStorage.setItem("octo-space-log-v3", JSON.stringify(state.data));
}
function loadLocal() {
  try {
    const raw = localStorage.getItem("octo-space-log-v3") || localStorage.getItem("octo-space-log");
    if (!raw) return null;
    const data = JSON.parse(raw);
    data.entries = (data.entries || []).map(migrateEntry);
    data.schemaVersion = 2;
    return data;
  } catch { return null; }
}

function syncSlider() {
  const { min, max } = rangeOfData();
  const slider = $("#timeSlider");
  slider.min = String(min);
  slider.max = String(max);
  state.t = Math.min(max, Math.max(min, state.t || min));
  slider.value = String(state.t);
  $("#tickStart").textContent = fmt(min);
  $("#tickEnd").textContent = fmt(max);
}

function renderAll() {
  syncSlider();
  renderLegend();
  renderMap();
  renderList();
}

async function boot() {
  const [meta, base] = await Promise.all([
    fetch("./assets/map-meta.20261130c.json?v=20261130c").then(r => r.json()),
    fetch("./data/entries.json?v=20261130c").then(r => r.json()),
  ]);
  state.meta = meta;
  state.data = loadLocal() || base;
  state.data.entries = (state.data.entries || []).map(migrateEntry);
  const { min, max } = rangeOfData();
  state.t = min + (max - min) * 0.35;
  $("#mapImg").src = meta.image;
  populateSelects();
  renderAll();

  $("#stationSelect").addEventListener("change", e => {
    state.selectedStation = e.target.value;
    renderMap();
  });
  $("#timeSlider").addEventListener("input", e => {
    state.t = Number(e.target.value);
    renderMap();
  });
  $("#btnPlay").onclick = () => {
    if (state._timer) {
      clearInterval(state._timer); state._timer = null;
      $("#btnPlay").textContent = "播放流动";
      return;
    }
    $("#btnPlay").textContent = "暂停";
    state._timer = setInterval(() => {
      const { min, max } = rangeOfData();
      state.t += 15 * 60 * 1000;
      if (state.t > max) state.t = min;
      syncSlider();
      renderMap();
    }, 400);
  };

  $("#entryForm").onsubmit = async (ev) => {
    ev.preventDefault();
    let images = [];
    const files = $("#imageInput").files;
    if (files && files.length) images = await readFilesAsDataURLs(files);
    else if (state.editId) {
      const old = state.data.entries.find(e => e.id === state.editId);
      images = (old && old.images) || [];
    }
    const entry = formToEntry(images);
    if (state.editId) {
      state.data.entries = state.data.entries.map(e => e.id === state.editId ? entry : e);
      state.editId = null;
      toast("已更新");
    } else {
      state.data.entries.push(entry);
      toast("已添加到 " + stationLabel(entry.stationId));
    }
    persist();
    $("#imageInput").value = "";
    renderAll();
  };

  $("#btnExport").onclick = () => {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `space-log-stations-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast("已导出");
  };
  $("#btnImport").onclick = () => $("#importFile").click();
  $("#importFile").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const data = JSON.parse(await f.text());
    data.entries = (data.entries || []).map(migrateEntry);
    state.data = data;
    persist();
    renderAll();
    toast("已导入");
  };
  $("#btnReset").onclick = async () => {
    if (!confirm("清除本地修改并恢复示例？")) return;
    localStorage.removeItem("octo-space-log-v3");
    localStorage.removeItem("octo-space-log");
    state.data = await fetch("./data/entries.json?ts=" + Date.now()).then(r => r.json());
    renderAll();
    toast("已重置");
  };

  window.addEventListener("resize", () => renderMap());
}

boot().catch(err => {
  console.error(err);
  toast("加载失败：请用 Pages 或本地 server 打开");
});