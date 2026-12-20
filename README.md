# Pomo Restbank

**Build focus. Bank your breaks.**

A native Windows Pomodoro & study timer built with **Tauri 2**, **Rust**, and **TypeScript**. Complete focus targets to earn break credit in your **Break bank**, then spend your rest time whenever you choose—100% local with built-in SQLite storage.

[Panduan Bahasa Indonesia](README.id.md)

## Features

- **Pomodoro & Break Bank** — Complete 25-minute focus targets to earn 5, 5, 5, then 15 minutes of break credit. Use 5m, all balance, or a custom duration in hours and minutes when at least one minute is available. Use all also supports balances below one minute. Skipping a break preserves unused time in your bank.
- **Manual Timer** — Set a countdown in hours and minutes (1 minute to 99 hours 59 minutes) with an optional switch to count completed or stopped sessions toward your Pomodoro progress.
- **Subjects & History** — Organize focus sessions by subject, track per-subject or shared progress, and review your recent session history.
- **Full & Compact Views** — Switch seamlessly between the full desktop layout and a compact always-focused timer window, in both light and dark themes.
- **100% Local & Offline** — Runs out of the box with built-in SQLite storage; no separate server, account, or network port required.
- **Audio & Tray Support** — Configurable tick sound, alarm duration, volume controls, and system tray minimization so timers keep running in the background.

## Download & Install

Requirements: **Windows 10/11** (WebView2 Runtime is included on modern Windows).

1. Open the **[Releases](../../releases)** page and download:
   - `Pomo-Restbank-<version>-setup.exe` (Windows installer), or
   - `Pomo-Restbank-<version>-portable.zip` (extract and run `pomo-restbank.exe`).
2. Launch the app—your local timer and SQLite storage are ready immediately.

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Start focus / Pause / Resume / Stop alarm |
| `S` | Stop active timer (saves focus progress) |
| `H` | Toggle History panel (full view) |

## Documentation

- [DEVELOPMENT.md](DEVELOPMENT.md) — Prerequisites, dev commands (`npm run dev`, `dev:preview`, `install:local`, `release`), and testing
- [ARCHITECTURE.md](ARCHITECTURE.md) — Technical architecture and runtime flow
- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) — Project structure overview
- [LICENSE](LICENSE) — MIT License
