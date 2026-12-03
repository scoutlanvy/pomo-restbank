# Pomo Restbank

**Bangun fokus. Tabung waktu istirahat.**

Aplikasi timer Pomodoro & belajar native untuk Windows (100% lokal dengan SQLite bawaan, tanpa server atau port jaringan). Versi ini merupakan rebuild FokusSaldo di repository baru; aplikasi Python dan data lamanya tidak dipakai atau diubah.

## Menjalankan

Butuh Windows 10/11 dan WebView2 Runtime. Untuk membangun dari source, pasang Rust MSVC, C++ Build Tools beserta Windows SDK, dan Node.js 22.12 atau lebih baru.

Jalankan dari root proyek:

```powershell
npm.cmd --prefix desktop ci
npm.cmd --prefix desktop run release
Expand-Archive .\dist\v0.3.0\Pomo-Restbank-0.3.0-portable.zip .\dist\v0.3.0\portable -Force
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe
```

Build menghasilkan tiga file di `dist/<tag>/`: `Pomo-Restbank-<versi>-setup.exe`, `Pomo-Restbank-<versi>-portable.zip`, dan `SHA256SUMS.txt`. ZIP portable berisi aplikasi, launcher Rust, server opsional, dokumentasi, dan lisensi. Ekstrak ZIP sebelum menjalankan executable portable pada contoh di bawah. Sesuaikan `v0.3.0` pada contoh perintah dengan tag rilis yang dipakai. Buka `pomo-restbank.exe` atau `PomoRestbank-Launcher.exe`: **mode Lokal menjadi default**, termasuk setelah memperbarui instalasi lama. Timer dan SQLite berjalan di dalam aplikasi tanpa proses server terpisah atau port jaringan. Installer yang memasang klien saja sudah cukup untuk mode Lokal; Node.js hanya diperlukan untuk build.

Build melewati executable yang identik. Jika executable berubah dan sedang dipakai, pilih **Quit** pada aplikasi yang memakai file itu sebelum build ulang; packaging tidak menghentikan proses otomatis. Server perlu dihentikan terpisah saat mengganti executable server.

Packaging release membaca versi dari tepat satu tag Git pada commit aktif, misalnya `v0.2.0`. Untuk versi baru, commit kode yang sudah selesai, jalankan `git tag v0.2.0` (gunakan nomor baru untuk setiap rilis), lalu jalankan perintah release di atas. Untuk membangun rilis yang sudah ada, checkout tag tersebut tanpa membuatnya ulang. Jika tag versi tidak ada, ambigu, atau tidak didukung, packaging berhenti sebelum kompilasi; format yang didukung adalah `vMAJOR.MINOR.PATCH` dengan setiap angka 0 sampai 65535. Versi aplikasi/installer dan nama ZIP portable otomatis mengikuti tag itu. Versi development npm/Cargo/config bisa tetap menampilkan `0.1.0` di log kompilasi: release memakai overlay versi Tauri sementara tanpa mengubah manifest terlacak, memindahkan tag, atau mengunggah file. Gunakan working tree bersih untuk mendistribusikan rilis bertag karena perubahan lokal tetap dikompilasi. Unggah ke GitHub Release tetap dilakukan manual.

### Data Lokal, impor, dan menutup aplikasi

Database Lokal berada di `%LOCALAPPDATA%\PomoRestbank\local\restbank.sqlite3`; preview memakai `preview-local`. Jika data server Pomo Restbank ada di laptop ini, pembukaan Lokal pertama menawarkan **Import existing data**, **Start fresh**, atau **Cancel and quit** sebelum membuat data Lokal. Hentikan server sumber sebelum impor. Impor membuat cadangan `server-backup-*.sqlite3` bertanggal di direktori Lokal, lalu menyalin subject, seluruh riwayat, saldo, progres, pengaturan, dan checkpoint timer. Timer yang belum selesai dibuka paused. Database server dan kredensial lama tetap dipertahankan. Impor tidak menimpa database Lokal yang sudah ada. Data Lokal dan Server berjalan terpisah sesudahnya; impor lewat jaringan dan dari aplikasi Python tidak tersedia.

