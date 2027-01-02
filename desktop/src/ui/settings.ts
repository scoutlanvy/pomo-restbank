import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import type { View } from "../ipc-types";
import { pendingFeedbackMarkup, type Commands } from "./commands";
import type { Dialog } from "./dialog";
import type { Theme } from "./shell";

type SettingsOptions = {
  dialog: Dialog;
  commands: Commands;
  getView: () => View;
  showError: (error: string) => void;
  theme: { current: Theme; select: (selected: Theme) => void };
};

export function createSettings({ dialog, commands, getView, showError, theme }: SettingsOptions) {
  const { content, element } = dialog;
  let pendingSave: { form: HTMLFormElement; revision: number } | null = null;
  const applicationVersion = getVersion().catch((error) => {
    console.error("Unable to read application version", error);
    return null;
  });

  function quit() {
    void invoke("quit_application").catch((error) => showError(String(error)));
  }

  function canEdit() {
    return commands.usable() && getView().snapshot?.state.status === "idle";
  }

  function render() {
    const preferences = content.querySelector<HTMLFormElement>("#preferences");
    if (!preferences) return;

    const view = getView();
    const idle = view.snapshot?.state.status === "idle";
    const unavailable = !commands.available() || !idle;
    commands.lockControl(preferences.querySelector("fieldset")!, unavailable);
    commands.lockControl(
      preferences.querySelector<HTMLButtonElement>('[type="submit"]')!,
      unavailable,
    );
    content.querySelector<HTMLElement>("#preferences-hint")!.hidden = !unavailable;

  }

  function syncView() {
    const view = getView();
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

  function open() {
    pendingSave = null;
    const view = getView();
    dialog.open("Settings", settingsMarkup(view, canEdit(), theme.current));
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
    selectTab("settings-timer");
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

    content.querySelector("#retry-settings-pending")!.addEventListener("click", commands.retry);
    render();
    commands.renderFeedback();
    bindApplicationPreferences();
  }

  function bindApplicationPreferences() {
    const themeSelect = content.querySelector<HTMLSelectElement>("#theme")!;
    themeSelect.addEventListener("change", () => {
      theme.select(themeSelect.value === "dark" ? "dark" : "light");
    });
    content.querySelector("#quit-application")!.addEventListener("click", quit);
    const form = content.querySelector<HTMLFormElement>("#application-preferences")!;
    const closeBehavior = form.querySelector<HTMLSelectElement>("#close-behavior")!;
    const savedNotice = form.querySelector("#application-saved")!;
    closeBehavior.addEventListener("change", () => {
      savedNotice.textContent = "";
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      dialog.setError("");
      try {
        await invoke("save_application_preferences", {
          closeBehavior: closeBehavior.value,
        });
        savedNotice.textContent = "Settings saved.";
      } catch (error) {
        showError(String(error));
      }
    });
  }

  return { open, render, syncView };
}

function applicationSettingsMarkup(view: View, theme: Theme) {
  return `
    <div class="settings-section">
      <h3>Application</h3>
      <label class="application-theme">
        Color theme
        <select id="theme">
          <option value="light" ${theme === "light" ? "selected" : ""}>Light</option>
          <option value="dark" ${theme === "dark" ? "selected" : ""}>Dark</option>
        </select>
      </label>
      <form id="application-preferences">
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

function settingsMarkup(view: View, editable: boolean, theme: Theme) {
  const settings = view.snapshot?.state.settings;
  const disabled = editable ? "" : "disabled";
  const alarmDuration = settings?.alarm_sound_seconds ?? 30;
  const volume = settings?.tick_volume ?? 100;
  const description = "Saved on this laptop.";

  return `
    <div class="settings-tabs" role="tablist" aria-label="Settings categories">
      <button id="settings-timer-tab" role="tab" aria-controls="settings-timer" aria-selected="true">Timer</button>
      <button id="settings-application-tab" role="tab" aria-controls="settings-application" aria-selected="false" tabindex="-1">Application</button>
      <button id="settings-shortcuts-tab" role="tab" aria-controls="settings-shortcuts" aria-selected="false" tabindex="-1">Shortcuts</button>
    </div>
    <div id="settings-timer" class="settings-panel" role="tabpanel" aria-labelledby="settings-timer-tab">
    <div class="settings-section">
      <h3>Timer settings</h3>
      <div class="preferences-status">
        <p id="preferences-description" class="muted">${description}</p>
        ${pendingFeedbackMarkup("retry-settings-pending")}
      </div>
      <p id="preferences-hint" class="hint" ${editable ? "hidden" : ""}>
        Finish or stop the timer to edit settings.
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
    ${applicationSettingsMarkup(view, theme)}
    <section class="settings-section" aria-label="About">
      <h3>About</h3>
      <p>Pomo Restbank</p>
      <p id="application-version" class="muted">Version: Loading...</p>
    </section>
    </div>
    <div id="settings-shortcuts" class="settings-panel" role="tabpanel" aria-labelledby="settings-shortcuts-tab" tabindex="0" hidden>
      <section class="settings-section" aria-labelledby="keyboard-shortcuts-heading">
        <h3 id="keyboard-shortcuts-heading">Keyboard shortcuts</h3>
        <dl class="settings-shortcuts">
          <div><dt>Pause / Resume</dt><dd><kbd>Space</kbd></dd></div>
          <div><dt>Stop</dt><dd><kbd>S</kbd></dd></div>
          <div><dt>History</dt><dd><kbd>H</kbd></dd></div>
        </dl>
      </section>
    </div>
  `;
}
