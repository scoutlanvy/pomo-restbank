import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import type { View } from "../ipc-types";
import { pendingFeedbackMarkup, type Commands } from "./commands";
import type { Dialog } from "./dialog";
import { escape } from "./markup";

type SettingsOptions = {
  dialog: Dialog;
  commands: Commands;
  getView: () => View;
  showError: (error: string) => void;
};

export function createSettings({ dialog, commands, getView, showError }: SettingsOptions) {
  const { content, element } = dialog;
  let pendingSave: { form: HTMLFormElement; revision: number } | null = null;
  const applicationVersion = getVersion().catch((error) => {
    console.error("Unable to read application version", error);
    return null;
  });

  function quit() {
    void invoke("quit_application").catch((error) => showError(String(error)));
  }

  element.addEventListener("close", () => {
    if (getView().initializing && content.querySelector("#local-setup")) quit();
  });

  function canEdit() {
    return commands.usable() && getView().snapshot?.state.status === "idle";
  }

  function render() {
    const preferences = content.querySelector<HTMLFormElement>("#preferences");
    if (!preferences) return;

    const view = getView();
    const idle = view.snapshot?.state.status === "idle";
    const mode = content.querySelector<HTMLSelectElement>("#backend-mode")!;
    mode.disabled = commands.pending() || (commands.connected() && !idle);
    content.querySelector("#mode-status")!.textContent = modeStatus(view);

    const unavailable = !commands.available() || !idle;
    commands.lockControl(preferences.querySelector("fieldset")!, unavailable);
    commands.lockControl(
      preferences.querySelector<HTMLButtonElement>('[type="submit"]')!,
      unavailable,
    );
    content.querySelector<HTMLElement>("#preferences-hint")!.hidden = !unavailable;
    commands.lockControl(
      content.querySelector<HTMLButtonElement>('#connection-form [type="submit"]')!,
      false,
    );
  }

  function syncView() {
    const view = getView();
    if (view.initializing && !element.open) openLocalSetup();
    if (!view.initializing && content.querySelector("#local-setup")) dialog.close();

    if (
      element.open &&
      pendingSave &&
      pendingSave.form === content.querySelector("#preferences") &&
      !view.pending &&
      view.snapshot &&
      view.snapshot.state.revision > pendingSave.revision
    ) {
      if (!view.error) dialog.close();
      pendingSave = null;
    }
  }

  function open(connectionOnly = false) {
    pendingSave = null;
    const view = getView();
    dialog.open("Settings", settingsMarkup(view, canEdit()));
    const tabs = Array.from(content.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    function selectTab(id: string) {
      tabs.forEach((tab) => {
        const selected = tab.getAttribute("aria-controls") === id;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        content.querySelector<HTMLElement>(`#${tab.getAttribute("aria-controls")}`)!.hidden = !selected;
      });
      element.scrollTop = 0;
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => selectTab(tab.getAttribute("aria-controls")!));
      tab.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
        tabs[next].click();
        tabs[next].focus();
      });
    });
    selectTab(connectionOnly ? "settings-application" : "settings-timer");

    const versionLabel = content.querySelector("#application-version")!;
    void applicationVersion.then((version) => {
      versionLabel.textContent = version ? `Version ${version}` : "Version unavailable";
    });
    const preferences = content.querySelector<HTMLFormElement>("#preferences")!;
    const volume = preferences.querySelector<HTMLInputElement>("#tick-volume")!;
    const volumeOutput = preferences.querySelector("#volume-output")!;
    volume.addEventListener("input", () => {
      volumeOutput.textContent = `${volume.value}%`;
      volume.style.setProperty("--volume-fill", `${Number(volume.value) / 4}%`);
    });
    preferences.querySelector("#cancel-preferences")!.addEventListener("click", dialog.close);
    preferences.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!canEdit()) {
        render();
        return;
      }
      dialog.setError("");
      const save = {
        form: preferences,
        revision: getView().snapshot!.state.revision,
      };
      const alarmDuration = preferences.querySelector<HTMLSelectElement>("#alarm-duration")!;
      const scope = preferences.querySelector<HTMLSelectElement>("#scope")!;
      const tickSound = preferences.querySelector<HTMLInputElement>("#tick-sound")!;
      pendingSave = save;
      const sent = await commands.send({
        type: "save_settings",
        alarm_sound_seconds: Number(alarmDuration.value),
        focus_scope: scope.value,
        tick_sound: tickSound.checked,
        tick_volume: Number(volume.value),
      });
      if (!sent && pendingSave === save) pendingSave = null;
    });

    const connection = content.querySelector<HTMLFormElement>("#connection-form")!;
    const endpoint = connection.querySelector<HTMLInputElement>("#endpoint")!;
    const token = connection.querySelector<HTMLInputElement>("#token")!;
    connection.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await invoke("connect_server", { endpoint: endpoint.value.trim(), token: token.value });
        dialog.close();
      } catch (error) {
        showError(String(error));
      }
    });

    content.querySelector("#retry-settings-pending")!.addEventListener("click", commands.retry);
    render();
    commands.renderFeedback();
    bindApplicationPreferences();
    if (connectionOnly && view.backend !== "local") endpoint.focus();
  }

  function bindApplicationPreferences() {
    const form = content.querySelector<HTMLFormElement>("#application-preferences")!;
    form.querySelector("#quit-application")!.addEventListener("click", quit);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await invoke("save_application_preferences", {
          backend: form.querySelector<HTMLSelectElement>("#backend-mode")!.value,
          closeBehavior: form.querySelector<HTMLSelectElement>("#close-behavior")!.value,
        });
        form.querySelector("#application-saved")!.textContent =
          "Settings saved. Quit and reopen the app to apply a mode change.";
      } catch (error) {
        showError(String(error));
      }
    });
  }

  function openLocalSetup() {
    pendingSave = null;
    dialog.open("Start your Local timer", `
      <div id="local-setup">
        <p>
          Keep your subject, history, break balance, and progress by importing
          the Pomo Restbank server data on this laptop.
        </p>
        <p class="hint">
          Stop the source server first. A backup is created; server data is never deleted.
          The copied timer opens paused. Local and Server data stay separate.
        </p>
        <div class="dialog-actions">
          <button class="secondary" id="cancel-local-setup">Cancel and quit</button>
          <button class="secondary" id="fresh-local">Start fresh</button>
          <button class="primary" id="import-local">Import existing data</button>
        </div>
        <p id="import-status" role="status"></p>
      </div>
    `);
    const setup = content.querySelector("#local-setup")!;
    const buttons = setup.querySelectorAll<HTMLButtonElement>("button");
    const status = setup.querySelector("#import-status")!;
    const importButton = setup.querySelector("#import-local")!;
    let busy = false;

    async function initialize(importData: boolean) {
      if (busy) return;
      busy = true;
      buttons.forEach((button) => {
        button.disabled = true;
      });
      status.textContent = importData
        ? "Creating backup and importing..."
        : "Creating Local data...";
      try {
        await invoke("initialize_local", { import: importData });
      } catch (error) {
        showError(String(error));
        status.textContent = "No existing data was replaced. Fix the issue and Retry.";
        importButton.textContent = "Retry import";
      } finally {
        busy = false;
        buttons.forEach((button) => {
          button.disabled = false;
        });
      }
    }

    setup.querySelector("#cancel-local-setup")!.addEventListener("click", quit);
    setup.querySelector("#fresh-local")!.addEventListener("click", () => void initialize(false));
    importButton.addEventListener("click", () => void initialize(true));
  }

  return { open, openLocalSetup, render, syncView };
}