Satu jendela Lokal berjalan untuk setiap direktori data normal/preview; membuka aplikasi lagi menampilkan jendela yang sudah berjalan, termasuk dari tray. Default tombol **X masuk system tray**: timer, bunyi tik, dan alarm penyelesaian tetap aktif. Menu tray menyediakan **Open** dan **Quit**. Ubah **Settings → Application → When closing the window** jika X harus keluar. Quit menyimpan checkpoint Lokal paused dan menghentikan bunyi. Waktu aplikasi berhenti tidak dihitung; alarm lama tidak diputar kembali. Jika tray gagal dibuat, jendela tetap terlihat; gunakan **Quit application** di Settings.

### Mode Server opsional

Pilih **Settings → Application → Connection mode → Server**, simpan, lalu **Quit application** dan buka lagi. Pilihan disimpan. Perpindahan mode membutuhkan tidak ada perintah pending dan timer Idle ketika terhubung. Klien Server yang terputus boleh berpindah jika tidak ada pending; ini tidak menghentikan timer remote. Dalam mode Server, launcher menyalakan server lokal dan menyiapkan koneksi profil baru jika diperlukan. Membuka klien langsung memungkinkan koneksi ke komputer server lain lewat **Your sync connection**. Pengaturan koneksi lama tetap disimpan saat memakai Lokal.

Untuk dua jendela mode Server, gunakan profil berbeda:

```powershell
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe --backend server --profile first
.\dist\v0.3.0\portable\PomoRestbank-Launcher.exe --backend server --profile second
```

Tambahkan `--preview` untuk target fokus 10 detik dan reward 5/5/5/15 detik, dengan data tersendiri. Server normal memakai port 4317, preview port 4318. Bisa juga klik dua kali `PomoRestbank-Launcher.exe`; pengguna tidak memerlukan Node.js atau skrip PowerShell. Launcher harus berada di samping executable klien; mode Server lokal juga memerlukan executable server. Installer NSIS sudah cukup untuk Lokal; ZIP portable menyertakan launcher dan server.

Menjalankan klien Server langsung juga bisa dengan `pomo-restbank.exe --backend server`. Untuk Lokal preview cukup `PomoRestbank-Launcher.exe --preview`. Klien dan server menerima `--data-dir PATH` untuk pengujian terisolasi; `--backend local|server` pada klien/launcher mengganti pilihan mode hanya untuk pemanggilan tersebut. Di Settings, masukkan alamat server dan token dari `%LOCALAPPDATA%\PomoRestbank\server\token.txt`. Token preview ada di `preview-server\token.txt`. Jaga kerahasiaan token dan `connection.json` profil klien.

## Alur penggunaan

- Pilih subject dan mode Manual atau Pomodoro. Start tidak otomatis berjalan saat aplikasi dibuka.
- Manual menyimpan sesi hanya ketika selesai. Reset membatalkan sesi Manual yang belum selesai jika Count toward Pomodoro OFF.
- Pomodoro menargetkan fokus 25 menit. Selesai satu target memberikan saldo istirahat 5, 5, 5, lalu 15 menit secara berulang.
- Stop Alarm membuka pilihan Continue Focus atau memakai saldo; istirahat tidak dimulai otomatis.
- Reset fokus menyimpan durasi yang sudah dijalani dan mengurangi sisa target berikutnya. Contoh: fokus 10 menit, Reset, lalu target tersisa 15 menit. Selesai sisanya memberikan satu reward, tanpa pencatatan ganda.
- Saldo berkurang hanya selama istirahat berjalan. Pause dan waktu menunggu alarm tidak menghabiskan saldo. Skip Break mempertahankan saldo tersisa.
- Fokus yang dijeda bisa diselingi istirahat. Sesudahnya fokus kembali dalam keadaan paused.
- Settings menyediakan progres Shared atau Per subject, bunyi tik On/Off, dan volume tik 0–400%. Progres kedua scope tetap terpisah; saldo dan siklus reward tetap bersama.
- Subject dapat ditambah atau dihapus dari daftar. Klik kanan item subject untuk menghapus tanpa memilihnya terlebih dahulu. Umum dilindungi. Riwayat dan progres subject yang dihapus tetap disimpan.
- History menampilkan ringkasan per subject dan 30 sesi terbaru dengan waktu Asia/Jakarta. Tema terang/gelap bersifat lokal. Title bar Windows mengikuti tema yang dipilih, termasuk saat aplikasi dibuka kembali.
- Space untuk Start Focus saat Pomodoro Idle, Pause/Resume, atau Stop Alarm; input teks dan dialog tidak terganggu. Berlaku di tampilan penuh maupun ringkas.

