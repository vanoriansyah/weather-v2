# ☁️ Atmosfera V2 — Aplikasi Cuaca Modern Multi-File

**Atmosfera V2** adalah peningkatan besar (*major upgrade*) dari versi 1 dengan arsitektur kode modular multi-file, desain *glassmorphism* modern (*mobile-first*), animasi cuaca dinamis berbasis CSS, grafik suhu 24 jam interaktif, penyimpanan lokal CRUD (`localStorage`), serta integrasi berbagai API publik gratis tanpa API key.

---

## 📊 Perbandingan Atmosfera V1 vs Atmosfera V2

| Aspek | Atmosfera V1 | Atmosfera V2 |
| --- | --- | --- |
| **Struktur Kode** | Sederhana / satu file | Modular & terpisah 7 file (`HTML`, `CSS`, `database.js`, `api.js`, `web.js`, `main.js`, `README.md`) |
| **Cakupan Data Cuaca** | Suhu & kondisi dasar | Lengkap: suhu, terasa seperti, kelembaban, angin + arah & hembusan, UV, tekanan udara, tutupan awan, jarak pandang, curah hujan, terbit/terbenam matahari |
| **Prakiraan** | Hanya saat ini | Grafik kurva suhu 24 jam interaktif (Canvas) + daftar 7 hari lengkap yang dapat dibuka (*expandable*) |
| **Pencarian Kota** | Input teks manual | Pencarian global dengan *autocomplete* real-time (*debounce* + keyboard nav) & deteksi **GPS Lokasi Saya** |
| **Penyimpanan Lokal** | Belum ada / sementara | `localStorage` lengkap dengan **CRUD Kota Favorit** (catatan & label kategori), pengurutan, suhu *live batch*, serta **Riwayat Pencarian** |
| **Visual & Tema** | Tampilan statis | *Glassmorphism*, **Dark / Light Mode**, serta **animasi cuaca dinamis** (cerah, berawan, mendung, hujan, badai petir, kabut, salju, malam berbintang) |
| **Info Publik Tambahan** | Tidak tersedia | **Kualitas Udara (US AQI)**, **Fenomena Alam Global (NASA EONET v3)**, dan **Berita Cuaca & Satelit (Spaceflight News API v4)** |
| **Pengalaman Pengguna** | `alert()` / tampilan kosong saat *loading* | **Loading Skeleton shimmer**, halaman *error* ramah dengan saran kota populer, **Toast notifikasi**, dan **Modal kustom** (tanpa `alert`/`confirm`) |

---

## ✨ Fitur Utama Atmosfera V2

1. **Pencarian Kota Seluruh Dunia** — Didukung *Open-Meteo Geocoding API* dengan dropdown saran otomatis dan tombol lokasi GPS (*BigDataCloud Reverse Geocoding*).
2. **Metrik Cuaca Lengkap** — Menampilkan suhu aktual, *feels like*, kelembaban, kecepatan/arah/hembusan angin, indeks UV dengan bar indikator warna, tekanan udara, tutupan awan, jarak pandang, serta durasi siang hari.
3. **Grafik Suhu 24 Jam Interaktif** — Dibangun dengan HTML5 `<canvas>` beresolusi tinggi (*DPR-aware*), menggabungkan kurva suhu halus, batang peluang hujan, dan tooltip interaktif untuk mouse maupun sentuhan layar ponsel.
4. **Prakiraan 7 Hari & Tabel 24 Jam** — Dilengkapi bar rentang suhu minimum–maksimum, detail yang dapat diperluas per hari, dan filter parameter (`Semua`, `Suhu`, `Hujan`, `UV`, `Angin`).
5. **Kota Favorit & Riwayat (CRUD localStorage)** — Tambah/hapus favorit, edit catatan & kategori tag (`Utama`, `Keluarga`, `Kerja/Kampus`, `Liburan`), urutkan daftar, serta klik langsung untuk memuat cuaca lengkap. Suhu setiap kota favorit juga disegarkan sekaligus (*batch request*).
6. **Berita Cuaca, Fenomena Alam & Kualitas Udara** — Menampilkan skor US AQI (PM2.5, PM10, O₃, NO₂, CO, Debu), daftar bencana/fenomena alam aktif dari NASA EONET v3 dengan filter kategori, dan artikel berita cuaca/iklim terkini.
7. **Kustomisasi & Aksesibilitas** — Sakelar unit **°C / °F**, **Dark / Light Mode**, *loading skeleton*, salin ringkasan cuaca, navigasi bawah khusus mobile, serta dukungan `prefers-reduced-motion`.

