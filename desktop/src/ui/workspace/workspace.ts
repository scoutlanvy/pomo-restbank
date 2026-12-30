import type { State, Status, View } from "../../ipc-types";
import { pendingFeedbackMarkup, type Commands } from "../commands";
import type { CompactLayout } from "../compact-layout";
import type { Dialog } from "../dialog";
import { setMarkup, setText } from "../dom";
import { icon, subjectLabel } from "../markup";
import { createSubjects } from "./subjects";
import { createTimer, formatBank, formatDuration, formatTime } from "./timer";
import { workspaceMarkup } from "./workspace-markup";

const primaryLabel: Record<Status, string> = {
  idle: "Start focus",
  running: "Pause",
  paused: "Resume",
  choice: "Continue Focus",
  alarm: "Stop Alarm",
};

type WorkspaceOptions = {
  workspace: HTMLElement;
  getView: () => View;
  commands: Commands;
  dialog: Dialog;
  layout: CompactLayout;
  openSetup: () => void;
  openConnectionSettings: () => void;
  toggleHistory: () => void;
  openFullHistory: () => void;
  showError: (error: string) => void;
};

export function createWorkspace({
  workspace,
  getView,
  commands,
  dialog,
  layout,
  openSetup,
  openConnectionSettings,
  toggleHistory,
  openFullHistory,
  showError,
}: WorkspaceOptions) {
  const getState = () => getView().snapshot!.state;
  const subjects = createSubjects(workspace, getState, commands, dialog);
  const timer = createTimer({
    workspace,
    getView,
    commands,
    dialogOpen: () => dialog.element.open,
    showError,
  });

  function build() {
    workspace.innerHTML = workspaceMarkup(timer.manual, pendingFeedbackMarkup("retry-pending"));
    workspace.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        void commands.send({
          type: "select",
          mode: button.dataset.mode!,
          subject: getState().subject,
        });
      });
    });
    workspace.querySelector("#retry-pending")!.addEventListener("click", commands.retry);
    workspace.querySelector("#compact-detail-toggle")!.addEventListener("click", () => {
      void layout.change(true, !layout.details);
    });
    workspace.querySelector("#compact-history")!.addEventListener("click", openFullHistory);
    workspace.querySelector("#skip")!.addEventListener("click", () => {
      void commands.send({ type: "skip_break" });
    });
    workspace.querySelector("#skip-bank")!.addEventListener("click", () => {
      void commands.send({ type: "skip_break" });
    });

    const contribution = workspace.querySelector<HTMLInputElement>("#manual-counts")!;
    contribution.addEventListener("change", () => {
      const state = getState();
      const selected = contribution.checked;
      contribution.checked = !!state.settings.manual_counts_toward_pomodoro;
      if (!commands.usable() || state.status !== "idle" || state.mode !== "manual") return;
      void commands.send({
        type: "save_settings",
        ...state.settings,
        manual_counts_toward_pomodoro: selected,
      });
    });

    bindBreakControls();
    subjects.bind();
    timer.bind();
  }

  function bindBreakControls() {
    if (import.meta.env.DEV) {
      const trigger = workspace.querySelector<HTMLButtonElement>("#dev-tools-trigger")!;
      const popup = workspace.querySelector<HTMLElement>("#dev-tools-popup")!;
      trigger.popoverTargetElement = popup;
      trigger.popoverTargetAction = "toggle";
      popup.addEventListener("toggle", () => {
        const open = popup.matches(":popover-open");
        trigger.setAttribute("aria-expanded", String(open));
        if (!open) return;
        const rect = trigger.getBoundingClientRect();
        popup.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - popup.offsetWidth - 8))}px`;
        popup.style.top = `${Math.max(8, rect.top - popup.offsetHeight - 8)}px`;
        if (trigger.matches(":focus-visible")) {
          popup.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
        }
      });
      popup.addEventListener("keydown", (event) => {
        if (event.key === "Escape") trigger.focus();
      });
      for (const [id, type] of [
        ["dev-add-five-minutes", "dev_add_five_minutes"],
        ["dev-add-balance", "dev_add_break_balance"],
        ["dev-reset-balance", "dev_reset_break_balance"],
      ]) {
        popup.querySelector(`#${id}`)!.addEventListener("click", () => {
          void commands.send({ type });
        });
      }
    }
    workspace.querySelector("#break-all")!.addEventListener("click", () => {
      void commands.send({
        type: "start_break",
        seconds: Math.min(getState().balance_seconds, 4294967295),
      });
    });
    setupCustomBreakPopover();
  }

  function setupCustomBreakPopover() {
    const trigger = workspace.querySelector<HTMLButtonElement>("#break-choose")!;
    const popup = workspace.querySelector<HTMLElement>("#break-custom-popup")!;
    const form = popup.querySelector<HTMLFormElement>("#break-form")!;
    const stepper = popup.querySelector<HTMLElement>(".break-stepper")!;
    const display = popup.querySelector<HTMLButtonElement>("#break-duration-display")!;
    const editWrap = popup.querySelector<HTMLElement>("#break-edit-wrap")!;
    const input = popup.querySelector<HTMLInputElement>("#break-minutes")!;
    const stepDown = popup.querySelector<HTMLButtonElement>("#break-step-down")!;
    const stepUp = popup.querySelector<HTMLButtonElement>("#break-step-up")!;
    const chips = popup.querySelector<HTMLElement>("#break-preset-chips")!;
    const submit = popup.querySelector<HTMLButtonElement>(".break-custom-submit")!;
    const maxLabel = popup.querySelector<HTMLElement>("#break-custom-max")!;
    const errorEl = popup.querySelector<HTMLElement>("#break-duration-error")!;

    trigger.popoverTargetElement = popup;
    trigger.popoverTargetAction = "toggle";

    let currentMinutes = 5;
    let editing = false;

    const getMaxMinutes = () => Math.floor(getState().balance_seconds / 60);

    function formatDisplay(totalMinutes: number) {
      const h = Math.floor(totalMinutes / 60);
      const m = totalMinutes % 60;
      if (h > 0 && m > 0) return `${h}h ${m}m`;
      if (h > 0) return `${h}h`;
      return `${m} min`;
    }

    function formatBreakLabel(totalMinutes: number) {
      const h = Math.floor(totalMinutes / 60);
      const m = totalMinutes % 60;
      if (h > 0 && m > 0) return `Start ${h}h ${m}m break`;
      if (h > 0) return `Start ${h}h break`;
      return `Start ${m}m break`;
    }

    function parseDuration(raw: string): number {
      const text = raw.trim().toLowerCase();
      if (!text) return NaN;
      if (/^\d+$/.test(text)) return Number(text);
      const hm = text.match(/^(\d+)\s*:\s*(\d{1,2})$/);
      if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
      const hOnly = text.match(/^(\d+)\s*h$/);
      if (hOnly) return Number(hOnly[1]) * 60;
      const mOnly = text.match(/^(\d+)\s*m(?:in)?$/);
      if (mOnly) return Number(mOnly[1]);
      const hAndM = text.match(/^(\d+)\s*h\s*(\d{1,2})\s*m(?:in)?$/);
      if (hAndM) return Number(hAndM[1]) * 60 + Number(hAndM[2]);
      return NaN;
    }

    function setTotalMinutes(totalMinutes: number) {
      const maxMin = getMaxMinutes();
      currentMinutes = Math.max(1, Math.min(totalMinutes, maxMin));
      input.value = String(currentMinutes);
      syncPopover();
    }

    function setEditing(active: boolean) {
      editing = active;
      display.hidden = active;
      editWrap.hidden = !active;
      if (active) {
        input.value = String(currentMinutes);
        input.focus();
        input.select();
      }
      syncPopover();
    }

    function renderChips(maxMin: number, activeMin: number) {
      const presets = maxMin <= 5 ? [1, 2, 3, 5] : [5, 10, 15, 30];
      chips.innerHTML = presets.map((m) => {
        const disabled = m > maxMin ? "disabled" : "";
        const selected = m === activeMin && m <= maxMin ? " selected" : "";
        return `<button type="button" class="break-chip${selected}" data-minutes="${m}" ${disabled}>${m}m</button>`;
      }).join("");
    }

    function syncPopover() {
      const balance = getState().balance_seconds;
      const maxMin = getMaxMinutes();
      setText(maxLabel, `max ${formatDisplay(maxMin)}`);

      const parsed = editing ? parseDuration(input.value) : currentMinutes;
      const valid = Number.isInteger(parsed) && parsed >= 1 && parsed * 60 <= balance;

      setText(display, formatDisplay(currentMinutes));
      setText(errorEl, valid ? "" : "Choose a positive duration within your balance.");
      input.setAttribute("aria-invalid", String(!valid));
      submit.disabled = !valid;
      setText(submit, valid ? formatBreakLabel(parsed) : "Start break");
      stepDown.disabled = !Number.isFinite(parsed) || parsed <= 1;
      stepUp.disabled = !Number.isFinite(parsed) || parsed >= maxMin;
      renderChips(maxMin, valid ? parsed : -1);
    }

    function positionPopover() {
      const rect = trigger.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.right - popup.offsetWidth, innerWidth - popup.offsetWidth - 8));
      const top = Math.max(8, rect.top - popup.offsetHeight - 10);
      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
    }

    popup.addEventListener("toggle", () => {
      const open = popup.matches(":popover-open");
      trigger.setAttribute("aria-expanded", String(open));
      if (!open) {
        editing = false;
        display.hidden = false;
        editWrap.hidden = true;
        return;
      }
      editing = false;
      display.hidden = false;
      editWrap.hidden = true;
      setTotalMinutes(Math.min(5, Math.max(1, getMaxMinutes())));
      positionPopover();
    });

    popup.addEventListener("keydown", (event) => {
      if (event.key === "Escape") trigger.focus();
    });

    display.addEventListener("click", () => setEditing(true));
    input.addEventListener("input", syncPopover);
    // Keep focus stable when clicking popover buttons so blur doesn't shift the submit button.
    form.addEventListener("mousedown", (event) => {
      if (editing && (event.target as Element).closest("button")) {
        event.preventDefault();
      }
    });
    input.addEventListener("blur", () => {
      const parsed = parseDuration(input.value);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed * 60 <= getState().balance_seconds) {
        currentMinutes = parsed;
      }
      setEditing(false);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && editing) {
        event.stopPropagation();
        setEditing(false);
        display.focus();
      }
    });

    stepDown.addEventListener("click", () => {
      if (editing) setEditing(false);
      setTotalMinutes(currentMinutes - 1);
    });
    stepUp.addEventListener("click", () => {
      if (editing) setEditing(false);
      setTotalMinutes(currentMinutes + 1);
    });
    stepper.addEventListener("wheel", (event) => {
      if (event.deltaY === 0) return;
      event.preventDefault();
      const base = editing ? parseDuration(input.value) : currentMinutes;
      const start = Number.isInteger(base) && base >= 1 ? base : currentMinutes;
      const step = event.shiftKey ? 5 : 1;
      setTotalMinutes(start + (event.deltaY < 0 ? step : -step));
    }, { passive: false });
    chips.addEventListener("click", (event) => {
      const chip = (event.target as Element).closest<HTMLButtonElement>(".break-chip");
      if (!chip || chip.disabled) return;
      if (editing) setEditing(false);
      setTotalMinutes(Number(chip.dataset.minutes));
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      syncPopover();
      if (submit.disabled) return;
      const mins = editing ? parseDuration(input.value) : currentMinutes;
      popup.hidePopover();
      void commands.send({ type: "start_break", seconds: mins * 60 });
    });
  }

  function renderWelcome(view: View) {
    if (!workspace.querySelector("#setup")) {
      const local = view.backend === "local";
      const copy = local
        ? "Choose how to start your Local timer. Your server data stays separate."
        : "Connect to your Restbank server to start a shared timer and keep your progress together.";
      workspace.innerHTML = `
        <section class="welcome panel">
          <span class="eyebrow">YOUR SPACE TO FOCUS</span>
          <div class="welcome-icon">${icon("cup")}</div>
          <h1>A little focus.<br>A well-earned break.</h1>
          <p>${copy}</p>
          <button id="setup" class="primary">
            ${icon("link")}${local ? "Set up Local mode" : "Connect your timer"}
          </button>
          <span class="connection"></span>
        </section>
      `;
      workspace.querySelector("#setup")!.addEventListener("click", openSetup);
    }
    const connection = workspace.querySelector(".connection")!;
    connection.className = `connection ${view.connection}`;
    setMarkup(connection, `<i></i>${connectionName(view)}`);
  }

  function renderBreakControls(state: State) {
    const canBreak = state.mode === "pomodoro" && state.balance_seconds > 0 &&
      (state.status === "idle" || state.status === "choice" ||
        (state.status === "paused" && state.timer?.phase === "focus"));
    const unavailable = !commands.available() || !canBreak;
    const balance = formatBank(state.balance_seconds);
    setText(workspace.querySelector("#balance-value"), balance);
    setText(workspace.querySelector("#compact-balance"), balance);
    if (import.meta.env.DEV) {
      const unavailable = !commands.available() || getView().backend !== "local" ||
        state.status !== "idle";
      setText(workspace.querySelector("#dev-balance-value"), balance);
      for (const id of ["dev-add-five-minutes", "dev-add-balance", "dev-reset-balance"]) {
        commands.lockControl(
          workspace.querySelector<HTMLButtonElement>(`#${id}`)!,
          unavailable || (id === "dev-reset-balance" && state.balance_seconds === 0),
        );
      }
    }

    const useAll = workspace.querySelector<HTMLButtonElement>("#break-all")!;
    setText(useAll, "Use all");
    commands.lockControl(useAll, unavailable);

    const choose = workspace.querySelector<HTMLButtonElement>("#break-choose")!;
    setText(choose, "Custom");
    commands.lockControl(choose, unavailable || state.balance_seconds < 60);
    const customPopup = workspace.querySelector<HTMLElement>("#break-custom-popup");
    if (customPopup && customPopup.matches(":popover-open") && (unavailable || state.balance_seconds < 60)) {
      customPopup.hidePopover();
    }
  }

  function render(historyVisible: boolean) {
    const view = getView();
    const state = view.snapshot?.state;
    if (!state) {
      renderWelcome(view);
      return;
    }
    if (!workspace.querySelector("#primary")) build();

    const { mode, status } = state;
    const idle = status === "idle";
    const manual = mode === "manual";
    const onBreak = state.timer?.phase === "break";
    const unavailable = !commands.available();
    const editingUnavailable = unavailable || !idle;
    const counts = state.timer?.counts_toward_pomodoro ?? state.settings.manual_counts_toward_pomodoro;

    const panel = workspace.querySelector<HTMLElement>(".timer-panel")!;
    const phaseKey = status === "alarm" ? "alarm"
      : status === "choice" ? "choice"
        : onBreak ? "break"
          : status === "paused" ? "paused"
            : status === "running" ? "focus"
              : "idle";
    panel.dataset.phase = phaseKey;
    panel.dataset.hasBalance = String(state.balance_seconds > 0 && !manual);
    panel.dataset.manualIdle = String(manual && idle);

    const phasePillLabel = status === "alarm" ? "COMPLETE"
      : status === "choice" ? "NEXT STEP"
        : onBreak ? (status === "paused" ? "BREAK PAUSED" : "ON BREAK")
          : status === "paused" ? "PAUSED"
            : status === "running" ? (manual ? "MANUAL" : "FOCUSING")
              : "READY";
    setText(workspace.querySelector("#phase-pill span"), phasePillLabel);

    const cycleStrip = workspace.querySelector<HTMLElement>("#cycle-strip")!;
    const cycleIndex = state.cycle_position;
    const longBreak = formatDuration(state.long_break);
    cycleStrip.hidden = manual;
    if (!manual) {
      setText(cycleStrip.querySelector(".cycle-label"), `Cycle ${cycleIndex + 1} of 4`);
      setText(
        cycleStrip.querySelector(".cycle-bonus"),
        cycleIndex === 3 ? `+${longBreak} long break` : `+${longBreak} break at 4`,
      );
      cycleStrip.querySelectorAll<HTMLElement>(".cycle-segments i").forEach((seg, index) => {
        seg.className = index < cycleIndex ? "done"
          : index === cycleIndex ? (status === "running" && !onBreak ? "active" : "current")
            : "";
      });
    }

    const title = status === "alarm" ? "Time to take a breath"
      : status === "choice" ? "A focus session, well spent"
        : onBreak ? "Make room to recharge"
          : status === "paused" ? "Ready when you are"
            : "One thing at a time";
    const reward = cycleIndex === 3 ? longBreak : formatDuration(state.short_break);
    const target = formatTime(state.focus_seconds, { compact: true });
    const caption = status === "alarm" ? "Session complete"
      : status === "choice" ? "Choose your next step"
        : status === "paused" ? "Paused"
          : onBreak ? "Resting"
            : manual ? "Manual session"
              : `${target} target · +${reward} reward`;
    setText(workspace.querySelector(".section-top .eyebrow"), title);
    setText(workspace.querySelector(".timer-caption"), caption);
    setMarkup(workspace.querySelector(".phase-icon")!, icon(onBreak ? "cup" : "clock"));
    renderCompactSummary(state, Boolean(counts));
    layout.renderDetails();

    const connection = document.querySelector<HTMLButtonElement>("#connection-status");
    if (connection) {
      connection.className = `connection ${view.connection}`;
      setText(connection.querySelector("span"), connectionName(view));
    }
    workspace.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((button) => {
      const selected = button.dataset.mode === mode;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
      button.title = idle ? "" : "Stop the timer to switch mode";
      commands.lockControl(button, editingUnavailable);
    });
    subjects.render(state);

    workspace.querySelector<HTMLElement>("#manual-console")!.hidden = !manual || !idle;
    workspace.querySelectorAll<HTMLInputElement>(".duration-fields input").forEach((input) => {
      commands.lockControl(input, editingUnavailable);
    });
    workspace.querySelectorAll<HTMLButtonElement>(".manual-presets .preset-chip").forEach((chip) => {
      commands.lockControl(chip, editingUnavailable);
    });
    workspace.querySelector<HTMLElement>("#manual-contribution")!.hidden = !manual;
    const contribution = workspace.querySelector<HTMLInputElement>("#manual-counts")!;
    contribution.checked = !!counts;
    commands.lockControl(contribution, editingUnavailable);

    const bankSlot = workspace.querySelector<HTMLElement>("#bank-actions-slot")!;
    const bankManualNote = workspace.querySelector<HTMLElement>("#bank-manual-note")!;
    const skipBank = workspace.querySelector<HTMLButtonElement>("#skip-bank")!;
    bankSlot.hidden = manual || onBreak;
    bankManualNote.hidden = !manual;
    skipBank.hidden = !onBreak;
    commands.lockControl(skipBank, unavailable || status !== "running");

    const primary = workspace.querySelector<HTMLButtonElement>("#primary")!;
    const actionIcon = status === "running" ? "pause" : status === "alarm" ? "clock" : "play";
    const label = manual && idle ? "Start timer" : primaryLabel[status];
    setMarkup(primary, `${icon(actionIcon)}${label}`);
    commands.lockControl(primary, unavailable);
    commands.lockControl(
      workspace.querySelector<HTMLButtonElement>("#reset")!,
      unavailable || idle,
    );
    const skip = workspace.querySelector<HTMLButtonElement>("#skip")!;
    skip.hidden = !onBreak;
    commands.lockControl(skip, unavailable || status !== "running");
    renderBreakControls(state);

    const historyToggle = document.querySelector<HTMLButtonElement>("#history-toggle");
    if (historyToggle) {
      historyToggle.classList.toggle("active", historyVisible && !layout.compact);
      historyToggle.setAttribute("aria-pressed", String(historyVisible && !layout.compact));
      historyToggle.setAttribute("aria-label", historyVisible ? "Hide History" : "Show History");
      historyToggle.title = historyVisible ? "Hide history (H)" : "Show history (H)";
    }
    const historyPanel = workspace.querySelector<HTMLElement>("#history-panel")!;
    historyPanel.hidden = layout.compact || !historyVisible;
    workspace.classList.toggle("cockpit-split", !layout.compact && historyVisible);
  }

  function renderCompactSummary(state: State, counts: boolean) {
    const manual = state.mode === "manual";
    const phase = state.timer?.phase === "break" ? "Break" : manual ? "Manual" : "Focus";
    const suffix = state.status === "paused" ? " paused" : state.status === "idle" ? " ready" : "";
    const phaseLabel = state.status === "alarm" ? "Complete"
      : state.status === "choice" ? "Choose next"
        : `${phase}${suffix}`;
    setText(workspace.querySelector(".compact-phase"), phaseLabel);
    const subject = workspace.querySelector<HTMLElement>(".compact-subject strong")!;
    setText(subject, subjectLabel(state.subject));
    subject.title = subjectLabel(state.subject);
    const mode = manual ? "Manual" : `Pomodoro · session ${state.cycle_position + 1}/4`;
    const hint = manual && state.status === "idle" ? " · Edit duration in full view" : "";
    setText(workspace.querySelector(".compact-subject > span"), `${mode}${hint}`);
    const contribution = workspace.querySelector<HTMLElement>("#manual-contribution-status")!;
    contribution.hidden = !manual;
    setText(contribution, `Count toward Pomodoro: ${counts ? "On" : "Off"}`);
  }

  return {
    render,
    acceptSnapshot: timer.acceptSnapshot,
    updateCountdown: timer.updateCountdown,
    reset: timer.reset,
    confirmReset: timer.confirmReset,
  };
}

function connectionName(view: View) {
  if (view.backend === "local") return view.initializing ? "Local setup" : "Local · Ready";
  return view.connection === "connected" ? "Connected"
    : view.connection === "connecting" ? "Connecting"
      : "Disconnected";
}
