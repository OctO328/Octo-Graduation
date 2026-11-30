const state = {
  meta: null,
  data: null,
  t: 0,
  selectedStation: "ap-bench-b",
  editId: null,
  _timer: null,
  // living agents on map
  agents: new Map(), // id -> {el, x, y, color, stationId, status}
  _raf: 0,
  _lastActiveKey: "",
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function toast(msg) {
  const t = $("#toast");
  if (!t) return;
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
function doorIdForRoom(roomId) {
  return roomId === "electronic-lab" ? "el-door" : "ap-door";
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
    bench: "rgba(61,139,255,.10)",
    machine: "rgba(250,176,5,.12)",
    collab: "rgba(123,97,255,.10)",
    storage: "rgba(134,142,150,.10)",
    circulation: "rgba(173,181,189,.06)",
  })[kind] || "rgba(255,255,255,.04)";
}
function migrateEntry(e) {
  if (e.stationId) return e;
  if (e.zoneId === "advanced-prototyping") return { ...e, roomId: "advanced-prototyping", stationId: "ap-bench-b" };
  if (e.zoneId === "electronic-lab") return { ...e, roomId: "electronic-lab", stationId: "el-bench-a" };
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

function stationCenterPct(stationId) {
  const s = stationById(stationId);
  if (!s) return { x: 50, y: 50 };
  const box = polyToBox(s.poly);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
function slotInStation(stationId, index, total) {
  const s = stationById(stationId);
  if (!s) return { x: 50, y: 50 };
  const box = polyToBox(s.poly);
  const cols = Math.ceil(Math.sqrt(Math.max(total, 1)));
  const rows = Math.ceil(total / cols);
  const c = index % cols;
  const r = Math.floor(index / cols);
  const padX = box.width * 0.18;
  const padY = box.height * 0.22;
  const x = box.left + padX + (cols <= 1 ? box.width / 2 - padX : (c / Math.max(cols - 1, 1)) * (box.width - 2 * padX));
  const y = box.top + padY + (rows <= 1 ? box.height / 2 - padY : (r / Math.max(rows - 1, 1)) * (box.height - 2 * padY));
  return { x, y };
}

function desiredAgents() {
  // stable ids per entry seat: entryId#i
  const act = activeEntries();
  const list = [];
  act.forEach(e => {
    const n = Math.max(0, Math.min(16, Number(e.people) || 0));
    for (let i = 0; i < n; i++) {
      list.push({
        id: `${e.id}#${i}`,
        entryId: e.id,
        stationId: e.stationId,
        roomId: e.roomId || (stationById(e.stationId) || {}).roomId,
        color: activityColor(e.activity),
        index: i,
        total: n,
        label: `${stationLabel(e.stationId)} · ${activityLabel(e.activity)}`,
      });
    }
  });
  return list;
}

function ensureAgentEl(agent) {
  let rec = state.agents.get(agent.id);
  if (rec) return rec;
  const el = document.createElement("div");
  el.className = "person-dot";
  el.style.background = agent.color;
  el.title = agent.label;
  $("#dotLayer").appendChild(el);
  const door = doorIdForRoom(agent.roomId);
  const spawn = stationCenterPct(door);
  el.style.left = spawn.x + "%";
  el.style.top = spawn.y + "%";
  el.style.opacity = "0";
  el.style.transform = "scale(0.4)";
  rec = { el, x: spawn.x, y: spawn.y, color: agent.color, stationId: agent.stationId, status: "entering" };
  state.agents.set(agent.id, rec);
  // next frame enter
  requestAnimationFrame(() => {
    const target = slotInStation(agent.stationId, agent.index, agent.total);
    rec.x = target.x; rec.y = target.y; rec.status = "present";
    el.style.opacity = "1";
    el.style.transform = "scale(1)";
    el.style.left = target.x + "%";
    el.style.top = target.y + "%";
  });
  return rec;
}

function dismissAgent(id) {
  const rec = state.agents.get(id);
  if (!rec || rec.status === "leaving") return;
  rec.status = "leaving";
  const roomId = (stationById(rec.stationId) || {}).roomId || "advanced-prototyping";
  const door = stationCenterPct(doorIdForRoom(roomId));
  const el = rec.el;
  el.classList.add("is-leaving");
  el.style.left = door.x + "%";
  el.style.top = door.y + "%";
  el.style.opacity = "0";
  el.style.transform = "scale(0.35)";
  const done = () => {
    el.remove();
    state.agents.delete(id);
  };
  el.addEventListener("transitionend", done, { once: true });
  setTimeout(done, 700);
}

function syncAgents() {
  const desired = desiredAgents();
  const desiredIds = new Set(desired.map(d => d.id));

  // leave
  for (const id of [...state.agents.keys()]) {
    if (!desiredIds.has(id)) dismissAgent(id);
  }

  // enter or restyle / reseat
  desired.forEach(agent => {
    const rec = ensureAgentEl(agent);
    if (rec.status === "leaving") return;
    rec.color = agent.color;
    rec.el.style.background = agent.color;
    rec.el.title = agent.label;
    // if station changed mid-life, walk there
    if (rec.stationId !== agent.stationId) {
      rec.stationId = agent.stationId;
    }
    const target = slotInStation(agent.stationId, agent.index, agent.total);
    // only update target if moved meaningfully (avoid jitter)
    if (Math.abs(rec.x - target.x) > 0.4 || Math.abs(rec.y - target.y) > 0.4 || rec.status === "entering") {
      rec.x = target.x; rec.y = target.y;
      rec.el.style.left = target.x + "%";
      rec.el.style.top = target.y + "%";
    }
    rec.status = "present";
    rec.el.classList.remove("is-leaving");
    rec.el.style.opacity = "1";
    rec.el.style.transform = "scale(1)";
  });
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

function renderStationsChrome() {
  const stationLayer = $("#stationLayer");
  const roomLayer = $("#roomLayer");
  // rooms only once structure - rebuild chrome when meta loads / selection changes
  roomLayer.innerHTML = "";
  stationLayer.innerHTML = "";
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
    el.innerHTML = `<span class="st-label">${s.name_zh}</span><span class="occ-badge" hidden>0</span>`;
    el.title = stationLabel(s.id);
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      state.selectedStation = s.id;
      $("#stationSelect").value = s.id;
      // update active class without full wipe of dots
      $$(".station").forEach(n => n.classList.toggle("active", n.dataset.station === s.id));
      $("#selectedReadout").textContent = stationLabel(s.id);
      toast("已选：" + stationLabel(s.id));
    });
    stationLayer.appendChild(el);
  });
}

