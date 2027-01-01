/**
 * Words for Lupa Input Nilai (Phase 18): the score reminder banner, the
 * Konsol home's inbox rows, the session end's list and Alihkan Penilaian.
 * Groups come in already named ("Kelompok 4 dan 5").
 */
import { dict } from "../../lib/app";

export const N = dict({
    id: {
        region: "Pengingat nilai",
        and: "dan",
        jumlah: (n: number) => `${n} kelompok`,
        // Banner heads
        akhirH: (n: number) => `Sesi selesai. ${n} kelompokmu belum selesai dinilai`,
        akhirB: "Batasnya hari ini 23:59. Setelah itu SeeLabs butuh Token Khusus dari Laboran.",
        ingatH: (jam: string, n: number) => `Pengingat ${jam}: ${n} kelompok belum masuk SeeLabs`,
        sisa: (h: number, m: number) =>
            `Sisa ${h ? `${h} jam ` : ""}${m} menit sampai 23:59. Setelah itu SeeLabs butuh Token Khusus.`,
        antreH: (g: string) => `Robot SeeLabs masih antre untuk ${g}`,
        antreB: "Sudah lewat 23:00, jadi robot mungkin tidak sempat sebelum 23:59. Cek statusnya di Tabel Nilai.",
        gagalH: (g: string) => `Robot SeeLabs gagal untuk ${g}`,
        gagalDitolak: "Kata sandi SeeLabs-mu ditolak. Perbarui di Akun, lalu robot mencoba lagi.",
        gagalToken: "SeeLabs minta Token Khusus. Masukkan di Tabel Nilai, lalu robot mencoba lagi.",
        gagalLain: "Robot belum berhasil menyimpan. Coba lagi dari Tabel Nilai.",
        akunH: (g: string) => `${g} butuh akun SeeLabs Asisten lain`,
        akunB: "Satu akun SeeLabs hanya bisa dipakai di dua sesi sehari. Pilih akun sebelum Kirim Nilai; unitnya tetap milikmu.",
        pjH: (n: number) => `Sebagai PJ, ${n} kelompok sesi ini belum selesai`,
        pjB: (pegang: string) =>
            `Dipegang ${pegang}. Kalau pemegangnya tidak bisa menyelesaikan, alihkan penilaiannya dari Tabel Nilai.`,
        lewatH: (g: string) => `Lupa Input Nilai: ${g}`,
        menyusulH: (g: string) => `Nilai ${g} sudah masuk SeeLabs`,
        menyusulB: (kapan: string) =>
            `Diinput menyusul ${kapan}. Catatan Lupa Input Nilai tetap ada, dengan waktu susulannya.`,
        lewatB: "Lewat 23:59, jadi tercatat. Minta Token Khusus ke Laboran, ketik di sini, dan robot memasukkannya.",
        lewatKirimB:
            "Lewat 23:59, jadi tercatat. Kirim Nilai dulu dari Tabel Nilai; kalau SeeLabs lalu minta Token Khusus, minta ke Laboran.",
        // Buttons
        selesai: "Selesaikan Nilai",
        tabel: "Buka Tabel Nilai",
        akun: "Pilih Akun SeeLabs",
        token: "Masukkan Token Khusus",
        sandi: "Perbarui Kata Sandi",
        // Konsol home rows
        pjLine: (m: string, when: string, g: string, pegang: string) =>
            `${m} · ${when} · ${g} belum selesai, dipegang ${pegang}. Kamu PJ sesi ini.`,
        kurangKirim: "Kirim Nilai",
        kurangSeelabs: "tersimpan di SeeLabs",
        menyusul: "Diinput Menyusul",
        // Session end
        akhiriOk: "Semua kelompokmu sudah dikirim dengan Kirim Nilai",
        akhiriJudul: (n: number) => `${n} kelompokmu belum dikirim dengan Kirim Nilai`,
        akhiriBelum:
            "Sesi tetap bisa diakhiri. Pengingat menyusul sampai 23:59, dan setelah itu tercatat sebagai Lupa Input Nilai.",
        // Alihkan Penilaian
        alihkan: "Alihkan Penilaian",
    },
    en: {
        region: "Score reminder",
        and: "and",
        jumlah: (n: number) => `${n} ${n === 1 ? "group" : "groups"}`,
        akhirH: (n: number) => `The session ended. ${n} of your groups ${n === 1 ? "isn't" : "aren't"} done`,
        akhirB: "The limit is 23:59 today. After that SeeLabs needs a Token Khusus from the Laboran.",
        ingatH: (jam: string, n: number) =>
            `${jam} reminder: ${n} ${n === 1 ? "group isn't" : "groups aren't"} in SeeLabs`,
        sisa: (h: number, m: number) =>
            `${h ? `${h} ${h === 1 ? "hour" : "hours"} ` : ""}${m} minutes left until 23:59. After that SeeLabs needs a Token Khusus.`,
        antreH: (g: string) => `The SeeLabs robot is still queued for ${g}`,
        antreB: "It is past 23:00, so the robot may not make it before 23:59. Check its status in the Score Table.",
        gagalH: (g: string) => `The SeeLabs robot failed for ${g}`,
        gagalDitolak: "SeeLabs refused your password. Update it in Account and the robot tries again.",
        gagalToken: "SeeLabs wants a Token Khusus. Enter it in the Score Table and the robot tries again.",
        gagalLain: "The robot could not save yet. Try again from the Score Table.",
        akunH: (g: string) => `${g} needs another Asisten's SeeLabs account`,
        akunB: "One SeeLabs account can only be used in two sessions a day. Pick an account before Kirim Nilai; the unit stays yours.",
        pjH: (n: number) =>
            `As PJ, ${n} ${n === 1 ? "group" : "groups"} of this session ${n === 1 ? "isn't" : "aren't"} done`,
        pjB: (pegang: string) =>
            `Held by ${pegang}. If the holder can't finish, move the scoring over from the Score Table.`,
        lewatH: (g: string) => `Lupa Input Nilai: ${g}`,
        menyusulH: (g: string) => `The ${g} scores are in SeeLabs`,
        menyusulB: (kapan: string) => `Put in late at ${kapan}. The Lupa Input Nilai record stays, with the late time.`,
        lewatB: "Past 23:59, so it's recorded. Ask the Laboran for a Token Khusus, type it here, and the robot puts it in.",
        lewatKirimB:
            "Past 23:59, so it's recorded. Send the scores with Kirim Nilai from the Score Table first; if SeeLabs then asks for a Token Khusus, ask the Laboran.",
        selesai: "Finish the Scores",
        tabel: "Open the Score Table",
        akun: "Pick a SeeLabs Account",
        token: "Enter a Token Khusus",
        sandi: "Update the Password",
        pjLine: (m: string, when: string, g: string, pegang: string) =>
            `${m} · ${when} · ${g} not done, held by ${pegang}. You are this session's PJ.`,
        kurangKirim: "Kirim Nilai",
        kurangSeelabs: "the SeeLabs save",
        menyusul: "Put In Late",
        akhiriOk: "All your groups were sent with Kirim Nilai",
        akhiriJudul: (n: number) => `${n} of your groups ${n === 1 ? "hasn't" : "haven't"} been sent with Kirim Nilai`,
        akhiriBelum:
            "You can still end the session. Reminders follow until 23:59, and after that it is recorded as Lupa Input Nilai.",
        alihkan: "Move the Scoring",
    },
});
