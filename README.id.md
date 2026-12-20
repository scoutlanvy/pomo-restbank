# Pomo Restbank

**Build focus. Bank your breaks.**

Aplikasi timer Pomodoro & belajar native untuk Windows yang dibangun dengan **Tauri 2**, **Rust**, dan **TypeScript**. Selesaikan target fokus untuk mengumpulkan saldo istirahat di **Break bank**, lalu gunakan waktu istirahat kapan pun kamu mau—100% lokal dengan penyimpanan SQLite bawaan.

[English Documentation](README.md)

## Fitur Utama

- **Pomodoro & Break Bank** — Selesaikan target fokus 25 menit untuk mendapatkan saldo istirahat 5, 5, 5, lalu 15 menit. Gunakan 5 menit, seluruh saldo, atau durasi kustom dalam jam dan menit saat tersedia saldo minimal satu menit. Use all juga bisa memakai saldo di bawah satu menit. Melewati break (*Skip & bank rest*) mempertahankan sisa waktu di saldo.
- **Timer Manual** — Atur hitung mundur dalam jam dan menit (1 menit hingga 99 jam 59 menit) dengan opsi untuk menghitung sesi manual ke progres Pomodoro.
- **Subjek & Riwayat** — Kelompokkan sesi berdasarkan subjek, pantau progres gabungan atau per subjek, dan lihat riwayat sesi terakhir.
- **Tampilan Penuh & Compact** — Beralih mudah antara tampilan penuh dan jendela ringkas (*compact*), lengkap dengan tema terang dan gelap.
- **100% Lokal & Offline** — Langsung siap pakai dengan database SQLite bawaan tanpa server terpisah, akun, atau port jaringan.
- **Audio & System Tray** — Pengaturan suara detak (*tick*), durasi alarm, volume, dan minimize ke system tray agar timer tetap berjalan di latar belakang.

## Unduh & Pasang

Prasyarat: **Windows 10/11** (WebView2 Runtime sudah tersedia secara bawaan).

1. Buka halaman **[Releases](../../releases)** dan unduh:
   - `Pomo-Restbank-<versi>-setup.exe` (installer Windows), atau
   - `Pomo-Restbank-<versi>-portable.zip` (ekstrak lalu jalankan `pomo-restbank.exe`).
2. Jalankan aplikasi—timer lokal dan database SQLite langsung siap digunakan.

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
