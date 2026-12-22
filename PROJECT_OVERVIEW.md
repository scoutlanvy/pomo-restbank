# Pomo Restbank — technical overview

## Components and boundaries

Cargo workspace: `crates/domain` owns deterministic state transitions; `crates/protocol` owns versioned JSON messages and snapshots; `crates/engine` (`restbank-engine`) owns the local timer clock, SQLite transactions, history, preferences, and recovery; `desktop/src-tauri` embeds `restbank-engine` directly in the desktop process and owns native audio, tray/lifecycle, instance locking, and Tauri IPC. `desktop/src` renders the minimal English UI with TypeScript and CSS. No frontend framework, separate server process, network port, or Node runtime is shipped with the application.

Source is independent of the legacy Python repository. Its MIT license, `alarm.wav`, `tick.wav`, and multi-size icon are retained. Rust data starts fresh; there is no automatic migration from legacy Python data.

## Domain rules

State has `Idle`, `Running`, `Paused`, `Choice`, and `Alarm` statuses, with `Manual`, `Focus`, or `Break` timer phases. Each segment has a UUID, original and remaining seconds, subject, return-to-choice flag, and optional suspended Focus timer. The domain returns history records; it performs no I/O and receives time strings from its caller.

Focus target: 1500 seconds (preview 10). Rewards: 300/300/300/900 (preview 5/5/5/15), cyclic. Reset credits only new elapsed focus, including a focus suspended during a break. Prior partial segments stay counted exactly once. Completion clears the selected scope's progress and awards once. Pause, offline time, and break time do not add focus progress. Break debits occur only on committed running seconds. Scope changes preserve independent shared/per-subject accumulations.

History accumulates segments of at least 15 seconds per subject across Pomodoro and Manual modes. Manual completion uses the full duration, and Reset uses the elapsed running time. Once a subject reaches five minutes, History records the accumulated time in a single entry marked with the mode of the segment that reached the threshold.

Stop Alarm moves completed focus to `Choice`, completed Manual to `Idle`, and completed breaks to their proper destination. A suspended focus always returns `Paused`. Skip Break returns a non-suspended break to `Choice`, even if the break started idle. Settings and subject changes require `Idle`. Deleting a subject preserves stored history and per-subject progress; `Umum` cannot be deleted.

## Manual contribution to Pomodoro

Manual has a **Count toward Pomodoro** switch below the duration inputs. It starts OFF and remembers the last saved choice in the local database. Change it while Manual is `Idle`; the choice is captured when starting the timer. Compact Details shows the current choice.

When ON, completion credits the full Manual duration toward the Pomodoro target, and Reset credits elapsed running time. Every completed focus target earns the normal cyclic reward; excess time carries to the next target, including multiple targets in a long session. Contributions follow Shared / Per subject scope. For example, 23 minutes of progress plus a completed 5-minute Manual session earns one reward and leaves 3 minutes toward the next target. When OFF, Manual adds no Pomodoro progress or break rewards. The same History rules apply at either switch setting.

Credits and rewards are committed atomically on completion or Reset, never during the countdown. Pause/offline time does not count. Existing history is not recalculated; old saved timers default to OFF. The optional `save_settings` field `manual_counts_toward_pomodoro` preserves the current preference when omitted; settings and timers deserialize missing booleans as `false`. No database schema migration is required.

## Engine clock, transactions, and failure handling

One process-exclusive file lock per data directory; one runtime mutex serializes domain commands and clock checkpoints. SQLx uses a single-connection SQLite WAL pool with a three-second busy timeout. Schema version 1 stores the state aggregate in `workspace`, append-only history in `study_sessions` (unique session UUID), and durable command receipts in `command_receipts` (unique command UUID). JSON stores the domain state, not unbounded history, so a tick does not rewrite historical records.

For commands: check an existing receipt first and require the exact same request payload, then check `revision`, apply to a clone, persist the candidate, new records, and receipt in one transaction, then publish. Stale revisions and reused IDs with different payloads fail explicitly. Replayed successful requests return success with the current snapshot. A failing transaction leaves the old countdown and reward intact and blocks storage; `RetryStorage` saves its paused checkpoint before controls are restored.

Tick once per elapsed running second, durably saving before publishing. Ticks advance `tick_sequence`, while domain commands and automatic phase transitions advance `revision`. Thus a normal clock tick does not invalidate a Pause command. A fresh interval begins on a successful command. The clock sleeps until its monotonic deadline, preserving ordinary scheduler jitter rather than adding a fixed polling delay every second. It never replays multiple overdue ticks: a scheduler gap greater than three seconds pauses durably. This intentionally also pauses under long CPU/IO scheduling stalls, rather than counting uncertain time.

