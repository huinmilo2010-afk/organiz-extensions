const STATUS_LABELS = {
  planned: "Planifié",
  active: "En cours",
  on_hold: "En attente",
  done: "Terminé",
  unknown: "Non renseigné",
  backlog: "À planifier",
  todo: "À faire",
  in_progress: "En cours",
  review: "En revue",
};
const COLORS = ["#2563EB", "#0F766E", "#D97706", "#7C3AED", "#DC2626", "#64748B"];
const DEFAULT_WIDGETS = ["activity", "projects-created", "projects-completed", "project-status", "active-members"];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function chartMarkup(points, title, emptyLabel) {
  const rows = Array.isArray(points) ? points : [];
  if (!rows.length || rows.every((point) => Number(point.value) === 0)) {
    return `<p class="diagrams-empty">${escapeHtml(emptyLabel)}</p>`;
  }
  const max = Math.max(1, ...rows.map((point) => Number(point.value) || 0));
  return `<div class="diagrams-chart" role="img" aria-label="${escapeHtml(title)}">${rows.map((point, index) => {
    const value = Math.max(0, Number(point.value) || 0);
    const width = Math.max(0, Math.round((value / max) * 100));
    return `<div class="diagrams-bar-row"><span class="diagrams-bar-label">${escapeHtml(point.label)}</span><span class="diagrams-bar-track"><i style="width:${width}%;background:${COLORS[index % COLORS.length]}"></i></span><b>${value}</b></div>`;
  }).join("")}</div>`;
}

function cardsFor(analytics, widgetIds = DEFAULT_WIDGETS) {
  const points = analytics.series || [];
  const definitions = {
    activity: { title: "Activité hebdomadaire", field: "connections", empty: analytics.loginEventsAvailable ? "Aucune connexion enregistrée sur cette période." : "La collecte des connexions démarre à la prochaine connexion." },
    "projects-created": { title: "Projets créés", field: "createdProjects", empty: "Aucun projet créé sur cette période." },
    "projects-completed": { title: "Projets terminés", field: "completedProjects", empty: "Aucune fin de projet suivie sur cette période." },
    "organization-activity": { title: "Activité de l’organisation", field: "actions", empty: "Aucune activité enregistrée sur cette période." },
    "active-members": { title: "Membres actifs", field: "activeMembers", empty: "Aucune connexion enregistrée sur cette période." },
    evolution: { title: "Tâches terminées", field: "taskCompletions", empty: "Aucune transition de tâche suivie sur cette période." },
    "project-status": { title: "Répartition des projets", status: true },
  };
  return widgetIds.filter((id) => definitions[id]).map((id) => {
    const definition = definitions[id];
    const data = definition.status
      ? Object.entries(analytics.statusCounts || {}).map(([status, value]) => ({ label: STATUS_LABELS[status] || status, value }))
      : points.map((point) => ({ label: point.date, value: point[definition.field] }));
    return `<section class="diagrams-card"><h3>${escapeHtml(definition.title)}</h3>${chartMarkup(data, definition.title, definition.empty || "Aucune donnée disponible.")}</section>`;
  }).join("");
}

/**
 * Mount the Organiz Diagrams view with a server-authorized analytics snapshot.
 * The extension never contacts the database or fetches arbitrary remote code.
 * @param {HTMLElement} container
 * @param {{ workspace?: { id: string, name: string }, analytics?: object, settings?: object, locale?: "fr" | "en", onSettingsChange?: (settings: object) => void }} context
 */
export function mountDiagrams(container, context = {}) {
  if (!(container instanceof HTMLElement)) throw new TypeError("Diagrams needs a host container.");
  let state = context;
  let destroyed = false;

  function render() {
    if (destroyed) return;
    const data = state.analytics;
    const workspaceName = state.workspace?.name || "Espace de travail";
    if (!data) {
      container.innerHTML = `<section class="diagrams-root"><header><p>Organiz · Extension</p><h1>Diagrams</h1></header><p class="diagrams-empty">Les statistiques apparaîtront lorsque Organiz transmettra un instantané autorisé.</p></section>`;
      return;
    }
    const widgets = Array.isArray(state.settings?.homeWidgets) ? state.settings.homeWidgets : DEFAULT_WIDGETS;
    const series = data.series || [];
    const connections = series.reduce((sum, item) => sum + (Number(item.connections) || 0), 0);
    const active = data.membersActiveTotal || 0;
    container.innerHTML = `<section class="diagrams-root"><header><p>Organiz · ${escapeHtml(workspaceName)}</p><h1>Diagrams</h1><p class="diagrams-subtitle">Statistiques issues des données actuelles de cet espace.</p></header><div class="diagrams-summary"><div><span>Connexions</span><strong>${connections}</strong></div><div><span>Membres actifs</span><strong>${active}</strong></div><div><span>Projets suivis</span><strong>${Object.values(data.statusCounts || {}).reduce((a, b) => a + Number(b || 0), 0)}</strong></div></div><div class="diagrams-grid">${cardsFor(data, widgets)}</div>${data.historyNote ? `<p class="diagrams-note">${escapeHtml(data.historyNote)}</p>` : ""}</section>`;
  }

  render();
  return {
    update(next = {}) { state = { ...state, ...next }; render(); },
    destroy() { destroyed = true; container.replaceChildren(); },
  };
}