Pembaruan timer mempertahankan input yang sedang diedit, fokus keyboard, dan menu subject yang terbuka selama kontrol masih tersedia. Mode Manual memerlukan durasi positif sebelum Start. Settings mempertahankan draft saat status kontrol mengikuti kondisi timer dan koneksi terbaru. Pesan validasi bertahan sampai input diedit atau dicoba kembali. Klik di luar dialog, gunakan Cancel/Close, atau tekan Escape untuk menutupnya. Animasi singkat dialog/menu mengikuti preferensi reduced motion sistem. History yang terbuka dimuat ulang setelah reconnect. Perintah langsung mengunci kontrol tanpa meredupkan kontrol yang hanya menunggu konfirmasi. Indikator Waiting dan Retry same command muncul pada baris judul panel setelah 300 ms, sehingga perintah cepat tidak memunculkan kilatan banner atau menggeser timer. Settings memakai indikator tertunda yang sama sambil mempertahankan draft.

### Mode Ringkas

Klik **Compact mode** di header untuk beralih ke timer ringkas. Fitur ini diaktifkan secara manual; mengecilkan jendela biasa tidak mengaktifkannya. Mode Ringkas tetap menampilkan subject, mode/sesi, countdown, aksi utama, Reset, dan saldo istirahat. **Details** membuka kontrol istirahat dan pratinjau maksimal tiga sesi terbaru (subject, durasi, dan waktu Asia/Jakarta). Detail Focus target dihilangkan; perhitungan fokus dan hadiah tetap sama. Skip break tetap terlihat ketika relevan. Ikon perluas di atas memulihkan ukuran, posisi, dan status maximize sebelumnya. **View all** di samping History membuka Recent sessions pada tampilan lengkap. Riwayat kosong menampilkan `No sessions yet`. Pengubahan mode, subject, dan durasi Manual dilakukan di tampilan lengkap; Start Manual dari Mode Ringkas memakai draft durasi saat ini.

Mode Ringkas mengunci resize manual dari tepi/sudut dan maximize; Details tetap dapat menyesuaikan tinggi otomatis. Tampilan lengkap memulihkan resize dan maximize. Ukuran awal Mode Ringkas adalah 390x480 logical pixels, dengan tinggi Details mengikuti isi dan maksimal tiga baris riwayat, dibatasi area kerja monitor. Konten awal dengan Details tertutup muat tanpa scrollbar; jika ruang layar terbatas, konten tetap dapat digulir vertikal. Tema, aturan server, bunyi, dan timer tetap sama dengan tampilan lengkap. Settings serta pesan error/retry tetap tersedia. Aplikasi selalu dibuka dalam tampilan lengkap, dan Details tertutup setiap kali masuk Mode Ringkas. Fitur selalu di atas belum disertakan.

## Sinkronisasi Server dan pemulihan

