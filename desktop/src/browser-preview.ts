import { emit } from "@tauri-apps/api/event";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type { Command, View } from "./ipc-types";

// Development-only, in-memory data. Native builds keep their real IPC backend.
export function installBrowserPreview() {
  const view: View = {
    snapshot: {
      state: {
        revision: 1, tick_sequence: 0, mode: "pomodoro", subject: "Umum",
        status: "idle", timer: null, balance_seconds: 300, cycle_position: 0,
        shared_progress: 0, per_subject_progress: {},
        settings: { focus_scope: "shared", tick_sound: false, tick_volume: 100 },
        subjects: ["Umum", "English", "Programming"], focus_seconds: 1500,
        short_break: 300, long_break: 900, alarm_id: null,
      },
      server_time_ms: Date.now(), storage_error: null, preview: false,
    },
    connection: "connected", endpoint: "", has_token: false, pending: null,
    error: null, profile: "Browser preview", preview: false, backend: "local",
    next_backend: "local", close_behavior: "quit", tray_available: false,
  };
  const state = view.snapshot!.state;
  const monitor = {
    name: "Browser", scaleFactor: 1, position: { x: 0, y: 0 },
    size: { width: innerWidth, height: innerHeight },
    workArea: { position: { x: 0, y: 0 }, size: { width: innerWidth, height: innerHeight } },
  };
  let size = { width: innerWidth, height: innerHeight };
  const publish = () => {
    state.revision++;
    view.snapshot!.server_time_ms = Date.now();
    return emit("restbank:view", structuredClone(view));
  };

  function command(command: Command) {
    switch (command.type) {
      case "dev_add_break_balance":
      case "dev_add_five_minutes":
        if (state.status !== "idle") throw new Error("Stop the timer before adding test balance.");
        state.balance_seconds += command.type === "dev_add_five_minutes" ? 300 : 3600;
        break;
      case "dev_reset_break_balance":
        if (state.status !== "idle") throw new Error("Stop the timer before resetting test balance.");
        state.balance_seconds = 0;
        break;
      case "select":
        if (command.mode === "manual" || command.mode === "pomodoro") state.mode = command.mode;
        if (typeof command.subject === "string") state.subject = command.subject;
        break;
      case "start":
      case "continue_focus":
      case "start_break": {
        const seconds = command.type === "start_break" || state.mode === "manual"
          ? Number(command.seconds) : state.focus_seconds;
        if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("Enter a duration.");
        state.timer = {
          phase: command.type === "start_break" ? "break" : state.mode === "manual" ? "manual" : "focus",
          total_seconds: seconds, remaining_seconds: seconds, subject: state.subject,
          suspended_focus: null, return_to_choice: false,
        };
        state.status = "running";
        break;
      }
      case "pause": state.status = "paused"; break;
      case "resume": state.status = "running"; break;
      case "reset": state.status = "idle"; state.timer = null; break;
      case "skip_break":
        if (state.status === "running" && state.timer?.phase === "break") {
          state.timer = null;
          state.status = "choice";
        }
        break;
      case "stop_alarm":
        state.status = state.timer?.phase === "focus" ? "choice" : "idle";
        state.timer = null;
        state.alarm_id = null;
        break;
      case "save_settings": {
        const { type, ...settings } = command;
        Object.assign(state.settings, settings);
        break;
      }
      case "add_subject":
        if (!state.subjects.includes(String(command.name))) state.subjects.push(String(command.name));
        state.subject = String(command.name);
        break;
      case "rename_subject": {
        const oldName = String(command.old_name);
        const newName = String(command.new_name);
        const index = state.subjects.indexOf(oldName);
        if (index >= 0) {
          state.subjects[index] = newName;
          if (state.subject === oldName) state.subject = newName;
        }
        break;
      }
      case "delete_subject":
        state.subjects = state.subjects.filter((subject) => subject !== command.name);
        if (state.subject === command.name) state.subject = "Umum";
        break;
      default: throw new Error("This action requires the desktop app.");
    }
  }

  mockWindows("main");
  mockIPC(async (name, args) => {
    const payload = args as Record<string, unknown> | undefined;
    if (name === "get_view") return structuredClone(view);
    if (name === "plugin:app|version") return "0.1.0-browser-preview";
    if (name.startsWith("plugin:window|")) {
      switch (name.split("|")[1]) {
        case "current_monitor": return monitor;
        case "available_monitors": return [monitor];
        case "scale_factor": return 1;
        case "inner_size":
        case "outer_size": return size;
        case "outer_position": return { x: 0, y: 0 };
        case "is_resizable":
        case "is_maximizable": return true;
        case "is_maximized": return false;
        case "set_size": {
          const value = payload?.value as { toJSON(): { Physical?: typeof size; Logical?: typeof size } };
          const dimensions = value.toJSON();
          size = dimensions.Physical ?? dimensions.Logical ?? size;
        }
      }
      return null;
    }
    if (name === "send_command") {
      const request = payload?.command as Command;
      command(request);
      await publish();
      if (request.type === "reset") await emit("restbank:reset", null);
      return null;
    }
    if (name === "request_history") {
      await emit("restbank:history", { type: "history", sessions: [], summary: [] });
      return null;
    }
    if (name === "save_application_preferences") {
      Object.assign(view, args);
      await publish();
      return null;
    }
    if (name === "plugin:webview|set_webview_background_color") return null;
    throw new Error("This action requires the desktop app.");
  }, { shouldMockEvents: true });

  setInterval(() => {
    if (state.status !== "running" || !state.timer) return;
    state.timer.remaining_seconds = Math.max(0, state.timer.remaining_seconds - 1);
    state.tick_sequence++;
    if (state.timer.remaining_seconds === 0) {
      if (state.timer.phase === "focus") {
        state.balance_seconds += state.cycle_position === 3 ? state.long_break : state.short_break;
        state.cycle_position = (state.cycle_position + 1) % 4;
      }
      state.status = "alarm";
      state.alarm_id = crypto.randomUUID();
    }
    void publish();
  }, 1000);
}