---

## 🗂️ Struktur Folder & File

```text
atmosfera-v2/
├── index.html          # Struktur HTML semantik utama (tanpa CSS/JS inline)
├── css/
│   └── style.css       # Styling modern mobile-first, dark mode, skeleton & animasi cuaca
├── js/
│   ├── database.js     # Modul CRUD localStorage (Favorit, Riwayat, Pengaturan)
│   ├── api.js          # Fetch Open-Meteo (Geocoding, Forecast 24 jam & 7 hari, Batch, SVG ikon)
│   ├── web.js          # Fetch Open-Meteo Air Quality, NASA EONET v3, Spaceflight News v4 & saran cerdas
│   └── main.js         # Logika utama, state, navigasi tab, grafik Canvas, modal & toast
└── README.md           # Dokumentasi proyek Atmosfera V2
```

---

## 🌐 API Publik yang Digunakan (Gratis & Tanpa API Key)

- **Open-Meteo Weather Forecast API** — `https://api.open-meteo.com/v1/forecast`
- **Open-Meteo Geocoding API** — `https://geocoding-api.open-meteo.com/v1/search`
- **Open-Meteo Air Quality API** — `https://air-quality-api.open-meteo.com/v1/air-quality`
- **BigDataCloud Reverse Geocoding** — `https://api.bigdatacloud.net/data/reverse-geocode-client`
- **NASA EONET v3 (Earth Observatory Natural Event Tracker)** — `https://eonet.gsfc.nasa.gov/api/v3/events`
- **Spaceflight News API v4** — `https://api.spaceflightnewsapi.net/v4/articles/`

---

## 🚀 Cara Menjalankan

Karena Atmosfera V2 menggunakan HTML, CSS, dan JavaScript murni (*vanilla*) tanpa *build step* serta memuat script melalui *namespace* global (`window.AtmosferaDB`, `window.AtmosferaAPI`, `window.AtmosferaWeb`), project ini dapat dijalankan dengan sangat mudah:

### 1. Susun file sesuai struktur folder
Buat folder `atmosfera-v2/`, lalu simpan setiap file tepat pada lokasinya:
- `index.html`
- `css/style.css`
- `js/database.js`
- `js/api.js`
- `js/web.js`
- `js/main.js`
- `README.md`

### 2. Jalankan dengan salah satu cara berikut
- **VS Code Live Server (Direkomendasikan):** Buka folder `atmosfera-v2` di VS Code, klik kanan `index.html`, lalu pilih **Open with Live Server**.
- **Python Local Server:** Jalankan perintah berikut di terminal di dalam folder `atmosfera-v2/`:
  ```bash
  python -m http.server 8000
  ```
  Kemudian buka `http://localhost:8000` di browser.
- **Buka Langsung di Browser:** Klik dua kali file `index.html` (pastikan ada koneksi internet untuk mengambil data API dan font). *Catatan: fitur GPS browser biasanya memerlukan `localhost` atau `https`.*

---

## 🔒 Catatan Teknis

- **Keamanan:** Semua teks yang berasal dari API publik dan input pengguna (termasuk catatan favorit) di-*escape* melalui `escapeHtml()` sebelum dirender untuk mencegah XSS.
- **Ketahanan Error:** Seluruh panggilan API dilindungi `AbortController` (*timeout*) dan pesan error yang jelas beserta tombol **Coba Lagi**.
- **Pengganti `alert()` / `confirm()`:** Aplikasi menggunakan sistem **Toast** dan **Modal** kustom agar pengalaman pengguna lebih halus dan modern.