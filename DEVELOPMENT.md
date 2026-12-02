# Development Pomo Restbank

## Setup

Prasyarat: Windows 10/11, WebView2, Node.js >=22.12, Rust MSVC, C++ Build Tools + Windows SDK, dan Edge untuk tes UI. Jalankan dari root repository lewat PowerShell:

```powershell
npm run setup
npm run dev
```

Jika PowerShell memblokir `npm.ps1`, gunakan `npm.cmd run dev`.

**Pomo Restbank [DEV]** mendukung hot reload frontend dan kompilasi ulang Rust. Data dan pengaturan dev terisolasi di `%TEMP%/pomo-restbank-dev-<hash-repository>/data` (atau `data-preview` untuk mode preview), sehingga aplikasi utama boleh tetap berjalan. Cache build Rust memakai folder standar `target/` di root repository (bisa di-override dengan `CARGO_TARGET_DIR`).

Berhenti: **Quit** di tray/Settings, lalu `Ctrl+C` di terminal. Tombol **X** secara default hanya menyembunyikan jendela ke system tray.

## Perintah Utama

Jalankan dari root repository:

| Perintah | Fungsi |
|---|---|
| `npm run setup` | Install dependensi frontend (`desktop/`) |
| `npm run dev` | Jalankan aplikasi dev dengan data terisolasi (durasi normal) |
| `npm run dev:preview` | Jalankan mode **TEST MODE** (`--preview`) dengan sesi singkat untuk tes cepat fokus, alarm, dan Break bank |
| `npm run build` | Pemeriksaan TypeScript dan build frontend |
| `npm test` | Tes UI Playwright dengan mock Tauri IPC |
| `npm run install:local` | Build installer NSIS lalu langsung membukanya (tidak wajib tag Git; memakai tag jika ada pada `HEAD`) |
| `npm run release` | Paket rilis resmi ke `dist/<tag>/` (wajib tepat satu tag versi pada `HEAD`) |
| `npm.cmd --prefix desktop run dev:frontend` | Vite saja; timer native tidak berjalan di browser |

Pemanggilan langsung `run tauri -- dev` melewati isolasi dan dapat memakai data utama.

Jika port `1420` sedang dipakai, tes UI dapat memakai port lain tanpa menghentikan aplikasi development:

```powershell
$env:POMO_UI_TEST_PORT = '1432'
npm test
```

## Versi & Release

Versi **About** pada `npm run dev` mengikuti tag versi stabil tertinggi yang terjangkau dari commit aktif, dengan akhiran `-dev` (contoh `1.0.0-dev`). Tanpa tag, versi konfigurasi menjadi dasar. Mulai ulang perintah dev setelah membuat tag baru.

Release resmi (`npm run release`) memakai tepat satu tag pada `HEAD` tanpa akhiran dev; konfigurasi terlacak tidak diubah. Release memakai cache Temp tetap per repository (`pomo-restbank-release-cache-<hash>`, override opsional via `CARGO_TARGET_DIR`). Hasil default masuk `dist/<tag>/`; argumen output eksplisit dipakai persis tanpa subfolder tambahan. Jangan jalankan dua release bersamaan dalam checkout yang sama.

Hasil release hanya:
- Installer `Pomo-Restbank-<versi>-setup.exe`
- Portable ZIP `Pomo-Restbank-<versi>-portable.zip`
- Checksum `SHA256SUMS.txt`

Executable lepas serta dokumentasi dikemas dari staging di cache build ke ZIP. Build ulang membersihkan file keluaran layout lama untuk versi yang sama; file lain dan folder versi lain tetap dipertahankan.
