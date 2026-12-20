# Pomo Restbank Development

## Setup

Prerequisites: Windows 10/11, Microsoft Edge WebView2 Runtime, Node.js >= 22.12, stable Rust (MSVC toolchain), Visual Studio C++ Build Tools + Windows SDK, and Microsoft Edge for UI tests. Run from the repository root in PowerShell:

```powershell
npm run setup
npm run dev
```

If PowerShell blocks `npm.ps1`, use `npm.cmd run setup` and `npm.cmd run dev`.

**Pomo Restbank [DEV]** supports frontend hot reload and Rust recompilation. Development data and settings are isolated in `%TEMP%/pomo-restbank-dev-<repo-hash>/data` (or `data-preview` in preview mode), so your installed application can remain running safely. The Rust build cache uses the standard `target/` directory at the repository root (overridable via `CARGO_TARGET_DIR`).

To stop: choose **Quit** from the system tray or Settings, then press `Ctrl+C` in the terminal. By default, the **X** button hides the window to the system tray.

## Main Commands

In local DEV mode, open Settings → Application → Developer tools. The `+5m` and `+60m` buttons add five minutes and one hour of test credit while the timer is idle, and `Reset` clears the break balance. The displayed balance updates after each command. Close Settings and open Custom to test the Hours field. Test credit persists in the isolated development database. Restart `npm run dev` after backend changes. Production builds omit these controls.

Run from the repository root:

| Command | Purpose |
|---|---|
| `npm run setup` | Install frontend dependencies (`desktop/`) |
| `npm run dev` | Run the dev app with isolated data (normal durations) |
| `npm run dev:preview` | Run in **TEST MODE** (`--preview`) with short sessions for fast focus, alarm, and Break bank testing |
| `npm run build` | TypeScript type check and frontend production build |
| `npm test` | Run Playwright UI tests with mocked Tauri IPC |
| `npm run install:local` | Build the NSIS installer and launch it immediately (no Git tag required; uses the tag if present on `HEAD`) |
| `npm run install:local:fast` | Build a fast local NSIS installer (`fast` Cargo profile: no LTO, incremental) and launch it |
| `npm run install:local:skip` | Launch the previously built NSIS installer immediately without rebuilding |
| `npm run release` | Package an official release into `dist/<tag>/` (requires exactly one version tag on `HEAD`) |
| `npm.cmd --prefix desktop run dev:frontend` | Vite dev server only; native timer does not run in the browser |

Invoking `run tauri -- dev` directly bypasses dev isolation and may read/write your main application data.

If port `1420` is already in use, UI tests can run on another port without stopping the dev app:

```powershell
$env:POMO_UI_TEST_PORT = '1432'
npm test
```

## Versioning & Releases

The **About** version in `npm run dev` follows the highest reachable stable version tag from the active commit with a `-dev` suffix (for example, `1.0.0-dev`). Without a tag, it falls back to the base config version. Restart `npm run dev` after creating a new tag.

Official releases (`npm run release`) require exactly one version tag on `HEAD` without a `-dev` suffix; tracked configuration files are not modified. Development, local installer builds, and official releases default to the repository's `target/` directory. Cargo stores each profile in its own subdirectory. Set `CARGO_TARGET_DIR` to use a different location. Default release output goes to `dist/<tag>/`; an explicit output argument is used verbatim without extra subfolders. Do not run two releases concurrently in the same checkout.

Release output contains only:
- Installer: `Pomo-Restbank-<version>-setup.exe`
- Portable ZIP: `Pomo-Restbank-<version>-portable.zip`
- Checksums: `SHA256SUMS.txt`

Standalone executables and documentation are staged from the build cache into the portable ZIP. Rebuilding cleans old layout artifacts for the same version while preserving other files and other version folders.
