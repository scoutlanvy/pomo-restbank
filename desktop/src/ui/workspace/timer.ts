import type { State, Status, View } from "../../ipc-types";
import type { Commands } from "../commands";
import { setText } from "../dom";
import { subjectLabel } from "../markup";

const finishTimeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const primaryAction: Record<Status, string> = {
  idle: "start",
  running: "pause",
  paused: "resume",
  choice: "continue_focus",
  alarm: "stop_alarm",
};

export const formatTime = (seconds: number, { compact = false } = {}) => {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutesAndSeconds = [Math.floor(total / 60) % 60, total % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");

  if (compact) return hours > 0 ? `${hours}:${minutesAndSeconds}` : minutesAndSeconds;
  return `${String(hours).padStart(2, "0")}:${minutesAndSeconds}`;
};

export function formatBank(seconds: number) {
  const n = Math.max(0, Math.floor(seconds));
  if (n % 60 === 0) return `${n / 60} menit`;
  if (n < 60) return `${n} detik`;
  return formatTime(n, { compact: true });
}

function focusProgress(state: State) {
  const timer = state.timer?.phase === "focus" ? state.timer : state.timer?.suspended_focus;
  if (timer && timer.remaining_seconds > 0) return state.focus_seconds - timer.remaining_seconds;
  return state.settings.focus_scope === "shared"
    ? state.shared_progress
    : (state.per_subject_progress[state.subject] ?? 0);
}

type TimerOptions = {
  workspace: HTMLElement;
  getView: () => View;
  commands: Commands;
  dialogOpen: () => boolean;
  showError: (error: string) => void;
};

export function createTimer({
  workspace, getView, commands, dialogOpen, showError,
}: TimerOptions) {
  const manual = [0, 0];
  let snapshotArrived = performance.now();
  let lastSnapshotKey = "";
  let spaceHeld = false;
  let saveToastTimer: number | undefined;

  function formatSavedDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return `${secs}s`;
    return secs === 0 ? `${mins}m` : `${mins}m ${String(secs).padStart(2, "0")}s`;
  }

  function showSaveToast(message: string) {
    const toast = workspace.querySelector<HTMLElement>("#save-toast");
    if (!toast) return;
    if (saveToastTimer !== undefined) window.clearTimeout(saveToastTimer);
    setText(toast, message);
    toast.hidden = false;
    saveToastTimer = window.setTimeout(() => {
      toast.hidden = true;
      saveToastTimer = undefined;
    }, 2600);
  }

  function acceptSnapshot(snapshot: View["snapshot"]) {
    const key = snapshot
      ? `${snapshot.state.revision}:${snapshot.state.tick_sequence}:${snapshot.server_time_ms}`
      : "";
    if (key !== lastSnapshotKey) {
      snapshotArrived = performance.now();
      lastSnapshotKey = key;
    }
  }

  function manualSeconds() {
    return manual[0] * 3600 + manual[1] * 60;
  }

  function updateCountdown() {
    const view = getView();
    const state = view.snapshot?.state;
    if (!state) return;

    const elapsed = state.status === "running"
      ? Math.floor((performance.now() - snapshotArrived) / 1000)
      : 0;
    const progress = focusProgress(state);
    const remaining = state.timer
      ? Math.max(0, state.timer.remaining_seconds - elapsed)
      : state.mode === "manual" ? manualSeconds() : state.focus_seconds - progress;

    setText(workspace.querySelector("#countdown"), formatTime(remaining, { compact: true }));
    const ring = workspace.querySelector<SVGCircleElement>(".ring-fill");
    if (ring) {
      const fraction = state.timer
        ? 1 - remaining / state.timer.total_seconds
        : state.mode === "pomodoro" ? progress / state.focus_seconds : 0;
      const offset = String(860.8 * (1 - Math.max(0, Math.min(1, fraction))));
      if (ring.style.strokeDashoffset !== offset) ring.style.strokeDashoffset = offset;
    }

    const estimate = workspace.querySelector("#estimate");
    const manualEstimate = workspace.querySelector("#manual-estimate");
    const waiting = view.backend === "local" ? "Waiting for timer" : "Waiting for server";
    if (state.status === "idle" && remaining > 0 && commands.connected()) {
      const finishTime = finishTimeFormat.format(Date.now() + remaining * 1000);
      setText(estimate, `Ends at ${finishTime}`);
      setText(manualEstimate, `Ends at ${finishTime}`);
    } else {
      if (estimate) {
        if (!commands.connected()) {
          estimate.textContent = remaining === 0 ? waiting : "Estimated · waiting for server";
        } else {
          estimate.textContent = state.status === "running" && (remaining === 0 || elapsed > 2)
            ? waiting
            : "\u00a0";
        }
      }
      setText(manualEstimate, remaining === 0 ? "Set a duration" : "\u00a0");
    }

    const totalManual = manualSeconds();
    workspace.querySelectorAll<HTMLButtonElement>(".preset-chip[data-preset]").forEach((chip) => {
      chip.classList.toggle("selected", Number(chip.dataset.preset) === totalManual);
    });
  }

  function readDuration(input: HTMLInputElement, index: number) {
    const value = Number(input.value);
    const max = index === 0 ? 99 : 59;
    if (!/^\d{1,2}$/.test(input.value) || value > max) return false;
    manual[index] = value;
    return true;
  }

  function commitDuration(index: number) {
    const input = workspace.querySelector<HTMLInputElement>(`#duration-${index}`);
    if (!input) return;
    readDuration(input, index);
    input.value = String(manual[index]).padStart(2, "0");
    updateCountdown();
  }

  function setManualSeconds(total: number) {
    const minutes = Math.max(0, Math.min(99 * 60 + 59, Math.floor(total / 60)));
    manual[0] = Math.floor(minutes / 60);
    manual[1] = minutes % 60;
    for (let index = 0; index < manual.length; index++) {
      const input = workspace.querySelector<HTMLInputElement>(`#duration-${index}`);
      if (input) input.value = String(manual[index]).padStart(2, "0");
    }
    updateCountdown();
  }

  function bindDuration() {
    workspace.querySelectorAll<HTMLButtonElement>(".manual-presets .preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (chip.disabled) return;
        if (chip.dataset.preset) {
          setManualSeconds(Number(chip.dataset.preset));
        } else if (chip.dataset.add) {
          setManualSeconds(manualSeconds() + Number(chip.dataset.add));
        }
      });
    });

    for (let index = 0; index < manual.length; index++) {
      const input = workspace.querySelector<HTMLInputElement>(`#duration-${index}`)!;
      input.addEventListener("input", () => {
        if (readDuration(input, index)) updateCountdown();
      });
      input.addEventListener("blur", () => commitDuration(index));
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          commitDuration(index);
          input.blur();
        }
      });

      function step(delta: number) {
        if (input.disabled) return;
        const max = index === 0 ? 100 : 60;
        manual[index] = (manual[index] + delta + max) % max;
        input.value = String(manual[index]).padStart(2, "0");
        updateCountdown();
      }

      input.addEventListener("wheel", (event) => {
        if (!input.disabled) {
          event.preventDefault();
          step(event.deltaY > 0 ? 1 : -1);
        }
      }, { passive: false });

      const drag = workspace.querySelector<HTMLElement>(`.drag-label[data-index="${index}"]`)!;
      let start: number | null = null;
      drag.addEventListener("pointerdown", (event) => {
        if (!input.disabled) {
          start = event.clientY;
          drag.setPointerCapture(event.pointerId);
        }
      });
      drag.addEventListener("pointermove", (event) => {
        if (start === null) return;
        const change = Math.trunc((start - event.clientY) / 12);
        if (change) {
          step(change);
          start = event.clientY;
        }
      });
      drag.addEventListener("pointerup", () => {
        start = null;
      });
      drag.addEventListener("pointercancel", () => {
        start = null;
      });
    }
  }

  function primary() {
    if (!commands.usable()) return;
    const state = getView().snapshot!.state;
    manual.forEach((_, index) => commitDuration(index));
    if (
      state.status === "idle" && state.mode === "manual" && manual.every((value) => value === 0)
    ) {
      showError("Enter a duration of at least 1 minute.");
      return;
    }
    void commands.send(state.status === "idle"
      ? { type: "start", seconds: manualSeconds() }
      : { type: primaryAction[state.status] });
  }

  function bind() {
    bindDuration();
    workspace.querySelector("#primary")!.addEventListener("click", primary);
    workspace.querySelector("#reset")!.addEventListener("click", () => {
      const state = getView().snapshot?.state;
      const timer = state?.timer;
      const focus = timer?.phase === "focus" ? timer : timer?.suspended_focus;
      const savedTimer = focus
        ?? (timer?.phase === "manual" && timer.counts_toward_pomodoro ? timer : null);
      let savedMessage: string | null = null;
      if (savedTimer && savedTimer.remaining_seconds > 0) {
        const elapsed = savedTimer.total_seconds - savedTimer.remaining_seconds;
        if (elapsed > 0) {
          savedMessage = `Saved ${formatSavedDuration(elapsed)} to ${subjectLabel(savedTimer.subject)}`;
        }
      }

      manual.fill(0);
      workspace.querySelectorAll<HTMLInputElement>(".duration-fields input").forEach((input) => {
        input.value = "00";
      });
      updateCountdown();
      void commands.send({ type: "reset" }).then((sent) => {
        if (sent && savedMessage) showSaveToast(savedMessage);
      });
    });
  }

  document.addEventListener("keydown", (event) => {
    const interactive = event.target instanceof Element
      ? event.target.closest("input,textarea,select,button,a,[contenteditable]")
      : null;
    if (
      event.code !== "Space" ||
      dialogOpen() ||
      (interactive &&
        (interactive.matches("input,textarea,select,[contenteditable]") ||
          interactive.matches(":focus-visible")))
    ) return;

    event.preventDefault();
    if (spaceHeld || event.repeat) return;
    spaceHeld = true;
    const state = getView().snapshot?.state;
    const canActivate = ["running", "paused", "alarm"].includes(state?.status ?? "") ||
      (state?.status === "idle" && state.mode === "pomodoro");
    if (commands.usable() && canActivate) primary();
  });
  document.addEventListener("keyup", (event) => {
    if (event.code === "Space") spaceHeld = false;
  });
  window.addEventListener("blur", () => {
    spaceHeld = false;
  });

  return { manual: manual as readonly number[], acceptSnapshot, updateCountdown, bind };
}