function updateBadgesAndStats() {
  const act = activeEntries();
  const countBy = {};
  act.forEach(e => {
    countBy[e.stationId] = (countBy[e.stationId] || 0) + (Number(e.people) || 0);
  });
  $$(".station").forEach(el => {
    const n = countBy[el.dataset.station] || 0;
    const b = el.querySelector(".occ-badge");
    if (!b) return;
    if (n > 0) { b.hidden = false; b.textContent = n; }
    else b.hidden = true;
  });
  const people = act.reduce((s, e) => s + (Number(e.people) || 0), 0);
  $("#statPeople").textContent = people;
  $("#statStations").textContent = new Set(act.map(e => e.stationId)).size;
  $("#statRooms").textContent = new Set(act.map(e => (stationById(e.stationId) || {}).roomId)).size;
  $("#statEvents").textContent = act.length;
  $("#clockReadout").textContent = fmt(state.t);
  $("#selectedReadout").textContent = stationLabel(state.selectedStation);
}

function renderLegend() {
  $("#legend").innerHTML = state.data.activityTypes.map(a =>
    `<span class="chip"><i style="background:${a.color}"></i>${a.label}</span>`
  ).join("") +
    `<span class="chip">圆点从入口走入 / 走出</span>`;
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
      onTimeChanged();
    } else if (act === "edit") {
      fillForm(e);
      state.editId = e.id;
      state.selectedStation = e.stationId;
      $$(".station").forEach(n => n.classList.toggle("active", n.dataset.station === e.stationId));
      toast("已载入编辑");
    } else if (act === "del") {
      state.data.entries = state.data.entries.filter(x => x.id !== e.id);
      persist();
      renderList();
      onTimeChanged();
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
    const raw = localStorage.getItem("octo-space-log-v3") || localStorage.getItem("octo-space-log-v2");
    if (!raw) return null;
    const data = JSON.parse(raw);
    data.entries = (data.entries || []).map(migrateEntry);
    data.schemaVersion = 3;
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

function onTimeChanged() {
  updateBadgesAndStats();
  syncAgents();
}

function renderAll() {
  syncSlider();
  renderLegend();
  renderStationsChrome();
  renderList();
  onTimeChanged();
}

async function boot() {
  // versioned asset discovery from script tag
  const script = document.querySelector("script[src*='app.']");
  const verMatch = script && script.src.match(/app\.([^./]+)\.js/);
  const ver = verMatch ? verMatch[1] : "latest";
  const metaUrl = `./assets/map-meta.${ver}.json?v=${ver}`;
  const dataUrl = `./data/entries.json?v=${ver}`;

  // fallback if versioned meta missing
  let meta;
  try { meta = await fetch(metaUrl).then(r => { if (!r.ok) throw 0; return r.json(); }); }
  catch { meta = await fetch("./assets/map-meta.json").then(r => r.json()); }

  const base = await fetch(dataUrl).then(r => r.ok ? r.json() : fetch("./data/entries.json").then(x => x.json()));
  state.meta = meta;
  state.data = loadLocal() || base;
  state.data.entries = (state.data.entries || []).map(migrateEntry);
  const { min, max } = rangeOfData();
  state.t = min + (max - min) * 0.35;
  $("#mapImg").src = meta.image.includes("?") ? meta.image : (meta.image + `?v=${ver}`);
  populateSelects();
  renderAll();

  $("#stationSelect").addEventListener("change", e => {
    state.selectedStation = e.target.value;
    $$(".station").forEach(n => n.classList.toggle("active", n.dataset.station === state.selectedStation));
    $("#selectedReadout").textContent = stationLabel(state.selectedStation);
  });
  $("#timeSlider").addEventListener("input", e => {
    state.t = Number(e.target.value);
    onTimeChanged();
  });

  // smoother play: ease through time continuously
  $("#btnPlay").onclick = () => {
    if (state._timer) {
      cancelAnimationFrame(state._timer); state._timer = null;
      $("#btnPlay").textContent = "播放流动";
      return;
    }
    $("#btnPlay").textContent = "暂停";
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { min, max } = rangeOfData();
      // 18 minutes per real second
      state.t += dt * 18 * 60 * 1000;
      if (state.t > max) state.t = min;
      syncSlider();
      onTimeChanged();
      state._timer = requestAnimationFrame(step);
    };
    state._timer = requestAnimationFrame(step);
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
      toast("已添加 · 点将从入口走入");
    }
    persist();
    $("#imageInput").value = "";
    renderList();
    onTimeChanged();
  };

  $("#btnExport").onclick = () => {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `space-log-${new Date().toISOString().slice(0, 10)}.json`;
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
    // clear agents for clean re-enter
    state.agents.forEach(a => a.el.remove());
    state.agents.clear();
    renderAll();
    toast("已导入");
  };
  $("#btnReset").onclick = async () => {
    if (!confirm("清除本地修改并恢复示例？")) return;
    localStorage.removeItem("octo-space-log-v3");
    localStorage.removeItem("octo-space-log-v2");
    state.agents.forEach(a => a.el.remove());
    state.agents.clear();
    state.data = await fetch("./data/entries.json?ts=" + Date.now()).then(r => r.json());
    renderAll();
    toast("已重置");
  };

  window.addEventListener("resize", () => {
    // reseat without destroy
    onTimeChanged();
  });
}

boot().catch(err => {
  console.error(err);
  toast("加载失败");
});