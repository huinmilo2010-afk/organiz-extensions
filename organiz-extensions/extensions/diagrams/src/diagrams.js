const SVG_NS = "http://www.w3.org/2000/svg";
const NODE_WIDTH = 232;
const NODE_HEIGHT = 128;
const COLUMN_GAP = 86;
const ROW_GAP = 54;
const MIN_SCALE = 0.35;
const MAX_SCALE = 2.2;

const statusNames = {
  planning: "À préparer",
  active: "En cours",
  paused: "En pause",
  done: "Terminé",
};

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function safeText(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function projectStatus(project) {
  if (typeof project.status === "string" && project.status.trim()) return project.status;
  const counts = project.taskCounts;
  if (counts && typeof counts === "object") {
    const values = Object.values(counts).map((count) => Math.max(0, Number(count) || 0));
    const total = values.reduce((sum, count) => sum + count, 0);
    if (total > 0 && Number(counts.done) >= total) return "done";
    if (Number(counts.in_progress) > 0 || Number(counts.review) > 0 || Number(counts.done) > 0) return "active";
  }
  return "planning";
}

function normalizeProject(project) {
  const taskCounts = project.taskCounts && typeof project.taskCounts === "object" ? project.taskCounts : null;
  const taskTotal = taskCounts ? Object.values(taskCounts).reduce((sum, count) => sum + Math.max(0, Number(count) || 0), 0) : 0;
  const calculatedProgress = taskTotal ? Number(taskCounts.done ?? 0) / taskTotal * 100 : 0;
  return {
    id: String(project.id),
    name: safeText(project.name, "Projet sans nom"),
    description: safeText(project.description),
    status: projectStatus(project),
    progress: clamp(project.progress !== undefined && Number.isFinite(Number(project.progress)) ? Number(project.progress) : calculatedProgress, 0, 100),
    color: /^#[\da-f]{6}$/i.test(project.color ?? "") ? project.color : "#4B5563",
    dueDate: safeText(project.dueDate),
    members: Array.isArray(project.members) ? project.members : [],
    taskCounts,
  };
}

function normalizeRelation(relation, index) {
  return {
    id: String(relation.id ?? `relation-${index}`),
    sourceProjectId: String(relation.sourceProjectId ?? relation.source ?? ""),
    targetProjectId: String(relation.targetProjectId ?? relation.target ?? ""),
    label: safeText(relation.label),
  };
}

function createButton(label, text, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "diagrams-toolbar-button";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = text;
  button.addEventListener("click", action);
  return button;
}

/**
 * Mount the standalone Diagrams view into an existing element.
 *
 * Data contract:
 *   { projects: [{ id, name, description?, status?, progress?, color?, dueDate?, members?, taskCounts? }],
 *     relations: [{ id?, sourceProjectId, targetProjectId, label? }] }
 *
 * Node positions are kept in memory only. Persisting them requires a future host API.
 */
export function mountDiagrams(container, initialData = {}) {
  if (!(container instanceof HTMLElement)) throw new TypeError("Diagrams needs a mount element.");

  const positions = new Map();
  const view = { x: 0, y: 0, scale: 1 };
  let projects = [];
  let relations = [];
  let selectedProjectId = null;
  let gesture = null;
  let destroyed = false;

  const shell = document.createElement("section");
  shell.className = "organiz-diagrams";
  shell.innerHTML = `
    <header class="diagrams-header">
      <div>
        <p class="diagrams-eyebrow">ESPACE DE TRAVAIL</p>
        <h1 class="diagrams-title">Diagrams</h1>
        <p class="diagrams-subtitle">Visualisez les liens entre vos projets.</p>
      </div>
      <div class="diagrams-toolbar" aria-label="Outils de visualisation"></div>
    </header>
    <div class="diagrams-stage">
      <svg class="diagrams-canvas" role="application" aria-label="Carte des projets. Faites glisser les projets pour les organiser, et la zone vide pour la déplacer.">
        <defs>
          <marker id="diagrams-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" class="diagrams-arrowhead" />
          </marker>
        </defs>
        <g class="diagrams-world"></g>
      </svg>
      <aside class="diagrams-inspector" aria-live="polite"></aside>
      <p class="diagrams-empty" hidden>Aucun projet à afficher pour le moment.</p>
      <div class="diagrams-zoom-label" aria-live="polite"></div>
    </div>
    <footer class="diagrams-footer">Déplacez un projet ou faites glisser le fond. Molette : zoom.</footer>
  `;
  container.replaceChildren(shell);

  const toolbar = shell.querySelector(".diagrams-toolbar");
  const stage = shell.querySelector(".diagrams-stage");
  const canvas = shell.querySelector(".diagrams-canvas");
  const world = shell.querySelector(".diagrams-world");
  const inspector = shell.querySelector(".diagrams-inspector");
  const empty = shell.querySelector(".diagrams-empty");
  const zoomLabel = shell.querySelector(".diagrams-zoom-label");

  toolbar.append(
    createButton("Zoom arrière", "−", () => zoomAt(0.82)),
    createButton("Zoom avant", "+", () => zoomAt(1.22)),
    createButton("Centrer les projets", "Centrer", fit),
  );

  function getPosition(project, index) {
    if (!positions.has(project.id)) {
      const columns = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(projects.length))));
      const column = index % columns;
      const row = Math.floor(index / columns);
      positions.set(project.id, {
        x: 100 + column * (NODE_WIDTH + COLUMN_GAP),
        y: 90 + row * (NODE_HEIGHT + ROW_GAP),
      });
    }
    return positions.get(project.id);
  }

  function render() {
    if (destroyed) return;
    const projectIds = new Set(projects.map((project) => project.id));
    for (const id of positions.keys()) if (!projectIds.has(id)) positions.delete(id);
    if (!projectIds.has(selectedProjectId)) selectedProjectId = null;

    world.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.scale})`);
    world.replaceChildren();
    empty.hidden = projects.length > 0;
    zoomLabel.textContent = `${Math.round(view.scale * 100)} %`;

    for (const relation of relations) {
      const sourceIndex = projects.findIndex((project) => project.id === relation.sourceProjectId);
      const targetIndex = projects.findIndex((project) => project.id === relation.targetProjectId);
      if (sourceIndex < 0 || targetIndex < 0) continue;
      const source = getPosition(projects[sourceIndex], sourceIndex);
      const target = getPosition(projects[targetIndex], targetIndex);
      const x1 = source.x + NODE_WIDTH / 2;
      const y1 = source.y + NODE_HEIGHT / 2;
      const x2 = target.x + NODE_WIDTH / 2;
      const y2 = target.y + NODE_HEIGHT / 2;
      const line = svgElement("line", { x1, y1, x2, y2, class: "diagrams-edge", "marker-end": "url(#diagrams-arrow)" });
      world.append(line);
      if (relation.label) {
        const label = svgElement("text", { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 8, class: "diagrams-edge-label" });
        label.textContent = relation.label;
        world.append(label);
      }
    }

    projects.forEach((project, index) => {
      const position = getPosition(project, index);
      const group = svgElement("g", {
        transform: `translate(${position.x} ${position.y})`,
        class: `diagrams-node${selectedProjectId === project.id ? " is-selected" : ""}`,
        "data-project-id": project.id,
        role: "button",
        tabindex: "0",
        "aria-label": `${project.name}, ${statusNames[project.status] ?? project.status}, ${project.progress}%`,
        "aria-pressed": selectedProjectId === project.id ? "true" : "false",
      });
      group.append(svgElement("rect", { width: NODE_WIDTH, height: NODE_HEIGHT, rx: 12, class: "diagrams-node-card" }));
      group.append(svgElement("rect", { width: 4, height: NODE_HEIGHT - 2, x: 1, y: 1, rx: 2, fill: project.color, class: "diagrams-node-accent" }));

      const status = svgElement("text", { x: 18, y: 28, class: "diagrams-node-status" });
      status.textContent = statusNames[project.status] ?? project.status;
      const title = svgElement("text", { x: 18, y: 54, class: "diagrams-node-title" });
      title.textContent = project.name.length > 26 ? `${project.name.slice(0, 25)}…` : project.name;
      const description = svgElement("text", { x: 18, y: 77, class: "diagrams-node-description" });
      description.textContent = project.description.length > 36 ? `${project.description.slice(0, 35)}…` : project.description || "Aucune description renseignée";
      const progressTrack = svgElement("rect", { x: 18, y: 96, width: NODE_WIDTH - 36, height: 5, rx: 3, class: "diagrams-progress-track" });
      const progress = svgElement("rect", { x: 18, y: 96, width: (NODE_WIDTH - 36) * project.progress / 100, height: 5, rx: 3, class: "diagrams-progress-value", fill: project.color });
      const progressText = svgElement("text", { x: NODE_WIDTH - 18, y: 117, class: "diagrams-progress-label", "text-anchor": "end" });
      progressText.textContent = `${project.progress}%`;
      group.append(status, title, description, progressTrack, progress, progressText);
      world.append(group);
    });

    renderInspector();
  }

  function renderInspector() {
    const project = projects.find((item) => item.id === selectedProjectId);
    if (!project) {
      inspector.hidden = true;
      inspector.replaceChildren();
      return;
    }
    inspector.hidden = false;
    inspector.replaceChildren();
    const close = document.createElement("button");
    close.type = "button";
    close.className = "diagrams-inspector-close";
    close.setAttribute("aria-label", "Fermer le panneau du projet");
    close.textContent = "×";
    close.addEventListener("click", () => { selectedProjectId = null; render(); });
    const eyebrow = document.createElement("p");
    eyebrow.className = "diagrams-eyebrow";
    eyebrow.textContent = "PROJET";
    const title = document.createElement("h2");
    title.className = "diagrams-inspector-title";
    title.textContent = project.name;
    const description = document.createElement("p");
    description.className = "diagrams-inspector-description";
    description.textContent = project.description || "Aucune description renseignée.";
    const status = document.createElement("p");
    status.className = "diagrams-inspector-meta";
    status.textContent = `${statusNames[project.status] ?? project.status} · ${project.progress}% terminé`;
    inspector.append(close, eyebrow, title, description, status);
    if (project.dueDate) {
      const date = document.createElement("p");
      date.className = "diagrams-inspector-meta";
      date.textContent = `Échéance · ${project.dueDate}`;
      inspector.append(date);
    }
    if (project.members.length) {
      const members = document.createElement("p");
      members.className = "diagrams-inspector-meta";
      members.textContent = `${project.members.length} membre${project.members.length === 1 ? "" : "s"}`;
      inspector.append(members);
    }
  }

  function fit() {
    if (!projects.length) return;
    const bounds = stage.getBoundingClientRect();
    const columns = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(projects.length))));
    const rows = Math.ceil(projects.length / columns);
    const contentWidth = columns * NODE_WIDTH + (columns - 1) * COLUMN_GAP + 200;
    const contentHeight = rows * NODE_HEIGHT + (rows - 1) * ROW_GAP + 180;
    view.scale = clamp(Math.min(bounds.width / contentWidth, bounds.height / contentHeight), MIN_SCALE, 1.15);
    view.x = Math.max(16, (bounds.width - contentWidth * view.scale) / 2 - 100 * view.scale);
    view.y = Math.max(16, (bounds.height - contentHeight * view.scale) / 2 - 90 * view.scale);
    render();
  }

  function zoomAt(factor, clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    const point = canvas.createSVGPoint();
    point.x = clientX ?? bounds.left + bounds.width / 2;
    point.y = clientY ?? bounds.top + bounds.height / 2;
    const local = point.matrixTransform(canvas.getScreenCTM().inverse());
    const nextScale = clamp(view.scale * factor, MIN_SCALE, MAX_SCALE);
    const ratio = nextScale / view.scale;
    view.x = local.x - (local.x - view.x) * ratio;
    view.y = local.y - (local.y - view.y) * ratio;
    view.scale = nextScale;
    render();
  }

  function toWorldPoint(event) {
    const point = canvas.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(canvas.getScreenCTM().inverse());
    return { x: (local.x - view.x) / view.scale, y: (local.y - view.y) / view.scale };
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const node = event.target.closest?.("[data-project-id]");
    if (node) {
      const projectId = node.getAttribute("data-project-id");
      const start = toWorldPoint(event);
      const position = positions.get(projectId);
      gesture = { type: "node", pointerId: event.pointerId, projectId, start, origin: { ...position }, moved: false };
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    gesture = { type: "pan", pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: view.x, originY: view.y };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-panning");
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.type === "pan") {
      view.x = gesture.originX + event.clientX - gesture.startX;
      view.y = gesture.originY + event.clientY - gesture.startY;
    } else {
      const point = toWorldPoint(event);
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 1) gesture.moved = true;
      positions.set(gesture.projectId, { x: Math.max(0, gesture.origin.x + dx), y: Math.max(0, gesture.origin.y + dy) });
    }
    render();
  });

  function endGesture(event) {
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const completed = gesture;
    gesture = null;
    canvas.classList.remove("is-panning");
    try { canvas.releasePointerCapture(event.pointerId); } catch { /* The pointer may already have been released. */ }
    if (completed.type === "node" && !completed.moved) {
      selectedProjectId = completed.projectId;
      render();
    }
  }

  canvas.addEventListener("pointerup", endGesture);
  canvas.addEventListener("pointercancel", endGesture);
  canvas.addEventListener("keydown", (event) => {
    const node = event.target.closest?.("[data-project-id]");
    if (node && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      selectedProjectId = node.getAttribute("data-project-id");
      render();
    }
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomAt(event.deltaY < 0 ? 1.12 : 0.89, event.clientX, event.clientY);
  }, { passive: false });
  const onResize = () => fit();
  window.addEventListener("resize", onResize);

  function update(data = {}) {
    if (destroyed) return;
    projects = Array.isArray(data.projects) ? data.projects.map(normalizeProject) : projects;
    relations = Array.isArray(data.relations) ? data.relations.map(normalizeRelation) : relations;
    render();
    if (projects.length && view.x === 0 && view.y === 0) fit();
  }

  function destroy() {
    destroyed = true;
    window.removeEventListener("resize", onResize);
    container.replaceChildren();
  }

  update(initialData);
  requestAnimationFrame(fit);
  return { update, destroy };
}
