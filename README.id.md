# Pomo Restbank

**Build focus. Bank your breaks.**

Aplikasi timer Pomodoro & belajar native untuk Windows yang dibangun dengan **Tauri 2**, **Rust**, dan **TypeScript**. Selesaikan target fokus untuk mengumpulkan saldo istirahat di **Break bank**, lalu gunakan waktu istirahat kapan pun kamu mau—mendukung **mode Local** (SQLite bawaan) dan **mode Server** opsional.

[English Documentation](README.md)

## Fitur Utama

- **Pomodoro & Break Bank** — Selesaikan target fokus 25 menit untuk mendapatkan saldo istirahat 5, 5, 5, lalu 15 menit. Gunakan 5 menit, seluruh saldo, atau durasi kustom kapan saja; melewati break (*Skip & bank rest*) mengembalikan sisa waktu ke saldo.
- **Timer Manual** — Hitung mundur kustom (`00:00:01`–`99:59:59`) dengan opsi apakah sesi manual ikut dihitung ke progres Pomodoro.
- **Subjek & Riwayat** — Kelompokkan sesi berdasarkan subjek, pantau progres gabungan atau per subjek, dan lihat riwayat sesi terakhir.
- **Tampilan Penuh & Compact** — Beralih mudah antara tampilan penuh dan jendela ringkas (*compact*), lengkap dengan tema terang dan gelap.
- **Local-First + Sinkronisasi Opsional** — Langsung siap pakai dalam **mode Local** tanpa server/port jaringan, serta mendukung **mode Server** WebSocket opsional.
- **Audio & System Tray** — Pengaturan suara detak (*tick*), durasi alarm, volume, dan minimize ke system tray agar timer tetap berjalan di latar belakang.

## Unduh & Pasang

Prasyarat: **Windows 10/11** (WebView2 Runtime sudah tersedia secara bawaan).

1. Buka halaman **[Releases](../../releases)** dan unduh:
   - `Pomo-Restbank-<versi>-setup.exe` (installer Windows), atau
   - `Pomo-Restbank-<versi>-portable.zip` (ekstrak lalu jalankan `pomo-restbank.exe` atau `PomoRestbank-Launcher.exe`).
2. Jalankan aplikasi—**mode Local** langsung siap digunakan.
3. Opsional: beralih ke **mode Server** lewat **Settings → Application → Connection mode**.

## Pintasan Keyboard

| Tombol | Fungsi |
|---|---|
| `Space` | Mulai fokus / Jeda / Lanjutkan / Hentikan alarm |
| `S` | Hentikan timer aktif (progres fokus tetap tersimpan) |
| `H` | Buka/tutup panel History (tampilan penuh) |

## Dokumentasi Lainnya

- [DEVELOPMENT.md](DEVELOPMENT.md) — Panduan setup, perintah development (`npm run dev`, `dev:preview`, `install:local`, `release`), dan pengujian
- [ARCHITECTURE.md](ARCHITECTURE.md) — Arsitektur teknis dan alur runtime
- [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) — Gambaran struktur projek
- [LICENSE](LICENSE) — Lisensi MIT
