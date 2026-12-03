async function loadTree() {
  const base = document.body.dataset.dataBase || "../data/tree.json";
  const res = await fetch(base);
  if (!res.ok) throw new Error("missing");
  return res.json();
}

function findBranch(data, id) {
  const branches = data.branches || [];
  if (!branches.length) return null;
  if (!id) return branches[0];
  for (const branch of branches) {
    if (branch.id === id) return branch;
    for (const child of branch.children || []) {
      if (child.id === id) return branch;
      if ((child.children || []).some((leaf) => leaf.id === id)) return branch;
    }
  }
  return branches[0];
}

function labelPlacement(ang, x, y) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  if (c > 0.3) return { x: x + 14, y: y + 5, anchor: "start" };
  if (c < -0.3) return { x: x - 14, y: y + 5, anchor: "end" };
  if (s < 0) return { x: x, y: y - 18, anchor: "middle" };
  return { x: x, y: y + 24, anchor: "middle" };
}

function renderDiagram(svg, data, focusId, onPick) {
  const NS = "http://www.w3.org/2000/svg";
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const W = 960;
  const H = 520;
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  const cx = W / 2;
  const cy = H / 2;
  const branches = data.branches || [];
  const n = Math.max(branches.length, 1);

  const dot = document.createElementNS(NS, "circle");
  dot.setAttribute("cx", cx);
  dot.setAttribute("cy", cy);
  dot.setAttribute("r", "5");
  dot.setAttribute("fill", "#c83c2f");
  svg.appendChild(dot);

  branches.forEach((branch, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const r = 176;
    const x = cx + r * Math.cos(ang);
    const y = cy + r * Math.sin(ang);
    const active = branch.id === focusId;
    const x1 = cx + 18 * Math.cos(ang);
    const y1 = cy + 18 * Math.sin(ang);
    const mx = (x1 + x) / 2;
    const my = (y1 + y) / 2;
    const cpx = mx - (y - y1) * 0.16;
    const cpy = my + (x - x1) * 0.16;

    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", "M " + x1 + " " + y1 + " Q " + cpx + " " + cpy + " " + x + " " + y);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", active ? "#c83c2f" : "rgba(28,23,20,0.2)");
    path.setAttribute("stroke-width", active ? "1.5" : "1");
    svg.appendChild(path);

    const end = document.createElementNS(NS, "circle");
    end.setAttribute("cx", x);
    end.setAttribute("cy", y);
    end.setAttribute("r", active ? "4.5" : "3.5");
    end.setAttribute("fill", active ? "#c83c2f" : "#1c1714");
    svg.appendChild(end);

    const place = labelPlacement(ang, x, y);
    const g = document.createElementNS(NS, "g");
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-pressed", active ? "true" : "false");
    g.setAttribute("aria-label", branch.title);
    g.style.cursor = "pointer";

    const width = Math.max(52, branch.title.length * 18);
    const hitX = place.anchor === "start" ? place.x - 6 : place.anchor === "end" ? place.x - width : place.x - width / 2;
    const hit = document.createElementNS(NS, "rect");
    hit.setAttribute("x", hitX);
    hit.setAttribute("y", place.y - 20);
    hit.setAttribute("width", width + 10);
    hit.setAttribute("height", 32);
    hit.setAttribute("fill", "transparent");
    g.appendChild(hit);

    const text = document.createElementNS(NS, "text");
    text.setAttribute("x", place.x);
    text.setAttribute("y", place.y);
    text.setAttribute("text-anchor", place.anchor);
    text.setAttribute("class", active ? "hub-label is-active" : "hub-label");
    text.textContent = branch.title;
    g.appendChild(text);

    const choose = () => onPick(branch.id);
    g.addEventListener("click", choose);
    g.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        choose();
      }
    });
    svg.appendChild(g);
  });
}

function paragraphs(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function isQuotedLine(text) {
  const line = text.trim();
  return line.length > 2 && line.startsWith("「") && line.endsWith("」");
}

function appendBody(parent, text) {
  paragraphs(text).forEach((part) => {
    if (isQuotedLine(part)) {
      const quote = document.createElement("blockquote");
      quote.textContent = part;
      parent.appendChild(quote);
      return;
    }
    const p = document.createElement("p");
    p.textContent = part;
    parent.appendChild(p);
  });
}

function renderReading(root, branch) {
  root.innerHTML = "";
  if (!branch) return;
  const h2 = document.createElement("h2");
  h2.id = branch.id;
  h2.textContent = branch.title;
  root.appendChild(h2);

  if (paragraphs(branch.body).length) {
    const intro = document.createElement("div");
    intro.className = "intro";
    appendBody(intro, branch.body);
    root.appendChild(intro);
  }

  (branch.children || []).forEach((child) => {
    const article = document.createElement("article");
    article.id = child.id;
    article.className = "source";

    const h3 = document.createElement("h3");
    h3.textContent = child.title;
    article.appendChild(h3);

    if (child.meta) {
      const meta = document.createElement("p");
      meta.className = "meta";
      meta.textContent = child.meta;
      article.appendChild(meta);
    }

    if (paragraphs(child.body).length) appendBody(article, child.body);

    (child.children || []).forEach((leaf) => {
      const title = String(leaf.title || "").trim();
      const body = String(leaf.body || "").trim();
      if (!title && body) {
        paragraphs(body).forEach((part, index) => {
          const quote = document.createElement("blockquote");
          if (index === 0 && leaf.id) quote.id = leaf.id;
          quote.textContent = part;
          article.appendChild(quote);
        });
        return;
      }
      if (!title && !body) return;
      const note = document.createElement("div");
      note.className = "note";
      if (leaf.id) note.id = leaf.id;
      if (title) {
        const h4 = document.createElement("h4");
        h4.textContent = leaf.title;
        note.appendChild(h4);
      }
      if (body) appendBody(note, body);
      article.appendChild(note);
    });

    root.appendChild(article);
  });
}


function renderSwitch(root, data, focusId, onPick) {
  if (!root) return;
  root.innerHTML = "";
  (data.branches || []).forEach((branch) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = branch.title;
    const active = branch.id === focusId;
    button.className = active ? "is-active" : "";
    button.setAttribute("aria-pressed", active ? "true" : "false");
    button.addEventListener("click", () => onPick(branch.id));
    root.appendChild(button);
  });
}

window.OctoMap = { loadTree, findBranch, renderDiagram, renderReading, renderSwitch };
