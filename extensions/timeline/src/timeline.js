export const extensionId = "org.organiz.timeline";

// Host-controlled extension module. Organiz supplies authorized data and callbacks;
// this package does not access the database, make network requests, or execute remote code.
export function mountTimeline(container, host) {
  if (!container || !host || host.apiVersion !== "org.organiz.timeline.v1") throw new Error("Timeline API v1 is required");
  const settings = { showProjects: true, showTasks: true, period: 30, ...(host.settings || {}) };
  const root = document.createElement("section");
  root.className = "organiz-timeline-extension";
  const heading = document.createElement("h2");
  heading.textContent = "Frise chronologique";
  root.append(heading);
  const rows = document.createElement("div");
  rows.className = "organiz-timeline-extension__rows";
  for (const project of host.data?.projects || []) {
    if (!settings.showProjects) continue;
    const row = document.createElement("button");
    row.type = "button";
    row.className = "organiz-timeline-extension__row";
    row.textContent = `${project.name} · ${project.startDate || project.createdAt} → ${project.dueDate || "Sans date de fin"}`;
    row.addEventListener("click", () => host.actions?.openProject?.(project.id));
    rows.append(row);
  }
  root.append(rows);
  container.replaceChildren(root);
  return () => container.replaceChildren();
}