On restart, validate stored invariants and mode before touching saved state, acknowledge old alarms without replay, and restore running countdowns paused. A corrupt state or unknown schema fails startup, rather than replacing user data. Stop/restart and host suspension do not count as study time.

## Local storage, lifecycle, and IPC

The desktop application runs 100% locally with no network listener or separate server process. Local data lives under `%LOCALAPPDATA%/PomoRestbank/local/restbank.sqlite3` (`preview-local` for preview). Per-profile `application.json` persists `close_behavior` atomically. `--data-dir` isolates all desktop data for development and tests. Profiles permit 1–48 ASCII letters, digits, underscores, and hyphens. Themes persist in local WebView storage; History visibility is intentionally not persisted.

The local data-directory lock and a Windows named activation pipe enforce one window per data directory, alongside a client profile lock (`client.lock`). Pipe names derive from canonical directory paths, reject remote clients, and only activate the existing window. Default `X` hides to a tray menu (`Open`/`Quit`) without stopping the timer or audio. Quit serializes against in-flight commands, joins the cancelled clock, persists `Running` as `Paused`, closes SQLite, and cleans up generated audio. Failure to save keeps the app visible/alive. Tray failure never hides the window.

Protocol messages (`ClientMessage` / `ServerMessage`) and snapshots flow in-process between the Tauri backend and `restbank-engine`. Snapshots contain `state`, `server_time_ms`, `storage_error`, and `preview`. History includes the latest 30 records plus lifetime summary by subject, sorted by total time then name. Dates persist in UTC and display in `Asia/Jakarta`.

Desktop frontend invokes `get_view`, `send_command`, `retry_pending`, `request_history`, `save_application_preferences`, and `quit_application`, and listens to `restbank:view` and `restbank:history` events. A single in-flight command prevents accidental local concurrency. Unacknowledged commands are retained in memory for explicit Retry with the same ID. Settings validate and prepare tick audio before sending a change.

## UI and audio

The TypeScript entry point subscribes to Tauri view and history events, then coordinates UI updates and history refreshes. Modules in `desktop/src/ui/` own shell chrome, settings, dialog behavior, command submission, compact layout transitions, and DOM/markup helpers. `desktop/src/ui/workspace/` owns the timer workspace template, countdown controls, subjects, and history view. IPC payload types live together in `desktop/src/ipc-types.ts`.

Keyboard shortcuts: `Space` invokes Start Focus in Idle Pomodoro mode and the primary action for Running, Paused, and Alarm states (Pause, Resume, and Stop Alarm); `S` stops an active timer; `H` toggles the History panel in full view. Held/repeated presses issue at most one command until release; inputs, interactive controls, and open dialogs retain their normal keyboard behavior. Idle Manual and Choice do not start timers through `Space`.

The frontend applies the saved light/dark theme (or the initial system preference) to both the document and the native Tauri window/WebView background at startup and on theme toggles, using narrowly scoped Tauri window permissions so the Windows title bar and resize surfaces follow the UI. Native failures are logged without interrupting timer controls.

The main view centers a countdown ring with mode/subject selection, Pause/Resume/Reset, an anchored balance popover with explicit break choices, and optional History. Settings uses a native HTML dialog with Escape/cancel semantics. Custom subject popover supports per-row right-click Remove, preserves selection while context menu is open, and returns to the list on Escape. Text from subject/history data is escaped before rendering. The CSP prevents arbitrary remote UI scripts.

The timer workspace keeps stable DOM controls across snapshots and ticks. Updates patch text, disabled states, subject selection, and ring offset instead of recreating the panel; manual input drafts, keyboard focus, and open subject menus survive unrelated updates. Subject rows rebuild only when the collection changes, and handlers read the latest snapshot. History controls remain stable and its list rerenders only when history or tab changes; visible history reloads on revision changes. Date formatting reuses one `Asia/Jakarta` formatter.

Dialogs dismiss on Escape, close/cancel, or an actual click outside their bounds; interior padding clicks preserve the draft. Preference controls track current idle/pending/storage state without replacing edited values, and submit rechecks editability. Local validation messages survive unrelated view updates and clear when the user edits an input. Manual zero-duration starts are rejected locally. Dialog/popover entry effects use short opacity/translation animations; reduced motion disables animations, transitions, and button press translations.

Command submission locks controls immediately, including the IPC handoff before a pending ID arrives. Pending-only locks retain normal opacity and hover styling and expose `aria-busy`; genuine state/storage restrictions keep their disabled appearance. Pending feedback is keyed by profile and command ID, delayed 300 ms, and cancelled on resolution or replacement without tick resets.

