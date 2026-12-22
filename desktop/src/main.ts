import "./style.css";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { History, ResetProgress, View } from "./ipc-types";
import { createCommands } from "./ui/commands";
import { createCompactLayout } from "./ui/compact-layout";
import { createDialog } from "./ui/dialog";
import { createSettings } from "./ui/settings";
import { mountShell } from "./ui/shell";
import { createHistoryView } from "./ui/workspace/history-view";
import { createWorkspace } from "./ui/workspace/workspace";
import { WindowLayout } from "./window-layout";

export { formatTime } from "./ui/workspace/timer";

let view: View = {
  snapshot: null,
  connection: "disconnected",
  endpoint: "",
  has_token: false,
  pending: null,
  error: null,
  profile: "default",
  preview: false,
};
let history: History | null = null;
let historyVisible = window.innerWidth >= 980;
let localError: string | null = null;
let lastViewRevision: number | undefined;

const getView = () => view;
const shell = mountShell(document.querySelector<HTMLElement>("#app")!);
const { workspace } = shell;
const dialog = createDialog(shell.modal);
const windowLayout = new WindowLayout();
const historyView = createHistoryView(workspace, loadHistory);
const commands = createCommands({
  workspace,
  dialogContent: dialog.content,
  getView,
  clearError: () => {
    localError = null;
  },
  showError,
  render,
});
const settings = createSettings({ dialog, commands, getView, showError, theme: shell.theme });
const layout = createCompactLayout({
  workspace,
  windowLayout,
  hasSnapshot: () => !!view.snapshot,
  closeDialog: () => {
    if (dialog.element.open) dialog.close();
  },
  prepareDetails: renderCompactHistory,
  onChange: handleLayoutChange,
  showError,
});
const workspaceView = createWorkspace({
  workspace,
  getView,
  commands,
  dialog,
  layout,
  openSetup: () => settings.open(),
  openConnectionSettings: () => settings.open(),
  toggleHistory,
  openFullHistory,
  showError,
});

shell.settingsButton.addEventListener("click", () => settings.open());
shell.historyButton.addEventListener("click", toggleHistory);
document.addEventListener("contextmenu", (event) => {
  const target = event.target as HTMLElement | null;
  if (!target?.closest("input, textarea, [contenteditable]")) {
    event.preventDefault();
  }
});
window.addEventListener("keydown", (event) => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (dialog.element.open || !view.snapshot || document.querySelector(":popover-open")) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, [contenteditable]")) return;
  const key = event.key.toLowerCase();
  if (key === "h" && !layout.compact) {
    event.preventDefault();
    toggleHistory();
  } else if (key === "s" && commands.available() && view.snapshot.state.status !== "idle") {
    event.preventDefault();
    workspaceView.reset();
  }
});
setInterval(workspaceView.updateCountdown, 200);
void boot();

function render() {
  layout.syncButtons();
  shell.renderBanner(view, localError, commands);
  if (!view.snapshot) layout.placeToolbar();
  workspaceView.render(historyVisible);
  if (view.snapshot) layout.placeToolbar();
  if (view.snapshot) renderHistory();
  settings.render();
  commands.renderFeedback();
  workspaceView.updateCountdown();
}

function showError(error: string) {
  if (dialog.element.open) {
    dialog.setError(error);
  } else {
    localError = error;
    shell.renderBanner(view, localError, commands);
  }
}

async function call<T>(name: string): Promise<T | undefined> {
  try {
    return await invoke<T>(name);
  } catch (error) {
    showError(String(error));
    return undefined;
  }
}

async function loadHistory() {
  await call("request_history");
}

function renderCompactHistory() {
  historyView.renderCompactHistory(history, commands.connected());
}

function renderHistory() {
  if (historyVisible) {
    historyView.renderHistory(
      history,
      commands.connected(),
      view.snapshot?.state.balance_seconds ?? 0,
    );
  }
  if (layout.details) renderCompactHistory();
}

function toggleHistory() {
  historyVisible = !historyVisible;
  render();
  if (historyVisible) void loadHistory();
}

function openFullHistory() {
  if (layout.changing) return;
  historyView.selectRecent();
  void layout.change(false, false, true);
}

function handleLayoutChange(showHistory: boolean) {
  if (layout.details && commands.connected()) void loadHistory();
  if (showHistory) {
    historyVisible = true;
    if (commands.connected()) void loadHistory();
  }
  render();
}

function applyView(next: View) {
  workspaceView.acceptSnapshot(next.snapshot);
  const previous = view;
  const revision = next.snapshot?.state.revision;
  const revisionChanged = revision !== lastViewRevision;
  const reconnected = next.connection === "connected" && previous.connection !== "connected";
  const serverChanged = next.endpoint !== previous.endpoint;
  if (serverChanged) history = null;
  lastViewRevision = revision;
  view = next;

  commands.syncFeedback();
  render();
  settings.syncView();
  if (
    (historyVisible || layout.details) &&
    (revisionChanged || reconnected || serverChanged) &&
    commands.connected()
  ) {
    void loadHistory();
  }
  if (dialog.element.open && view.error && view.error !== previous.error) {
    dialog.setError(view.error);
  }
}

async function boot() {
  try {
    await windowLayout.fitStartup();
  } catch (error) {
    console.error("Could not fit startup window to monitor work area", error);
  }
  await listen<View>("restbank:view", ({ payload }) => applyView(payload));
  await listen<History>("restbank:history", ({ payload }) => {
    history = payload;
    renderHistory();
  });
  await listen<ResetProgress | null>("restbank:reset", ({ payload }) => {
    workspaceView.confirmReset(payload);
  });
  const initial = await call<View>("get_view");
  if (initial) applyView(initial);
  else render();
}
