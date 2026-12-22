import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type { View } from "../ipc-types";
import type { Commands } from "./commands";
import { escape, icon } from "./markup";

export function mountShell(root: HTMLElement) {
  root.innerHTML = `
    <main>
      <div id="banner" role="status" aria-live="polite"></div>
      <div id="workspace-controls-fallback">
        <div class="workspace-controls" role="group" aria-label="Workspace controls">
          <div class="workspace-view-controls">
            <button class="icon-button" id="history-toggle" aria-label="Toggle history" title="History (H)">
              ${icon("history")}<span class="workspace-control-label">History</span>
            </button>
            <button class="icon-button" id="compact-toggle" disabled
                    aria-label="Enter compact mode" title="Compact mode">
              <span class="workspace-control-icon">${icon("compact")}</span>
              <span class="workspace-control-label">Compact</span>
            </button>
          </div>
          <button class="icon-button" id="theme" aria-label="Toggle color theme" title="Toggle theme">${icon("sun")}</button>
          <button class="icon-button" id="settings" aria-label="Open settings" title="Settings">
            ${icon("settings")}<span class="workspace-control-label">Settings</span>
          </button>
        </div>
      </div>
      <div id="workspace"></div>
    </main>
    <dialog id="modal"><div id="modal-content"></div></dialog>
  `;
  setupTheme(root.querySelector("#theme")!);

  const banner = root.querySelector<HTMLDivElement>("#banner")!;
  let renderedBanner: string | undefined;

  function renderBanner(view: View, localError: string | null, commands: Commands) {
    const error = localError ?? view.error ?? view.snapshot?.storage_error;
    const preview = view.preview
      ? '<div class="notice preview">TEST MODE · Short sessions · Separate data</div>'
      : "";
    const errorNotice = error ? `<div class="notice error">${escape(error)}</div>` : "";
    const retry = view.snapshot?.storage_error
      ? '<button id="retry-storage" class="secondary">Retry storage</button>'
      : "";
    const notices = `${preview}${errorNotice}${retry}`;
    if (renderedBanner !== notices) {
      renderedBanner = notices;
      banner.innerHTML = notices;
      banner.querySelector("#retry-storage")?.addEventListener("click", () => {
        void commands.send({ type: "retry_storage" });
      });
    }
    const retryStorage = banner.querySelector<HTMLButtonElement>("#retry-storage");
    if (retryStorage) commands.lockControl(retryStorage, !commands.connected());
  }

  return {
    workspace: root.querySelector<HTMLDivElement>("#workspace")!,
    modal: root.querySelector<HTMLDialogElement>("#modal")!,
    settingsButton: root.querySelector<HTMLButtonElement>("#settings")!,
    historyButton: root.querySelector<HTMLButtonElement>("#history-toggle")!,
    renderBanner,
  };
}

function setupTheme(button: Element) {
  const saved = localStorage.getItem("restbank:theme");
  let theme: "dark" | "light" = saved === "dark" || saved === "light"
    ? saved
    : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  let nativeThemeUpdate = Promise.resolve();

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    button.setAttribute(
      "title",
      theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
    );
    const selected = theme;
    // Serialize native updates so rapid toggles keep the final selected theme.
    nativeThemeUpdate = nativeThemeUpdate
      .then(async () => {
        const win = getCurrentWebviewWindow();
        await win.setTheme(selected);
        await win.setBackgroundColor(selected === "dark" ? "#0f1117" : "#f5f5f8");
      })
      .catch((error) => console.error("Could not update window theme:", error));
  }

  applyTheme();
  button.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme();
    localStorage.setItem("restbank:theme", theme);
  });
}