Satu server memiliki satu timer bersama. Klien yang terhubung dapat mengendalikan timer, dan seluruh klien menerima status yang sama. Perubahan bersamaan dengan status kedaluwarsa ditolak agar tidak saling menimpa.

Saat koneksi putus, kontrol dinonaktifkan dan countdown diberi tanda perkiraan. Tidak ada perubahan offline yang diam-diam digabungkan. Setelah reconnect, status server diambil kembali. Retry same command memakai ID yang sama untuk mencegah duplikasi.

Semua klien yang online saat selesai berbunyi; Stop Alarm dari satu klien menghentikan semuanya. Klien yang baru masuk tidak memutar alarm lama.

Timer tetap berjalan walaupun semua jendela ditutup, selama server masih hidup. Setelah server berhenti atau restart, timer pulih paused dari checkpoint terakhir. Waktu komputer server tidur tidak dihitung; gangguan penjadwalan di atas tiga detik menjeda timer. Kesalahan penyimpanan juga menjeda timer sampai Retry berhasil.

Server berjalan terpisah. Untuk menghentikan server yang dijalankan langsung dari terminal, gunakan Ctrl+C. Untuk server dari launcher, hentikan proses `pomo-restbank-server.exe` yang sesuai di Task Manager.

## Data dan batas versi

Data baru disimpan di `%LOCALAPPDATA%\PomoRestbank`: `local`, `preview-local`, `server`, `preview-server`, `clients\PROFIL`, dan `preview-clients\PROFIL`. Cadangkan direktori server saat server berhenti. Cache klien bukan sumber data utama.

LAN dapat diaktifkan dengan server `--listen 0.0.0.0:4317`; klien lain memakai IP LAN server dan token yang sama. Mode ini hanya untuk jaringan pribadi tepercaya, belum untuk internet publik. Android, TLS/hosting publik, penggabungan perubahan offline ke server, dan impor data Python belum termasuk versi ini.

Release otomatis memakai ulang cache khusus repository di Temp (`pomo-restbank-release-cache-<hash>`). `CARGO_TARGET_DIR` tetap dapat dipakai untuk menentukan lokasi cache sendiri. Lokasi rilis bisa dipilih dengan `npm.cmd --prefix desktop run release -- PATH_OUTPUT_ABSOLUT`. Build fitur ini tersedia di `dist/local-mode/`.

Lihat README.md untuk perintah pengujian, PROJECT_OVERVIEW.md untuk rincian teknis, dan VALIDATION.md untuk hasil pemeriksaan aktual.


Tampilan lengkap memakai timer terpusat, satu dropdown Break balance (Use all / Choose duration), dan satu ikon Settings di header. Kartu Focus target tidak ditampilkan di tampilan lengkap; aturan progres dan hadiah tetap sama. Details mode ringkas tetap tersedia.

Menu Break balance mengikuti lebar tombol dan menampilkan pilihan Use all / Choose duration dengan ikon. Membuka menu tidak memulai istirahat.

Pada tampilan penuh, dropdown Break balance selebar area kontrol berada di bawah timer dan di atas Pause/Start serta Reset. History diberi jarak tambahan dari tombol aksi.

## Development desktop

Lihat [DEVELOPMENT.md](DEVELOPMENT.md) untuk prasyarat, development terisolasi, struktur kode, pengujian, dan alur rilis.

Setelah memasang prasyarat build, jalankan dari root repository:

```powershell
npm.cmd --prefix desktop ci
npm.cmd --prefix desktop run dev
```

Perintah ini membuka aplikasi Tauri berjudul **Pomo Restbank [DEV]**, dengan hot reload frontend dan kompilasi ulang Rust. Startup dipaksa memakai mode Lokal. Data, pengaturan, penyimpanan WebView, dan pencarian sumber impor memakai direktori khusus repository di Temp sistem, terpisah dari aplikasi utama. Data tetap tersedia antar-run sampai Temp dibersihkan; data ini hanya untuk development dan boleh hilang. Perintah menampilkan lokasi data serta cache build dan mengatur `CARGO_TARGET_DIR` terisolasi secara otomatis. Aplikasi utama boleh tetap berjalan. Gunakan Quit pada aplikasi dev dan Ctrl+C untuk menghentikan perintah development.

