# Skyline Run — strategi

Game flight arcade 3D ringan (canvas 2D pseudo-3D, tanpa library, tanpa network).
Pemain lepas landas dari runway, lalu terbang menembus 6 cincin emas di atas
lembah yang dikenali: ladang, sungai berliku, jalan raya, kota kecil, dan
pegunungan di kejauhan.

## Loop inti

- Lepas landas dari runway (throttle otomatis 70% saat mulai).
- Terbang dengan pitch (↑↓), belok dengan bank (←→), throttle W/S, mouse drag
  sebagai alternatif. Stall di bawah kecepatan rendah, tabrakan dengan tanah
  mengakhiri run.
- Tiap cincin yang ditembus +100 skor; 6/6 cincin = misi selesai + bonus waktu.
- Batas arena lunak: peringatan + belok otomatis kembali ke area kursus.

## Yang dinilai juri (dari deskripsi lomba)

- Chase view di belakang pesawat di atas terrain yang dikenali: ada.
- Pesawat dalam frame dengan instrumen menyala: HUD ALT/SPD/HDG/THR + skor.
- Runway atau target ring di depan: runway di shot awal, ring di shot tengah.
- HUD menampilkan altitude, speed, heading: ketiganya live di HUD.
- Orisinal dan lengkap: judul, cara main, jeda, kalah, menang, restart, suara
  synth WebAudio, semua aset lokal.

## Batas teknis

- game/ statis, ES modules relatif, tanpa http/https di mana pun.
- 4 screenshot 1280x720 dari render kode sendiri (?shot= deterministik).
- main.ts menyalin game/ + screenshots/ dan menulis dossier.json via vendor.
