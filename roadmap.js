"use strict";

const states = {
  pending: "To do", queued: "Queued", active: "In progress", waiting: "Upcoming",
  ready: "Ready to start", blocked: "Blocked", done: "Complete",
};
const dateOptions = { dateStyle: "medium", timeZone: "UTC" };
const activityDateOptions = { ...dateOptions, timeStyle: "short" };
const phaseList = document.getElementById("phase-list");
const message = document.getElementById("status-message");
const filterBar = document.querySelector(".filters");
let data;
let filter = "all";
let fingerprint = "";

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function dateText(instant, options = dateOptions) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(instant));
}

function addLabel(list, task) {
  const item = element("li");
  item.append(element("span", task.title));
  item.append(element("span", `${states[task.state]} · ${task.owner}`, "detail-meta"));
  if (task.check) item.append(element("p", task.check, "task-check"));
  list.append(item);
}

function phaseElement(phase, open) {
  const details = element("details", null, "phase");
  details.id = phase.id;
  details.open = open;

  const summary = element("summary");
  const state = element("span", states[phase.state], "phase-state");
  state.dataset.state = phase.state;
  const expander = element("span", null, "expander");
  expander.setAttribute("aria-hidden", "true");
  summary.append(state, element("span", phase.title, "phase-title"),
    element("span", phase.summary, "phase-summary"), expander);

  const body = element("div", null, "phase-body");
  const tasks = element("ul", null, "task-list");
  phase.tasks.forEach(task => addLabel(tasks, task));
  body.append(element("h3", "Technical checks"), tasks,
    element("h3", "What to write"), element("p", phase.writing));

  if (phase.activity.length) {
    const activity = element("ol", null, "activity");
    phase.activity.forEach(update => {
      const entry = element("li");
      const date = element("time", `${dateText(update.date, activityDateOptions)} UTC`);
      date.dateTime = update.date;
      const context = element("span", null, "detail-meta");
      context.append(date, ` · ${update.task}`);
      entry.append(element("span", update.note), context);
      activity.append(entry);
    });
    body.append(element("h3", "Activity"), activity);
  }

  details.append(summary, body);
  return details;
}

function applyFilter() {
  let visible = 0;
  data.phases.forEach(phase => {
    const selected = filter === "all" || (filter === "current" && phase.id === data.current)
      || (filter === "done" && phase.state === "done");
    document.getElementById(phase.id).hidden = !selected;
    visible += Number(selected);
  });
  message.textContent = visible ? "" : "No phases in this view yet.";
}

function render() {
  const previous = new Map(Array.from(phaseList.children, phase => [phase.id, phase.open]));
  const focusId = document.activeElement?.closest("details")?.id;
  const deepLink = location.hash.slice(1);
  const current = data.phases.find(phase => phase.id === data.current);
  const completed = data.phases.filter(phase => phase.state === "done").length;
  const progress = document.getElementById("progress");
  const currentLink = document.getElementById("current");
  const lastUpdated = document.getElementById("last-updated");
  currentLink.textContent = current?.title ?? "All phases complete";
  currentLink.href = current ? `#${current.id}` : "#milestones";
  document.getElementById("study-title").textContent = data.title;
  document.getElementById("study-description").textContent = data.description;
  document.getElementById("overview-count").textContent = `${completed} of ${data.phases.length} phases complete`;
  lastUpdated.hidden = !data.updated;
  if (data.updated) {
    lastUpdated.dateTime = data.updated;
    lastUpdated.textContent = `Updated ${dateText(data.updated)}`;
  }
  phaseList.replaceChildren(...data.phases.map(phase => phaseElement(phase,
    previous.get(phase.id) ?? (phase.id === data.current || phase.id === deepLink))));
  progress.hidden = false;
  filterBar.hidden = false;
  applyFilter();
  if (focusId) document.getElementById(focusId)?.querySelector("summary")?.focus({ preventScroll: true });
}

function selectFilter(value) {
  filter = value;
  filterBar.querySelectorAll("button").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
  });
  applyFilter();
}

filterBar.addEventListener("click", event => {
  const button = event.target.closest("button[data-filter]");
  if (button && data) selectFilter(button.dataset.filter);
});

function openLinkedPhase() {
  const target = document.getElementById(location.hash.slice(1));
  if (target instanceof HTMLDetailsElement) {
    if (target.hidden) selectFilter("all");
    target.open = true;
    target.scrollIntoView();
  }
}

window.addEventListener("hashchange", openLinkedPhase);

async function refresh() {
  try {
    const response = await fetch("roadmap.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`Roadmap returned ${response.status}`);
    const raw = await response.text();
    if (raw !== fingerprint) {
      const firstLoad = !data;
      data = JSON.parse(raw);
      render();
      fingerprint = raw;
      if (firstLoad && location.hash) openLinkedPhase();
    } else {
      applyFilter();
    }
  } catch {
    message.textContent = data ? "Showing the last loaded roadmap."
      : "The roadmap could not load. Refresh to try again.";
  }
}

void refresh();
setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