function modeStatus(view: View) {
  return view.next_backend && view.next_backend !== view.backend
    ? "Mode saved. Quit and reopen the app to apply it."
    : `Active mode: ${view.backend === "local" ? "Local" : "Server"}`;
}

function applicationSettingsMarkup(view: View) {
  const next = view.next_backend ?? view.backend ?? "server";
  const backup = view.backup_path ? `
    <details>
      <summary>Import backup</summary>
      <p class="hint">${escape(view.backup_path)}</p>
    </details>
  ` : "";
  return `
    <div class="settings-section">
      <h3>Application</h3>
      <p id="mode-status" class="muted">${modeStatus(view)}</p>
      <form id="application-preferences">
        <label>
          Connection mode
          <select id="backend-mode">
            <option value="local" ${next === "local" ? "selected" : ""}>Local - this laptop only</option>
            <option value="server" ${next === "server" ? "selected" : ""}>Server - sync across devices</option>
          </select>
        </label>
        <p class="hint">
          Local mode works without a server. Each mode keeps separate data.
          Quit and reopen the app to apply a mode change. Remote timers keep running.
        </p>
        <label>
          When clicking the window's close button
          <select id="close-behavior" aria-describedby="close-behavior-hint">
            <option value="tray" ${view.close_behavior !== "quit" ? "selected" : ""}>
              Minimize to tray - timer and alarm stay active
            </option>
            <option value="quit" ${view.close_behavior === "quit" ? "selected" : ""}>Exit instead of minimizing</option>
          </select>
        </label>
        <p id="close-behavior-hint" class="hint">Applies after saving, the next time you close the window.</p>
        <div class="dialog-actions">
          <button class="primary" type="submit">Save application settings</button>
        </div>
        <p id="application-saved" role="status" class="hint"></p>
        ${backup}
      </form>
      <div class="application-exit">
        <div>
          <h3>Exit now</h3>
          <p class="hint">Close this app immediately. Unsaved settings won't be applied.</p>
        </div>
        <button class="secondary" type="button" id="quit-application">Exit now</button>
      </div>
    </div>
  `;
}

