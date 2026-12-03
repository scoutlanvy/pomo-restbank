# Pomo Restbank

**Build focus. Bank your breaks.**

A native Windows Pomodoro & study timer built with **Tauri 2**, **Rust**, and **TypeScript**. Complete focus targets to earn break credit in your **Break bank**, then spend your rest time whenever you choose—with built-in **Local mode** (SQLite) and an optional **Server sync mode**.

[Panduan Bahasa Indonesia](README.id.md)

## Features

- **Pomodoro & Break Bank** — Complete 25-minute focus targets to earn 5, 5, 5, then 15 minutes of break credit. Use 5m, all balance, or a custom duration anytime; skipping a break returns unused time to your bank.
- **Manual Timer** — Run custom countdowns (`00:00:01`–`99:59:59`) with an optional switch to count completed or stopped sessions toward your Pomodoro progress.
- **Subjects & History** — Organize focus sessions by subject, track per-subject or shared progress, and review your recent session history.
- **Full & Compact Views** — Switch seamlessly between the full desktop layout and a compact always-focused timer window, in both light and dark themes.
- **Local-First with Optional Sync** — Runs out of the box in **Local mode** (no server or network port required), with optional WebSocket **Server mode** for multi-window/device sync.
- **Audio & Tray Support** — Configurable tick sound, alarm duration, volume controls, and system tray minimization so timers keep running in the background.

## Download & Install

Requirements: **Windows 10/11** (WebView2 Runtime is included on modern Windows).

1. Open the **[Releases](../../releases)** page and download:
   - `Pomo-Restbank-<version>-setup.exe` (Windows installer), or
   - `Pomo-Restbank-<version>-portable.zip` (extract and run `pomo-restbank.exe` or `PomoRestbank-Launcher.exe`).
2. Launch the app—**Local mode** is ready immediately.
3. Optional: switch to **Server mode** under **Settings → Application → Connection mode**.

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
