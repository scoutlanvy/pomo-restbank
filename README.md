# Pomo Restbank

**Build focus. Bank your breaks.**

A native Windows Pomodoro & study timer with built-in local SQLite storage (100% local, no separate server or network ports). Complete Pomodoro targets to earn a break balance, then use that balance when you choose. The native desktop client uses Tauri 2; timer rules, storage, and audio run in Rust. The UI uses TypeScript and CSS.

Pomo Restbank is a new implementation of FokusSaldo. This repository does not replace the Python application or access its existing databases. Android, public hosting/TLS, offline merging with a remote server, and legacy Python data import are not included in this first version.

[Panduan Bahasa Indonesia](README.id.md)

## Requirements

To run: Windows 10/11 and Microsoft Edge WebView2 Runtime. To build: stable Rust with the MSVC toolchain, Visual Studio C++ Build Tools (Desktop development with C++ and a Windows SDK), and Node.js 22.12 or newer. See [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

## Build and run

From the repository root:

```powershell
npm.cmd --prefix desktop ci
npm.cmd --prefix desktop run release
Expand-Archive .\dist\v0.3.0\Pomo-Restbank-0.3.0-portable.zip .\dist\v0.3.0\portable -Force
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe
```

The build creates three files in `dist/<tag>/`: `Pomo-Restbank-<version>-setup.exe`, `Pomo-Restbank-<version>-portable.zip`, and `SHA256SUMS.txt`. The portable ZIP contains the application, Rust launcher, optional server, documentation, and license. Extract the ZIP before running the portable executables shown below. Replace `v0.3.0` in the commands below with your release tag. Open `pomo-restbank.exe` or `PomoRestbank-Launcher.exe`: **Local mode is the default**, including after upgrading an older installation. It runs the timer and SQLite in the desktop process without a separate server or network port. The client-only installer is sufficient for Local mode; Node.js is needed only for building.

Identical executables are left in place. If a changed executable is in use, choose **Quit** on the exact application and rerun the build; packaging never stops processes automatically. A server process must be stopped separately when replacing its executable.

Release packaging reads the version from exactly one Git tag on the current commit, such as `v0.2.0`. When preparing a new version, commit the finished code, run `git tag v0.2.0` (use a new number for each release), then run the release command above. When building an existing release, check out its tag instead of creating it again. An absent, ambiguous, or unsupported version tag stops packaging before compilation; only `vMAJOR.MINOR.PATCH` tags with components from 0 to 65535 are supported. The app/installer version and portable ZIP name follow that tag automatically. Development npm/Cargo/config versions may still show `0.1.0` in compilation logs: the release uses a temporary Tauri version overlay and does not rewrite tracked manifests, move tags, or upload files. Build from a clean working tree when distributing a tagged release, because local edits are still compiled. GitHub Release uploads remain manual.

### Local data, import, and closing

Local data lives in `%LOCALAPPDATA%\PomoRestbank\local\restbank.sqlite3`; preview uses `preview-local`. If this laptop already has a Pomo Restbank server database, the first Local launch offers **Import existing data**, **Start fresh**, or **Cancel and quit** before creating Local data. Stop the source server before importing. Import creates a dated `server-backup-*.sqlite3` in the Local directory, copies subjects, all history, balance, progress, settings, and the timer checkpoint, and opens unfinished timers paused. Existing server data and credentials remain unchanged. Import never overwrites an existing Local database. Local and Server data do not synchronize after copying; network import and legacy Python import are not supported.

One Local window runs per normal/preview data directory; reopening the application shows the existing window, even from the tray. Normal and preview remain separate. By default, **X minimizes to the system tray**: timer, tick sounds, and completion alarm remain active. The tray menu offers **Open** and **Quit**. Change **Settings → Application → When closing the window** to quit instead. Quit saves a paused Local checkpoint and stops sounds; reopening does not count time while stopped or replay old alarms. If tray creation fails, the application stays visible; use **Quit application** in Settings.

### Optional Server mode

Choose **Settings → Application → Connection mode → Server**, save, then **Quit application** and reopen. The choice persists; switching modes needs no pending commands and an Idle timer when connected. A disconnected Server client may switch without pending commands; this does not stop the remote timer. The launcher starts the sibling local server and configures a new profile when needed in Server mode. Opening the client directly allows connecting to another server through **Your sync connection**. Existing connection settings are retained when using Local mode.

For two clients on this computer:

```powershell
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe --backend server --profile first
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe --backend server --profile second
```

For two preview Server clients with separate data (use only `--preview` for one Local preview window):

```powershell
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe --backend server --preview --profile first
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe --backend server --preview --profile second
```

You can also start the executables yourself:

```powershell
.\dist\v0.3.0\pomo-restbank-server.exe
.\dist\v0.3.0\pomo-restbank.exe --backend server --profile first
```

Open **Settings → Your sync connection**, enter `ws://127.0.0.1:4317/v1/ws`, and paste the contents of `%LOCALAPPDATA%\PomoRestbank\server\token.txt`. Preview uses port 4318 and `preview-server\token.txt`. The server prints the token file location, never the token itself. The client stores the token in its profile's `connection.json`; treat that file as private.

To stop a server launched by the helper, identify its process by executable path/PID and stop that specific process in Task Manager. A server started directly in PowerShell can be stopped with Ctrl+C. Closing clients leaves the server running.

## Timer behavior

- **Manual:** choose 00:00:01–99:59:59, Start, Pause, Resume, or Reset. With Count toward Pomodoro OFF, only a completed timer records its original duration, and Reset discards unfinished Manual progress.
- **Pomodoro:** 25-minute targets earn 5, 5, 5, then 15 minutes of break credit, repeating. Focus completion saves history and rewards atomically before sounding the alarm. Stop Alarm opens explicit Continue Focus / break choices; no next phase starts automatically.
- **Reset focus:** elapsed focus is saved once under its subject and carried toward the next target. Completing the remaining target earns one reward. Reset after a completion never repeats its record or reward.
- **Breaks:** use the balance or choose a shorter duration. Only running break seconds cost balance. Skip preserves unused credit. A break taken during paused focus restores that same focus paused after acknowledgement or Skip. An idle break normally returns to idle.
- **Progress scope:** Shared across subjects (default) and Per subject retain independent progress. Switching never copies or merges progress. Balance and reward cycle stay shared.
- **Subjects:** add via +; remove via trash or right-click any subject in the popup. Umum is protected. Confirmation is required; removing a subject preserves history and progress.
- **History:** Summary by subject and the 30 most recent sessions, displayed in Asia/Jakarta. Visibility starts hidden on each launch.
- **Sound:** tick On/Off and 0–400% tick volume, independent of the alarm. Timer preferences are shared in Server mode and stored on this laptop in Local mode; theme and UI state are local. The Windows title bar follows the selected light/dark theme, including on reopening. Space starts Focus when Pomodoro is Idle, pauses/resumes countdowns, or stops an alarm in both full and compact views; inputs and dialogs retain their normal behavior.

Timer updates preserve the field you are editing, keyboard focus, and open subject menus when controls remain available. Manual mode requires a positive duration before Start. Settings retain your draft while controls follow the current timer and connection state. Validation errors remain until you edit the field or retry. Click outside a dialog, use Cancel/Close, or press Escape to dismiss it. Short dialog/menu animations respect your system's reduced-motion preference. Visible History refreshes after reconnection. Commands lock controls immediately without dimming controls that are only waiting for confirmation. A compact Waiting indicator and Retry same command appear in the existing panel header after 300 ms, so quick commands do not flash a banner or move the timer. Settings use the same delayed feedback without replacing your draft.

### Compact mode

Use **Compact mode** in the header to switch this window to a small timer view. This is an explicit toggle; resizing the normal window does not activate it. Compact mode keeps the current subject, mode/session, countdown, primary action, Reset and break balance visible. **Details** expands break controls and a preview of up to three recent sessions (subject, duration and Asia/Jakarta time). Focus target details are omitted; focus and reward calculations are unchanged. Skip break stays visible when applicable. The expand icon at the top restores the previous window bounds and maximized state. **View all** beside History returns to full view and opens Recent sessions. Empty history shows `No sessions yet`. Mode, subject and Manual duration edits remain in full view; a compact Manual start uses the current draft duration.

Compact mode disables manual edge/corner resizing and native maximize; Details can still adjust its height automatically. Full view restores resizing and maximize. Compact mode starts at 390x480 logical pixels, with Details height fitted to its content and up to three history rows, constrained to the monitor work area. The default collapsed content fits without a scrollbar; smaller available areas allow vertical scrolling. Theme, server rules, sounds and the running timer are shared with full view. Settings and error/retry feedback remain accessible. Every launch starts in full view, and Details starts closed on each entry. Always-on-top is not included.

## Server sync, disconnection, and recovery

One server hosts one private shared timer. Every client can control it while connected. Commands use unique IDs and optimistic revisions; a stale command is rejected with the latest state. Retrying an unacknowledged command uses the same ID and cannot duplicate history, reward, or debit.

Disconnected clients show an estimate and disable changes. There are no offline command queues. After reconnection, they load authoritative state; **Retry same command** resolves an unacknowledged operation. All clients connected at completion ring; Stop Alarm stops all of them. New connections do not replay old alarms.

The timer runs while the server runs, even with zero clients. On server restart, saved countdowns restore paused. Time while the server is stopped or its computer is suspended is not counted. A detected scheduling interruption over three seconds pauses the timer instead of catching up. Storage failure pauses progress until Retry; a failed transaction does not advance the durable countdown.

For LAN, run the server with `--listen 0.0.0.0:4317` and connect the other computer to `ws://SERVER_LAN_IP:4317/v1/ws` using the same token. Bind defaults to loopback. LAN mode is for a trusted private network; public exposure and TLS deployment are outside this release. A firewall rule may be needed on the server computer. Do not expose the port to the internet.

## Data and development

Normal server: `%LOCALAPPDATA%\PomoRestbank\server\restbank.sqlite3`.
Preview server: `%LOCALAPPDATA%\PomoRestbank\preview-server\restbank.sqlite3`.
Clients: `%LOCALAPPDATA%\PomoRestbank\clients\PROFILE\`, or `preview-clients\PROFILE\`.
Each profile holds connection configuration, a snapshot cache, and its own WebView storage. Use different profiles for simultaneous clients. Back up the server directory with the server stopped. Client cache is not the authoritative database.

The server and desktop executables accept `--data-dir PATH` for isolated testing; client `--backend local|server` overrides the saved mode for that invocation. The launcher accepts the same backend override. Preview uses `--preview`. Client profiles accept letters, digits, `_`, and `-`. A file lock prevents two servers from using one data directory or two clients from using one profile.

```powershell
$env:CARGO_TARGET_DIR = Join-Path $env:TEMP 'pomo-restbank-dev-build'
npm.cmd --prefix desktop run build
cargo test --workspace
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
npm.cmd --prefix desktop test
```

Release builds automatically reuse a repository-specific cache under system Temp (`pomo-restbank-release-cache-<hash>`). Set `CARGO_TARGET_DIR` to override that location. Set a separate release destination with `npm.cmd --prefix desktop run release -- ABSOLUTE_OUTPUT_PATH`. This feature build is available under `dist/local-mode/`.

UI tests use Microsoft Edge and mocked Tauri IPC. Native smoke tests use real WebView2 windows, Rust IPC, two clients, and a real server. See PROJECT_OVERVIEW.md and VALIDATION.md for architecture and measured verification. Source is MIT licensed; audio and icon are retained from the Python reference.


Full view uses a centered timer, one Break balance dropdown (Use all / Choose duration), and a single Settings icon in the header. Focus target cards are omitted from full view; progress and reward rules are unchanged. Compact Details shows break controls and the recent History preview.

The Break balance menu follows the button width and shows compact Use all / Choose duration options with icons. Opening it does not start a break.

In full view, the full-width Break balance dropdown sits below the timer and above Pause/Start and Reset. History is separated from the action buttons by extra spacing.

## Desktop development

See [DEVELOPMENT.md](DEVELOPMENT.md) (Indonesian) for prerequisites, isolated development, the source map, testing, and release workflow.

After installing the build prerequisites, run from the repository root:

```powershell
npm.cmd --prefix desktop ci
npm.cmd --prefix desktop run dev
```

This opens the Tauri application titled **Pomo Restbank [DEV]**, with frontend hot reload and Rust rebuilds. Local mode is forced for startup. Data, settings, WebView storage, and import discovery use a repository-specific directory under the system Temp directory, separate from the main application. Data persists between dev runs until Temp is cleared; it is disposable development data. The command prints its data and build-cache locations and sets an isolated `CARGO_TARGET_DIR` automatically. The main application can remain running. Quit the dev application and use Ctrl+C to stop the development command.

`npm.cmd --prefix desktop run dev:frontend` starts only Vite; the regular browser cannot run the native timer backend. Direct `run tauri -- dev` bypasses the isolation wrapper. `run build` checks TypeScript and builds only the frontend; `run release` creates the distributable application and requires a version tag on HEAD.

The dev command also applies a dedicated Tauri configuration with a purple clock icon and yellow DEV badge, plus a separate application identifier. The taskbar, title bar, and tray use the dev icon; release builds keep the original icon. Restart the dev command after changing this configuration.


## Manual contribution to Pomodoro

Manual has a **Count toward Pomodoro** switch below the duration inputs. It starts OFF and remembers the last saved choice in the active backend (shared across Server clients). Change it while Manual is Idle; the choice is captured when starting the timer. Compact Details shows the current choice.

When ON, completion credits the full Manual duration, and Reset records and credits elapsed running time. Every completed focus target earns the normal cyclic reward; excess time carries to the next target, including multiple targets in a long session. Contributions follow Shared / Per subject scope. For example, 23 minutes of progress plus a completed 5-minute Manual session earns one reward and leaves 3 minutes toward the next target. History records the Manual session once. When OFF, unfinished Manual sessions are discarded on Reset as before.

Credits and rewards are committed atomically on completion or Reset, never during the countdown. Pause/offline time does not count. Existing history is not recalculated; old saved timers default to OFF. The optional save_settings field manual_counts_toward_pomodoro preserves the current preference when omitted; settings and timers deserialize missing booleans as false. No database schema migration is required.


Settings > Timer preferences > **Alarm sound duration** offers 30 seconds (default), 1 minute, or Until stopped. This applies to Manual, focus and break completion. Only the sound stops automatically: the completed timer still waits for Stop Alarm, and no next timer starts automatically. The saved backend preference is shared across Server clients. Existing data defaults to 30 seconds; omitted command fields preserve the saved duration. Audio deadlines run independently of UI updates and are cancelled on stop, disconnect or exit.


Each release tag has its own output directory; building a newer version preserves older version directories. Rebuilding the same tag updates that tag's directory. An explicit output argument remains the exact destination, without an added tag directory. Build logs print output/cache locations before compilation. Cache files may grow, are disposable, and do not contain application databases. Do not run releases concurrently in the same checkout. Existing dist files and older caches are not moved or deleted automatically. Different executable versions still use the same normal application data unless explicitly isolated.
