# Arsitektur Pomo Restbank

Aplikasi timer desktop Windows berbasis Tauri dan Rust, dengan antarmuka
TypeScript dan CSS. Aplikasi berjalan 100% secara lokal: mesin timer dan
penyimpanan SQLite berjalan langsung di dalam proses aplikasi desktop tanpa
server terpisah atau port jaringan.

## Alur runtime

```text
Frontend TypeScript
        ↕ Tauri IPC
Backend desktop (Rust) ↔ Engine ↔ SQLite lokal
```

## Struktur direktori

```text
08-pomo-restbank/
├── crates/                         # Logika timer dan penyimpanan Rust
│   ├── domain/
│   │   ├── src/lib.rs              # Aturan timer, sesi, dan saldo istirahat
│   │   └── tests/behavior.rs       # Pengujian transisi dan perhitungan timer
│   ├── protocol/
│   │   └── src/lib.rs              # Kontrak pesan JSON dan snapshot
│   └── engine/
│       └── src/
│           ├── lib.rs              # Jam timer, transaksi SQLite, dan riwayat
│           ├── migration.rs        # Validasi dan inisialisasi database lokal
│           ├── preferences.rs      # Preferensi aplikasi dan penguncian profil
│           └── tests.rs            # Pengujian penyimpanan dan pemulihan
│
├── desktop/
│   ├── index.html                  # Titik masuk frontend
│   ├── src/
│   │   ├── main.ts                 # Inisialisasi, pembaruan state, dan koordinasi UI
│   │   ├── ipc-types.ts            # Tipe state, perintah, dan hasil IPC
│   │   ├── window-layout.ts        # Ukuran dan posisi jendela native
│   │   ├── style.css               # Titik masuk stylesheet dan urutan impor
│   │   ├── styles/
│   │   │   ├── base.css            # Tema, shell, kontrol bersama, dan dialog
│   │   │   ├── workspace.css       # Panel timer, subjek, saldo, dan riwayat
│   │   │   └── layouts.css         # Aturan Full, Compact, dan jendela sempit
│   │   └── ui/
│   │       ├── shell.ts            # Header, banner, profil, dan tema
│   │       ├── settings.ts         # Preferensi timer, aplikasi, dan About
│   │       ├── dialog.ts           # Dialog bersama, fokus, dan pesan validasi
│   │       ├── commands.ts         # Pengiriman perintah dan status pending
│   │       ├── compact-layout.ts   # Transisi full/compact dan ukuran Details
│   │       ├── dom.ts              # Pembaruan teks dan markup DOM
│   │       ├── markup.ts           # Ikon dan escaping teks untuk HTML
│   │       └── workspace/
│   │           ├── workspace.ts        # Render panel timer, pilihan mode, dan aksi istirahat
│   │           ├── workspace-markup.ts # Struktur HTML panel timer
│   │           ├── timer.ts            # Countdown, input durasi Manual, dan pintasan Space
│   │           ├── subjects.ts         # Pemilihan, penambahan, dan penghapusan subjek
│   │           └── history-view.ts     # Panel riwayat, tab, dan pratinjau compact
│   ├── src-tauri/
│   │   ├── src/
│   │   │   ├── main.rs             # IPC, mesin Local, tray, dan siklus aplikasi
│   │   │   ├── audio.rs            # Pemutaran tick dan alarm di Windows
│   │   │   └── instance.rs         # Koordinasi instans aplikasi
│   │   ├── assets/                 # Audio tick dan alarm
│   │   ├── icons/                  # Ikon Windows untuk aplikasi dan mode dev
│   │   ├── build.rs                # Langkah build untuk Tauri
│   │   ├── Cargo.toml              # Dependensi crate desktop
│   │   ├── tauri.conf.json         # Konfigurasi jendela dan paket desktop
│   │   └── tauri.dev.conf.json     # Konfigurasi tambahan untuk development
│   ├── ui.spec.ts                  # Pengujian UI dengan mock Tauri IPC
│   ├── playwright.config.ts        # Konfigurasi pengujian UI di Edge
│   ├── vite.config.ts              # Konfigurasi server dan build frontend
│   ├── tsconfig.json               # Konfigurasi TypeScript
│   ├── package.json                # Dependensi dan perintah desktop
│   └── package-lock.json           # Versi dependensi frontend terkunci
│
├── scripts/
│   ├── dev.mjs                     # Menjalankan aplikasi dev & preview terisolasi
│   ├── dev-version.mjs             # Menentukan versi aplikasi development
│   ├── build.mjs                   # Membuat paket rilis Windows
│   ├── install-local.mjs           # Build cepat & jalankan installer lokal
│   ├── release-paths*.mjs          # Penentuan dan pengujian lokasi artefak
│   ├── release-version*.mjs        # Penentuan dan pengujian versi rilis
│   ├── local-native-smoke.mjs      # Smoke test desktop Local
│   └── benchmark.mjs               # Pengukuran performa
│
├── Cargo.toml                      # Anggota dan dependensi workspace Rust
├── Cargo.lock                      # Versi dependensi Rust terkunci
├── package.json                    # Skrip npm (dev, dev:preview, build, test, release, install:local)
├── AGENTS.md                       # Panduan perubahan kode
├── README.md                       # Panduan fitur dan penggunaan
├── README.id.md                    # Panduan pengguna dalam bahasa Indonesia
├── DEVELOPMENT.md                  # Setup, build, dan pengujian
├── PROJECT_OVERVIEW.md             # Detail alur runtime dan aturan aplikasi
├── VALIDATION.md                   # Catatan verifikasi
└── ARCHITECTURE.md                 # Peta kode dan tanggung jawab modul
```

Engine mengelola state timer. `main.ts` menerima snapshot melalui Tauri dan
mengoordinasikan pembaruan UI serta pemuatan riwayat. Modul di `ui/` mengelola
DOM, event handler, dan state sementara masing-masing fitur. `ui/workspace/`
memuat template panel timer dan
modul yang mengelola kontrol timer, subjek, dan tampilan riwayat dalam panel itu.
Dialog, pengiriman perintah, dan utilitas DOM serta markup digunakan lintas fitur
dan berada langsung di `ui/`. `compact-layout.ts` mengatur layout shell dan
workspace, serta menggunakan `window-layout.ts` untuk mengubah ukuran dan posisi
jendela Windows.

`style.css` memuat `base.css`, `workspace.css`, lalu `layouts.css`. Urutan ini
menempatkan aturan layout setelah gaya dasar dan komponen agar penyesuaian Full,
Compact, dan jendela sempit diterapkan sesuai cascade.

Pembagian tanggung jawab runtime, aturan timer, dan protokol sinkronisasi
dijelaskan di [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md). Perintah untuk
menjalankan aplikasi dan tes ada di [DEVELOPMENT.md](DEVELOPMENT.md).
