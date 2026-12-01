# 🎓 Auto-Grader ASAS Pancasila Kelas VII

Aplikasi web untuk memeriksa ujian tulis ASAS Pendidikan Pancasila Kelas VII SMP/MTs menggunakan kamera (OMR + OpenCV.js).

## Fitur
- ✅ Kunci jawaban lengkap (PG, PG Kompleks, Menjodohkan, Isian)
- 🖨️ Generate lembar jawaban printable (A4, OMR-ready)
- 📷 Scan via kamera HP/laptop atau upload foto
- 🤖 Deteksi bulatan otomatis pakai OpenCV.js (OMR)
- ✏️ Review & koreksi manual sebelum penilaian
- 🧮 Penilaian otomatis dengan bobot sesuai kunci (total 100)
- 💾 Export hasil ke CSV
- 🧪 Mode demo untuk uji tanpa printer

## Cara Deploy ke GitHub Pages
1. Buat repo baru di GitHub (mis. `pancasila-grader`)
2. Upload semua file (termasuk `.nojekyll`)
3. Masuk ke **Settings → Pages**
4. Source: **Deploy from a branch** → Branch: `main` / `root`
5. Tunggu 1–2 menit, akses di `https://<username>.github.io/pancasila-grader/`

## Cara Pakai
1. Buka tab **Cetak Lembar** → klik **Tampilkan & Cetak Lembar** → print (A4 portrait, skala 100%).
2. Siswa menghitamkan bulatan dengan pensil 2B.
3. Foto lembar jawaban (pastikan 4 kotak hitam di pojok terlihat).
4. Tab **Scan & Nilai** → upload / kamera → **Proses OMR**.
5. Koreksi jawaban → isi isian singkat 31–35 → **Hitung Nilai**.
6. Lihat hasil di tab **Hasil**, unduh CSV bila perlu.

## Bobot Penilaian
| Bagian | Jumlah Soal | Poin/Soal | Maks |
|---|---|---|---|
| I. Pilihan Ganda | 20 | 2 | 40 |
| II. PG Kompleks | 5 | 4 | 20 |
| III. Menjodohkan | 5 | 3 | 15 |
| IV. Isian Singkat | 5 | 5 | 25 |
| **Total** | **35** | | **100** |

## Teknologi
- HTML + CSS + Vanilla JS
- [OpenCV.js 4.9](https://docs.opencv.org/4.9.0/opencv.js) (CDN) — OMR
- 100% client-side, tidak butuh backend

## Catatan
- Untuk hasil OMR optimal: cahaya cukup, tidak ada bayangan, seluruh lembar masuk frame.
- Bagian IV (isian singkat) diisi manual karena tulisan tangan sulit di-OCR dengan akurat.
- Mode demo mengisi bulatan dengan kunci jawaban untuk validasi pipeline OMR.

## 🆕 Mode "Periksa Lembar Soal" (Jawaban di Lembar Soal)

Fitur ini memeriksa jawaban siswa yang **ditulis langsung di lembar soal** (bukan di lembar jawaban terpisah).

### Alur
1. Tab **Periksa Lembar Soal** → foto/upload halaman soal.
2. Klik **Deteksi OCR** → tunggu proses (30–60 detik pertama kali; model Tesseract ~15 MB diunduh).
3. Sistem mendeteksi jawaban dengan mencari huruf/angka di sekitar nomor soal.
4. Setiap jawaban ditandai warna: 🟢 tinggi / 🟡 sedang / 🔴 rendah.
5. Guru **memverifikasi & mengoreksi** pada form review.
6. Isi manual Bagian IV (31–35).
7. Klik **Hitung Nilai** → hasil ditampilkan seperti mode OMR.

### Batasan
- **Tulisan tangan** tidak 100% akurat di-OCR. Selalu verifikasi manual.
- Isian singkat (31–35) **wajib manual** (kata sulit di-OCR dengan akurat).
- Akurasi terbaik bila: tulisan jelas, kontras tinggi, 1 halaman per foto.
- Untuk hasil paling akurat, gunakan **Mode OMR** dengan lembar jawaban terpisah.

### Kapan pakai mode mana?
| Kondisi | Gunakan |
|---|---|
| Ada waktu cetak & siswa bisa pakai lembar jawaban khusus | **Mode OMR** (akurasi ~95%+) |
| Jawaban siswa sudah terlanjur ditulis di lembar soal | **Mode Periksa Lembar Soal** (akurasi ~50–70%, wajib koreksi) |