`npm.cmd --prefix desktop run dev:frontend` hanya menjalankan Vite; browser biasa tidak dapat menjalankan backend timer native. Pemanggilan langsung `run tauri -- dev` melewati wrapper isolasi. `run build` memeriksa TypeScript dan hanya membangun frontend; `run release` membuat distribusi aplikasi dan memerlukan tag versi pada HEAD.

Perintah dev juga memakai konfigurasi Tauri khusus dengan ikon jam ungu dan label DEV kuning, serta identifier aplikasi terpisah. Taskbar, title bar, dan tray memakai ikon dev; build rilis tetap memakai ikon asli. Jalankan ulang perintah dev setelah mengubah konfigurasi ini.


## Manual ikut progres Pomodoro

Sakelar **Count toward Pomodoro** di bawah input durasi Manual awalnya OFF dan mengingat pilihan terakhir di backend aktif. Pada Server, pilihan tersinkron ke klien lain. Ubah saat Manual Idle; pilihan dikunci ketika sesi dimulai. Details mode ringkas menampilkan status pilihan.

Jika ON, sesi selesai menyumbang seluruh durasi; Reset mencatat dan menyumbang waktu yang sudah dijalani. Setiap target fokus yang tercapai memberikan hadiah sesuai siklus biasa. Kelebihan waktu diteruskan ke target berikutnya, termasuk beberapa target dalam satu sesi panjang. Kontribusi mengikuti Shared / Per subject. Contoh: progres 23 menit + Manual 5 menit memberikan satu hadiah dan menyisakan progres 3 menit. Riwayat tetap mencatat satu sesi Manual.

Jika OFF, Reset membatalkan Manual yang belum selesai seperti sebelumnya. Progres dan hadiah disimpan bersamaan saat selesai atau Reset; pause dan waktu aplikasi mati tidak dihitung. Riwayat lama tidak dihitung ulang; timer lama yang tersimpan memakai OFF.


Versi About pada `run dev` mengikuti tag versi stabil tertinggi yang terjangkau dari commit aktif, dengan akhiran `-dev` (contoh `0.3.0-dev`). Tanpa tag, versi konfigurasi menjadi dasar. Mulai ulang perintah dev setelah membuat tag baru. Release tetap memakai tepat satu tag pada HEAD tanpa akhiran dev; konfigurasi terlacak tidak diubah.


Settings > Timer preferences > **Alarm sound duration** menyediakan 30 seconds (default), 1 minute, dan Until stopped. Berlaku untuk Manual, fokus Pomodoro, dan istirahat. Hanya suara yang berhenti otomatis; status selesai tetap menunggu Stop Alarm dan sesi berikutnya tidak berjalan otomatis. Pilihan disimpan di backend dan tersinkron antar-klien Server. Data lama memakai default 30 detik. Penghentian suara tidak bergantung pada pembaruan UI; jadwal dibatalkan saat Stop Alarm, Reset, koneksi terputus, atau aplikasi keluar.


Setiap tag rilis memiliki folder hasil sendiri; versi baru tidak menimpa folder versi lama. Build ulang tag yang sama memperbarui folder tag tersebut. Argumen lokasi output tetap menjadi tujuan persisnya, tanpa tambahan subfolder tag. Lokasi output/cache dicetak sebelum kompilasi. Cache bisa membesar dan boleh dibangun ulang; cache tidak berisi database pengguna. Jangan menjalankan release bersamaan dalam checkout yang sama. File dist dan cache lama tidak dipindahkan atau dihapus otomatis. EXE versi berbeda tetap memakai data aplikasi normal yang sama kecuali diisolasi secara eksplisit.
