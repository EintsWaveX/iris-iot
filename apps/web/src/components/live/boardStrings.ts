/** The boards' card and the upload sheet (page 05, mockup 05-live). What an upload can fail with is in uploadStrings.ts. */
import { dict } from "../../lib/app";
import type { UploadProgress } from "../../lib/upload-flow";

export const PP = dict({
    id: {
        allOn: "Semua tersambung",
        uploading: (nama: string) => `Mengunggah ke ${nama}`,
        failed: "Unggah gagal",
        noBrowser: "Tidak bisa di peramban ini",
        howSub: "Sekali per papan, di laptop yang tercolok.",
        gotIt: "Mengerti",
        on: "Tersambung · 115200 baud",
        synced: "waktu PC tersinkron",
        waitTime: "menunggu waktu PC",
        busy: (m: number) =>
            m === 3
                ? "Port sedang dipakai aplikasi lain. Tutup Thonny atau VS Code dulu (Thonny: Run › Disconnect), lalu tekan Hubungkan."
                : "Port sedang dipakai aplikasi lain. Tutup Serial Monitor di Arduino IDE dulu, lalu tekan Hubungkan.",
        run: (s: UploadProgress) =>
            `Mengunggah · ${s.stage === "building" ? (s.pos ? `antre, giliran ke-${s.pos}` : "membangun kode") : s.stage === "downloading" ? "mengunduh hasil bangunan" : s.phase === "erase" ? "menghapus isi papan" : `menulis ke papan ${s.percent ?? 0}%`}`,
        failRow: "Gagal mengunggah.",
        seeRun: "Lihat Proses",
        seeFail: "Lihat dan Coba Lagi",
        sendTime: "Kirim Waktu PC",
        restart: "Mulai Ulang Papan",
        restarted: (m: number, jam: string) => `Dimulai ulang ${jam}.${m === 3 ? " main.py berjalan lagi." : ""}`,
        disconnect: "Putuskan",
        mine: "Hubungkan ke Laptopku",
        mineHow:
            "Colok papan ke laptopmu dengan kabel USB data dan tutup Thonny, VS Code atau Arduino IDE. Unggah menulis kode jurnal yang benar; tercatat atas namamu.",
        title: (nama: string) => `Unggah ke ${nama}`,
        sub: "Kode jurnal yang sudah benar dibangun di PC Server dan ditulis ke papan lewat kabel USB sebagai pemasangan baru: isi lama papan dihapus lebih dulu. Tidak ada yang perlu dipasang di laptopmu.",
        subPico:
            "Kode jurnal yang sudah benar ditulis ke papan lewat kabel USB sebagai main.py: isi lama papan dihapus lebih dulu, pustakanya tetap. Tidak ada yang perlu dipasang di laptopmu.",
        forGroup: (k: string) => `Kode ini untuk ${k}.`,
        show: "Tampilkan kata sandi",
        hide: "Sembunyikan kata sandi",
        writePico: (n: number) => `Menghapus isi lama, lalu menulis main.py ${n}%`,
        logged: "Tercatat atas namamu.",
        goesOn: "Boleh ditutup: penulisan jalan terus. Jangan cabut kabelnya.",
        doneNote: (nama: string) => `${nama} menjalankan kode jurnal.`,
        change: "Ubah Pengaturan",
        practice: "Latihan: tidak ada yang disimpan ke sesi mana pun.",
        noteOwn: "Langsung dari papan di laptopmu, 115200 baud.",
        noteLost: (nama: string) => `${nama} terputus. Hubungkan lagi di Sambungkan Papan.`,
        noteNone: "Belum ada papan tersambung.",
        noteNoBrowser: "Baris papan butuh Chrome atau Edge.",
        noteSim: "Angka contoh, sampai data asli kelompok ini masuk.",
        noteView: "Cermin dari laptop kelompok.",
        sim: "Simulasi",
        none: "Papan belum tersambung",
        noneHow: "Tekan Hubungkan di Sambungkan Papan. Baris muncul di sini begitu papan mengirim.",
        noBrowserTitle: "Peramban ini tidak bisa membaca papan",
        noBrowserHow:
            "Buka halaman ini di Chrome atau Edge di laptop yang tercolok papan. Nilai dan jurnalmu tidak terpengaruh.",
        layers: "Lapisan",
        layersSub: "Pesan yang sama, dibuka lapis demi lapis.",
    },
    en: {
        allOn: "All connected",
        uploading: (nama: string) => `Uploading to ${nama}`,
        failed: "Upload failed",
        noBrowser: "Not in this browser",
        howSub: "Once per board, on the laptop it is plugged into.",
        gotIt: "Got it",
        on: "Connected · 115200 baud",
        synced: "PC time synced",
        waitTime: "waiting for the PC's time",
        busy: (m: number) =>
            m === 3
                ? "Another app is using the port. Close Thonny or VS Code first (Thonny: Run › Disconnect), then press Connect."
                : "Another app is using the port. Close the Serial Monitor in Arduino IDE first, then press Connect.",
        run: (s: UploadProgress) =>
            `Uploading · ${s.stage === "building" ? (s.pos ? `number ${s.pos} in line` : "building the code") : s.stage === "downloading" ? "downloading the build" : s.phase === "erase" ? "erasing the board" : `writing to the board ${s.percent ?? 0}%`}`,
        failRow: "The upload failed.",
        seeRun: "Show Progress",
        seeFail: "See Why and Try Again",
        sendTime: "Send PC Time",
        restart: "Restart Board",
        restarted: (m: number, jam: string) => `Restarted ${jam}.${m === 3 ? " main.py is running again." : ""}`,
        disconnect: "Disconnect",
        mine: "Connect to My Laptop",
        mineHow:
            "Plug the board into your laptop with a USB data cable and close Thonny, VS Code or Arduino IDE. Upload writes the correct journal code; it is logged under your name.",
        title: (nama: string) => `Upload to ${nama}`,
        sub: "The journal's correct code is built on the PC Server and written to the board over USB as a fresh install: whatever was on the board is erased first. Nothing to install on your laptop.",
        subPico:
            "The journal's correct code is written to the board over USB as main.py: whatever was on the board is erased first, its libraries stay. Nothing to install on your laptop.",
        forGroup: (k: string) => `This code is for ${k}.`,
        show: "Show the password",
        hide: "Hide the password",
        writePico: (n: number) => `Erasing the old files, then writing main.py ${n}%`,
        logged: "Logged under your name.",
        goesOn: "You can close this: the write goes on. Keep the cable in.",
        doneNote: (nama: string) => `${nama} runs the journal's code.`,
        change: "Change Settings",
        practice: "Practice: nothing is saved to any session.",
        noteOwn: "Straight from the boards on your laptop, 115200 baud.",
        noteLost: (nama: string) => `${nama} was disconnected. Connect it again under Connect Your Boards.`,
        noteNone: "No board connected yet.",
        noteNoBrowser: "Board lines need Chrome or Edge.",
        noteSim: "Example numbers, until this group's real data arrives.",
        noteView: "Mirrored from the group's laptop.",
        sim: "Simulation",
        none: "No board connected yet",
        noneHow: "Press Connect under Connect Your Boards. Lines show up here as soon as a board sends.",
        noBrowserTitle: "This browser cannot read boards",
        noBrowserHow:
            "Open this page in Chrome or Edge on the laptop the boards are plugged into. Your scores and journal are not affected.",
        layers: "Layers",
        layersSub: "The same messages, opened layer by layer.",
    },
});