function settingsMarkup(view: View, editable: boolean) {
  const settings = view.snapshot?.state.settings;
  const local = view.backend === "local";
  const disabled = editable ? "" : "disabled";
  const alarmDuration = settings?.alarm_sound_seconds ?? 30;
  const volume = settings?.tick_volume ?? 100;
  const description = local ? "Saved on this laptop." : "Shared with your other connected clients.";
  const tokenHint = view.has_token ? "Saved — leave blank to keep" : "Paste the token from your server";

  return `
    <div class="settings-tabs" role="tablist" aria-label="Settings categories">
      <button id="settings-timer-tab" role="tab" aria-controls="settings-timer" aria-selected="true">Timer</button>
      <button id="settings-application-tab" role="tab" aria-controls="settings-application" aria-selected="false" tabindex="-1">Application</button>
    </div>
    <div id="settings-timer" class="settings-panel" role="tabpanel" aria-labelledby="settings-timer-tab">
    <div class="settings-section">
      <h3>Timer settings</h3>
      <div class="preferences-status">
        <p id="preferences-description" class="muted">${description}</p>
        ${pendingFeedbackMarkup("retry-settings-pending")}
      </div>
      <p id="preferences-hint" class="hint" ${editable ? "hidden" : ""}>
        Connect, then finish or reset the timer to edit settings.
      </p>
      <form id="preferences">
        <fieldset ${disabled}>
          <label>
            Focus progress
            <select id="scope">
              <option value="shared" ${settings?.focus_scope !== "per_subject" ? "selected" : ""}>
                Shared across subjects
              </option>
              <option value="per_subject" ${settings?.focus_scope === "per_subject" ? "selected" : ""}>
                Per subject
              </option>
            </select>
          </label>
          <label>
            Alarm sound duration
            <select id="alarm-duration">
              <option value="30" ${alarmDuration === 30 ? "selected" : ""}>30 seconds</option>
              <option value="60" ${alarmDuration === 60 ? "selected" : ""}>1 minute</option>
              <option value="0" ${alarmDuration === 0 ? "selected" : ""}>Until stopped</option>
            </select>
          </label>
          <p class="hint">This limits the sound only. Select Stop Alarm to dismiss the session.</p>
          <label class="tick-sound-control">
            <span>Ticking sound</span>
            <span class="tick-switch">
              <span class="tick-switch-state" aria-hidden="true">
                <span class="tick-switch-on">On</span>
                <span class="tick-switch-off">Off</span>
              </span>
              <input id="tick-sound" type="checkbox" role="switch"
                     ${settings?.tick_sound ? "checked" : ""}>
            </span>
          </label>
          <div class="volume-control">
            <div class="volume-heading">
              <label for="tick-volume">Ticking volume</label>
              <output id="volume-output" for="tick-volume">${volume}%</output>
            </div>
            <input id="tick-volume" type="range" min="0" max="400" step="1"
                   value="${volume}" style="--volume-fill: ${volume / 4}%"
                   aria-describedby="volume-hint">
            <p id="volume-hint" class="hint">100% is the default volume. Alarm volume is unchanged.</p>
          </div>
        </fieldset>
        <div class="dialog-actions">
          <button type="button" id="cancel-preferences" class="secondary">Cancel</button>
          <button type="submit" class="primary" ${disabled}>Save timer settings</button>
        </div>
      </form>
    </div>
    </div>
    <div id="settings-application" class="settings-panel" role="tabpanel" aria-labelledby="settings-application-tab" hidden>
    ${applicationSettingsMarkup(view)}
    <div class="settings-section" ${local ? "hidden" : ""}>
      <h3>Server connection</h3>
      <p class="muted">One timer. Every connected window.</p>
      <form id="connection-form">
        <label>
          Server address
          <input id="endpoint" value="${escape(view.endpoint)}" spellcheck="false"
                 placeholder="ws://127.0.0.1:4317/v1/ws" required>
        </label>
        <label>
          Access token
          <input id="token" type="password" autocomplete="off" placeholder="${tokenHint}">
        </label>
        <p class="hint">Controls need a connection. Closing this window leaves the server timer running.</p>
        <button type="submit" class="secondary" ${view.pending ? "disabled" : ""}>Save and connect</button>
      </form>
    </div>
    <section class="settings-section" aria-label="About">
      <h3>About</h3>
      <p>Pomo Restbank</p>
      <p id="application-version" class="muted">Version: Loading...</p>
    </section>
    </div>
  `;
}
