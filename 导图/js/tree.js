async function loadTree() {
  const base = document.body.dataset.dataBase || "../data/tree.json";
  const res = await fetch(base);
  if (!res.ok) throw new Error("无法加载 tree.json");
  return res.json();
}

function kindClass(kind) {
  return kind || "gray";
}

function renderLegend(el) {
  const items = [
    ["claim", "主张", "#7eb6e8"],
    ["spark", "启发", "#f3c96b"],
    ["observe", "观察", "#7dcf91"],
    ["phenomenon", "现象", "#f0b27a"],
    ["tension", "矛盾", "#e89ac4"],
    ["lit", "文献/对接", "#b39ddb"],
    ["source", "来源", "#6ecfc8"],
    ["gray", "待验", "#b0b0b0"],
  ];
  el.innerHTML = items
    .map(([k, label, c]) => `<span class="chip"><i class="dot" style="background:${c}"></i>${label}</span>`)
    .join("");
}

function renderHierarchy(container, data) {
  container.innerHTML = "";
  data.branches.forEach((b) => {
    const det = document.createElement("details");
    det.className = "branch";
    det.open = b.id === "interview" || b.id === "meaning";
    det.innerHTML = `<summary><span>${b.title}</span><span class="chip">一级分支</span></summary>`;
    const body = document.createElement("div");
    body.className = "branch-body";
    (b.children || []).forEach((p) => {
      const box = document.createElement("div");
      box.className = "person";
      const meta = p.meta ? `<span class="chip">${p.meta}</span>` : `<span class="chip">二级</span>`;
      box.innerHTML = `<h3><span>${p.title}</span>${meta}</h3>`;
      const leaves = document.createElement("div");
      leaves.className = "leaves";
      (p.children || []).forEach((leaf) => {
        const card = document.createElement("article");
        card.className = `leaf ${kindClass(leaf.kind)}`;
        card.innerHTML = `<h4>${leaf.title}</h4><p>${leaf.body || ""}</p>`;
        leaves.appendChild(card);
      });
      box.appendChild(leaves);
      body.appendChild(box);
    });
    det.appendChild(body);
    container.appendChild(det);
  });
}

function polar(cx, cy, r, ang) {
  return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
}

function renderRadial(svg, data) {
  const NS = "http://www.w3.org/2000/svg";
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const vb = svg.viewBox.baseVal;
  const W = vb && vb.width ? vb.width : 1200;
  const H = vb && vb.height ? vb.height : 800;
  const cx = W / 2;
  const cy = H / 2;
  const branches = data.branches || [];
  const n = Math.max(branches.length, 1);

  function line(x1, y1, x2, y2, opacity = 0.35) {
    const p = document.createElementNS(NS, "path");
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    // slight curve via quadratic
    const cpx = mx - (y2 - y1) * 0.08;
    const cpy = my + (x2 - x1) * 0.08;
    p.setAttribute("d", `M ${x1} ${y1} Q ${cpx} ${cpy} ${x2} ${y2}`);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", "#466B4C");
    p.setAttribute("stroke-width", "1.4");
    p.setAttribute("opacity", String(opacity));
    svg.appendChild(p);
  }

  function circle(x, y, r, fill, stroke = "none") {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", r);
    c.setAttribute("fill", fill);
    if (stroke !== "none") {
      c.setAttribute("stroke", stroke);
      c.setAttribute("stroke-width", "2");
    }
    svg.appendChild(c);
    return c;
  }

  function text(x, y, str, cls, anchor = "middle") {
    const t = document.createElementNS(NS, "text");
    t.setAttribute("x", x); t.setAttribute("y", y);
    t.setAttribute("text-anchor", anchor);
    t.setAttribute("class", cls);
    // wrap roughly
    const max = 14;
    if (str.length <= max) {
      t.textContent = str;
    } else {
      const words = str;
      const l1 = words.slice(0, max);
      const l2 = words.slice(max, max * 2);
      const tspan1 = document.createElementNS(NS, "tspan");
      tspan1.setAttribute("x", x); tspan1.setAttribute("dy", "0"); tspan1.textContent = l1;
      const tspan2 = document.createElementNS(NS, "tspan");
      tspan2.setAttribute("x", x); tspan2.setAttribute("dy", "14"); tspan2.textContent = l2 + (words.length > max * 2 ? "…" : "");
      t.appendChild(tspan1); t.appendChild(tspan2);
    }
    svg.appendChild(t);
  }

  // center
  circle(cx, cy, 78, "#466B4C");
  text(cx, cy - 6, "核心主张", "hub-label");
  text(cx, cy + 18, data.center.title.slice(0, 12) + "…", "center-label");

  branches.forEach((b, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const [hx, hy] = polar(cx, cy, 210, ang);
    line(cx, cy, hx, hy, 0.45);
    circle(hx, hy, 42, "#466B4C");
    text(hx, hy + 4, b.title, "hub-label");

    const kids = b.children || [];
    kids.forEach((p, j) => {
      const spread = Math.min(0.55, 0.18 * Math.max(kids.length, 1));
      const a2 = ang - spread / 2 + (kids.length === 1 ? spread / 2 : (j * spread) / Math.max(kids.length - 1, 1));
      const [px, py] = polar(cx, cy, 360, a2);
      line(hx, hy, px, py, 0.3);
      circle(px, py, 28, "#e8f0e9", "#466B4C");
      text(px, py + 4, p.title.slice(0, 10), "node-label");

      const leaves = p.children || [];
      leaves.slice(0, 8).forEach((leaf, k) => {
        const leafSpread = Math.min(0.42, 0.08 * Math.max(leaves.length, 1));
        const a3 = a2 - leafSpread / 2 + (leaves.length === 1 ? leafSpread / 2 : (k * leafSpread) / Math.max(Math.min(leaves.length, 8) - 1, 1));
        const [lx, ly] = polar(cx, cy, 500, a3);
        line(px, py, lx, ly, 0.18);
        circle(lx, ly, 7, "#f3c96b");
      });
    });
  });
}

window.OctoMap = { loadTree, renderLegend, renderHierarchy, renderRadial };