Full workspace layout uses a 560px card, a height-aware ring capped at 260px, and an integrated full-width balance disclosure between the timer/manual editor and primary actions. History has a 24px separation above its divider, and full view reserves root scrollbar space with `scrollbar-gutter: stable` so opening or closing History preserves horizontal card and header positions. The full-view footer follows content with normal spacing rather than being pinned to the viewport bottom.

Compact mode is an explicit, session-local full/compact layout state with a Details disclosure, not a responsive breakpoint or separate window. The same countdown DOM, native IPC, and command handlers are reused; detail controls are moved only on layout transitions. Compact Details reuses break controls and previews up to three recent sessions with a **View all** action that restores full view and opens the Recent sessions tab. Full view is the startup default and Details closes on entry; always-on-top is not implemented.

`desktop/src/window-layout.ts` manages native window geometry through narrowly scoped Tauri window permissions. Startup window bounds and compact/full transitions are clamped to the monitor work area with DPI conversion. Compact mode requests 390x480 logical pixels (with a 6px bottom timer-face margin so ordinary collapsed content fits without a scrollbar), disables native manual resizing and maximize, and uses a `ResizeObserver` to measure Details height before resizing. Full view restores the saved rectangle, maximize, resizable, and maximizable flags. Layout changes are serialized, and UI state commits only after native changes succeed; failures attempt geometry rollback and display an error without issuing timer commands.

Client countdown animation uses monotonic receipt-relative time and the latest remainder; it never awards rewards or finishes a session locally. Client wall-clock changes cannot finish a session.

Rust uses `PlaySoundW` for Windows audio. PCM16 tick samples are scaled 0–400% with saturation; sample count and trailing silence are preserved. Scaled files are cached in a randomly named system `TempDir`. Tick occurs on confirmed Start/Resume and committed tick updates, not on speculative UI seconds. Settings > Timer preferences > **Alarm sound duration** offers 30 seconds (default), 1 minute, or Until stopped for Manual, Focus, and Break completions. Only the sound stops automatically; the completed timer still waits for Stop Alarm. Audio deadlines run independently of UI updates and are cancelled on stop or exit. Normal close removes only this instance's generated audio directory.

## Isolated desktop development

`npm run dev` (or `npm --prefix desktop run dev`) runs `scripts/dev.mjs`, which launches the local Tauri CLI through Node without shell argument interpolation. A hash of the repository path selects a stable OS-temp development root containing `data/` and `appdata/`. The wrapper sets `LOCALAPPDATA` to its isolated `appdata/` directory and passes an explicit `--data-dir`. Cargo uses the repository's `target/` unless `CARGO_TARGET_DIR` is set. Data persists across restarts but is disposable if Temp is cleared. The runtime `POMO_RESTBANK_DEV` marker adds `[DEV]` to the native window title only in debug builds.

The dev wrapper passes `desktop/src-tauri/tauri.dev.conf.json` as a CLI configuration overlay, overriding `productName`, `identifier`, and `bundle.icon` with `icons/dev.ico` (a purple variant of the clock icon with a yellow DEV badge). Tauri `beforeDevCommand` and the Playwright web server use `dev:frontend` to start Vite without recursively launching desktop development.

## Verification and packaging

Domain tests cover arithmetic and transitions. Engine tests use temporary SQLite databases to verify commands, duplicate/concurrent handling, storage-trigger failures, recovery, restart, and preview isolation. UI tests (`desktop/ui.spec.ts`) use Edge with mocked Tauri IPC. `node scripts/local-native-smoke.mjs --build-dir PATH` exercises actual desktop startup, tray, alarm path, singleton activation, compact mode, clean exit/restart, and normal/preview isolation with all data under a unique Temp root.

`scripts/build.mjs` (via `npm run release`) resolves exactly one `vMAJOR.MINOR.PATCH` Git tag on `HEAD` before compilation via `scripts/release-version.mjs` (covered by `node --test scripts/release-version.test.mjs`). A temporary JSON overlay under `CARGO_TARGET_DIR` is passed to Tauri build using `--config`, providing the runtime application and Windows resource/NSIS version without rewriting tracked manifests.

`scripts/release-paths.mjs` defaults to the repository's `target/` for local installer and release builds, with `CARGO_TARGET_DIR` as an override. The default release output is `dist/<tag>/`. Release packaging produces:
- `Pomo-Restbank-<version>-setup.exe` (NSIS installer),
- `Pomo-Restbank-<version>-portable.zip` (uncompressed ZIP containing `pomo-restbank.exe`, `PETUNJUK.md`, and `LICENSE`), and
- `SHA256SUMS.txt`.

Executable copying compares SHA-256 first and skips identical destinations. A failed replacement reports the exact destination and asks the user to close the running application before retrying; packaging never terminates processes automatically. No code signing, auto-update, Windows service, Android packaging, or legacy import is claimed.
