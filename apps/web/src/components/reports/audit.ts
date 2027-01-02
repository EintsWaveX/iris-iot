/**
 * Reports › Audit as sentences:
 * "<b>Full Name (CODE)</b> started a Module 3 session". Each audit action
 * gets an icon, its tab and the words after the actor's name, in three
 * languages. Unknown actions still read as a plain line.
 */
import type { Icon } from "@phosphor-icons/react";
import {
    ArrowCounterClockwiseIcon,
    ArrowsClockwiseIcon,
    CheckCircleIcon,
    ClockIcon,
    FlagCheckeredIcon,
    ChalkboardTeacherIcon,
    BankIcon,
    BroadcastIcon,
    CalendarBlankIcon,
    CalendarDotsIcon,
    ChatTextIcon,
    CoinsIcon,
    FileTextIcon,
    HandCoinsIcon,
    HandHeartIcon,
    HandshakeIcon,
    HardDrivesIcon,
    KeyIcon,
    ListChecksIcon,
    LockKeyIcon,
    MegaphoneIcon,
    MonitorIcon,
    NotePencilIcon,
    PaperPlaneTiltIcon,
    PencilSimpleIcon,
    PlayIcon,
    ShieldStarIcon,
    SlidersHorizontalIcon,
    StopIcon,
    TerminalWindowIcon,
    TrashIcon,
    LockKeyOpenIcon,
    UserMinusIcon,
    UserPlusIcon,
    UserSwitchIcon,
    UsersThreeIcon,
    WarningIcon,
    XCircleIcon,
} from "@phosphor-icons/react";
import { tanggalPanjang } from "../../lib/app";
import { jenisAudit, type JenisAudit } from "../../lib/reports/audit-types";
import { rupiah } from "../../lib/team/payments";
import { hariLabel, kelompokLabel, modulLabel } from "../../lib/labels";
import type { Lang } from "../../lib/language";
import { simpleSentence } from "./audit-sentences";

export interface AuditRow {
    id: number;
    pada: string;
    aktorNim: string;
    aksi: string;
    detail: string | null;
}

export interface AuditKonteks {
    sesi: { id: number; tanggal: string; slot: number | null; modul: number; kelompokDari: number }[];
    kelompok: { id: number; nomor: number }[];
    jadwal: { id: number; hari: number; slot: number }[];
    server: { id: number; nama: string; kode: string }[];
}

interface Kalimat {
    icon: Icon;
    teks: string;
    jenis: JenisAudit | "lain";
    danger?: boolean;
    /** Konsol PC: the terminal record, shown on request. */
    transkrip?: string;
}

type D = Record<string, unknown>;
export interface Bantu {
    lang: Lang;
    who: (nim: unknown) => string;
    sesi: (id: unknown) => string;
    grup: (d: D) => string;
    slot: (jadwalId: unknown, tanggal?: unknown) => string;
    server: (id: unknown) => string;
}

const W = {
    id: {
        sesiMulai: (m: string, s: string) => `memulai sesi ${m}${s}`,
        sesiAkhiri: (s: string) => `mengakhiri sesi ${s}`,
        sesiBatal: (s: string) => `membatalkan sesi ${s}`,
        sesiLanjut: (s: string) => `melanjutkan sesi ${s}`,
        sesiDurasi: (s: string, a: unknown, b: unknown) => `mengubah lama sesi ${s} dari ${a} jadi ${b} menit`,
        siarkan: (p: string) => (p ? `mengirim pengumuman: "${p}"` : "menghapus pengumuman"),
        pasangan: (g: string, ke: string, dari: string, al: string) =>
            `memasangkan ${ke} dengan ${g}${dari ? ` (sebelumnya ${dari})` : ""}${al ? `. Alasan: ${al}` : ""}`,
        ambilAlih: (g: string) => `mengambil alih ${g}`,
        bantuan: (g: string) => `menjawab angkat tangan ${g}`,
        tpNilai: (n: unknown, m: unknown, no: unknown) => `menilai TP Modul ${m} nomor ${no} untuk ${n}`,
        tpTanda: (n: unknown, m: unknown, on: boolean) =>
            on
                ? `menandai ${n} tidak mengumpulkan TP Modul ${m}`
                : `membatalkan tanda tidak mengumpulkan TP Modul ${m} untuk ${n}`,
        tpTelat: (n: unknown, m: unknown, on: boolean) =>
            on ? `menerima TP Modul ${m} ${n} yang terlambat` : `menolak TP Modul ${m} ${n} yang terlambat`,
        tpPegang: (g: string, m: unknown, s: string) => `memegang ${g} untuk TP Modul ${m} sebagai Sukarela di ${s}`,
        tpJendela: (m: unknown) => `mengubah jendela TP Modul ${m}`,
        tpPaket: (m: unknown) => `menyimpan soal TP Modul ${m}`,
        tpKabar: (j: unknown) => `mengumumkan "${j}" ke Praktikan`,
        tpKabarHapus: (j: unknown) => `menghapus pengumuman "${j}"`,
        tpKabarOto: "mengubah pengumuman TP otomatis",
        tpPilih: (m: unknown) => `mengacak ulang soal akhir TP Modul ${m}`,
        tpBawaan: (m: unknown) => `mengembalikan soal TP Modul ${m} ke bawaan`,
        tpLms: (a: unknown) => (a === "putus" ? "memutuskan LMS" : "menyambungkan LMS"),
        tpSinkron: "menyinkronkan TP dari LMS",
        nilai: (n: unknown, k: unknown, s: string) => `mengisi nilai ${k} untuk ${n} di ${s}`,
        nilaiSeelabs: (n: unknown, k: unknown, s: string) => `menyalin nilai ${k} ${n} di ${s} dari SeeLabs`,
        seelabsBaca: (sama: number, beda: number) => `membaca SeeLabs: ${sama} kelompok sama, ${beda} perlu dicek`,
        absen: (n: unknown, on: boolean, s: string) =>
            on ? `menandai ${n} Tidak Hadir di ${s}` : `membatalkan Tidak Hadir ${n} di ${s}`,
        seelabsAkun: (g: string, a: string) =>
            a ? `memakai akun SeeLabs ${a} untuk ${g}` : `melepas akun SeeLabs pinjaman untuk ${g}`,
        seelabsManual: (g: string, a: string, on: boolean) =>
            on
                ? `menandai ${g} sudah diinput sendiri di SeeLabs${a ? ` lewat akun ${a}` : ""}`
                : `membatalkan tanda input sendiri untuk ${g}`,
        seelabsSimpan: (g: string) => `menandai nilai ${g} sudah disimpan di SeeLabs`,
        seelabsBelum: (g: string) => `menandai nilai ${g} belum disimpan di SeeLabs`,
        transfer: (j: string, rp: string, who: string, p: unknown) =>
            `menandai ${j === "balik" ? "transfer balik" : "transfer kotor"} ${rp} ${j === "balik" ? "dari" : "ke"} ${who} (${p}) sudah dibayar`,
        transferBatal: (who: string) => `membatalkan tanda transfer untuk ${who}`,
        tarifUnit: (r: string, i: string) => `mengatur tarif per kelompok: Reguler ${r}, Internasional ${i}`,
        kasTarif: (p: unknown, mulai: string) => `mengatur uang kas jadi ${p}% mulai ${mulai}`,
        kasExc: (who: string, p: unknown) => `memberi ${who} pengecualian uang kas ${p}%`,
        kasExcHapus: (who: string) => `menghapus pengecualian uang kas ${who}`,
        timTambah: (who: string) => `menambahkan ${who} ke Tim`,
        timHapus: (who: string) => `menghapus ${who} dari Tim`,
        timUbah: (who: string) => `mengubah data ${who}`,
        pnAlumni: (who: string) => `menjadikan ${who} alumni`,
        pnAsisten: (who: string, kode: unknown) => `membuat akun Asisten ${who} (${kode})`,
        pnKembali: (who: string) => `mengaktifkan lagi akun Asisten ${who}`,
        pnAktif: (n: unknown, alumni: unknown) => `mengaktifkan ${n} akun Asisten, ${alumni ?? 0} menjadi alumni`,
        pnBatal: "membatalkan pembuatan akun Asisten",
        pnKonfirmasi: (n: unknown) => `mengonfirmasi daftar Penerimaan, ${n} diterima`,
        kodePilih: (kode: unknown) => `memilih kode asisten ${kode}`,
        hak: (who: string) => `mengubah hak akses ${who} (pengecualian Admin)`,
        serah: (st: string, kat: string, a: string, b: string) =>
            ({
                menunggu: `meminta serah terima ${kat} dari ${a} ke ${b}`,
                diterima: `menerima serah terima ${kat} dari ${a} ke ${b}`,
                ditolak: `menolak serah terima ${kat} dari ${a} ke ${b}`,
                dibatalkan: `membatalkan serah terima ${kat} dari ${a} ke ${b}`,
            })[st] ?? `serah terima ${kat}: ${a} ke ${b}`,
        bantu: (s: string) => `menawarkan bantuan (Saya Bantu) di ${s}`,
        minta: (who: string, s: string) => `meminta ${who} menggantikan di ${s}`,
        jawab: (ok: boolean) => (ok ? "menerima permintaan menggantikan" : "menolak permintaan menggantikan"),
        konfirmasi: (ok: boolean) => (ok ? "menerima tawaran bantuan" : "menolak tawaran bantuan"),
        penugasanBatal: "membatalkan permintaan atau tawaran penugasan",
        izin: (who: string, s: string) => `mengumumkan izin ${who} di ${s} dan mencari pengganti`,
        jadwalUbah: (s: string) => `mengubah slot ${s} di Jadwal`,
        jadwalPindah: (a: string, b: string) => `memindahkan slot ${a} ke ${b}`,
        jadwalImpor: (n: unknown) => `mengimpor jadwal (${n} slot)`,
        jadwalPengaturan: "mengubah pengaturan jendela mulai di Jadwal",
        jadwalJendela: (s: string, m: unknown) => `mengatur jendela mulai ${s} jadi ${m} menit`,
        rosterSlot: (s: string, n: unknown) => `menyimpan roster ${s} (${n} praktikan)`,
        rosterSusulan: (n: unknown) => `menyimpan roster susulan (${n} praktikan)`,
        rosterSet: "mengganti roster lama",
        praktikanTambah: (n: unknown) => `menambahkan ${n} praktikan`,
        sesiModul: (a: unknown, b: unknown) => `Mengganti modul sesi berjalan dari Modul ${a} ke Modul ${b}`,
        sesiKelas: (a: unknown, b: unknown) => `Mengubah jenis kelas sesi berjalan dari ${a} ke ${b}`,
        panggilDev: (c: unknown) => `Memanggil DEV${c ? `: ${c}` : ""}`,
        panggilDevDatang: "Menjawab panggilan DEV: datang",
        panggilDevBatal: "Membatalkan panggilan DEV",
        kodeBuka: (nim: unknown) => `Membuka kunci kode sesi ${nim}`,
        kodeLain: (nama: unknown, s: string) =>
            `${nama} memasukkan Kode Sesi yang benar untuk ${s}, padahal bukan sesinya`,
        praktikanTambahSesi: (nim: unknown, k: unknown) => `memasukkan ${nim} ke Kelompok ${k} di sesi berjalan`,
        praktikumFinal: "menyelesaikan praktikum semester ini (riwayat keempat modul terbuka)",
        praktikumFinalBatal: "membatalkan penyelesaian praktikum",
        susulanDraf: (t: string) => `membuat draf susulan ${t}`,
        susulanBatal: (s: string) => `membatalkan draf susulan ${s}`,
        susulanPulih: (s: string) => `mengurungkan pembatalan draf susulan ${s}`,
        modulAkses: (m: string) => (m ? `membuka akses ${m}` : "menutup semua akses modul"),
        totNyala: "menyalakan Mode TOT; roster asli disimpan",
        totHapus: (n: unknown) => `menghapus riwayat TOT (${n} sesi)`,
        totMati: "mematikan Mode TOT; roster asli dikembalikan",
        totAtur: (d: unknown, n: unknown) => `mengatur peserta TOT: ${d}, ${n} per kelompok`,
        totKeluar: (nim: unknown) => (nim === "semua" ? "mengeluarkan semua akun TOT" : `mengeluarkan akun TOT ${nim}`),
        totReset: (n: unknown) => `mengosongkan jawaban Kelompok ${n} di sesi TOT`,
        tot: " (TOT)",
        paksa: (a: string) => `, dimulai tetap walau lab belum siap. Alasan: ${a}`,
        galatServer: (r: string, p: string) => `mencatat galat server${r ? ` di ${r}` : ""}: ${p}`,
        galatKlien: (h: string, p: string) => `mencatat galat di halaman ${h || "?"}: ${p}`,
        unggah: (m: string, ok: boolean, kode: string, via: string, sistem: string, usb: string) =>
            `mengunggah kode Modul ${m} ke papan dari browser: ${ok ? "berhasil" : `gagal (${kode || "?"})`}, cara masuk ${via || "?"}, ${sistem || "?"}${usb ? `, USB ${usb}` : ""}`,
        brief: (m: string, b: string) => `mengubah Ringkasan ${m} (${b})`,
        presentasi: "mengubah slide presentasi",
        profil: "mengubah Profil Lab di Beranda",
        skema: (m: string) => `mengubah skema rangkaian ${m}`,
        pin: (m: string) => `mengubah tabel pin ${m}`,
        pinReset: (m: string) => `mengembalikan tabel pin ${m} ke bawaan`,
        serverDaftar: (s: string) => `mendaftarkan server ${s}`,
        serverUbah: (s: string) => `mengubah pengaturan ${s}`,
        serverBatas: "mengubah batas peringatan PC Server",
        serverHapus: (s: string) => `menghapus server ${s}`,
        serverToken: (s: string) => `membuat token pendaftaran baru untuk ${s}`,
        perintah: (a: unknown, s: string) => `mengirim perintah ${a} ke ${s}`,
        perintahUlang: "mengulang sebuah perintah server",
        perintahBatal: "membatalkan sebuah perintah server",
        perintahHapus: (s: string) => `membersihkan log perintah ${s}`,
        riwayatHapus: (s: string) => `membersihkan riwayat ${s}`,
        kelompokSet: (g: string, on: boolean) => `${on ? "mengaktifkan" : "menonaktifkan"} ${g}`,
        kelompokCatatan: (g: string) => `menulis catatan untuk ${g}`,
        kejadianTambah: (s: string) => `menambah kejadian di ${s}`,
        kejadianUbah: (s: string) => `mengubah kejadian di ${s}`,
        kejadianHapus: (s: string) => `menghapus kejadian di ${s}`,
        kejadianPulih: (s: string) => `mengembalikan kejadian di ${s}`,
        catatanSesi: (s: string) => `menulis laporan sesi ${s}`,
        laporanKirim: (j: unknown) => `mengirim laporan "${j}"`,
        laporanStatus: (j: unknown, st: string) => `menandai laporan "${j}" ${st}`,
        sandiAtur: "mengatur kata sandinya",
        sandiGanti: "mengganti kata sandinya",
        sandiReset: (who: string) => `mereset kata sandi ${who}`,
        otomatisMulai: ", otomatis oleh IRIS",
        hadirMasuk: (s: string, jam: string) => `mencatat dirinya hadir mengajar di ${s}${jam ? ` pukul ${jam}` : ""}`,
        hadirBatal: (s: string) => `membatalkan catatan hadirnya di ${s}`,
        hadirGeser: (s: string, dari: unknown, ke: unknown, al: string) =>
            `menggeser jam sesi ${s} dari ${dari} ke ${ke}${al ? `. Alasan: ${al}` : ""}`,
        hadirIzin: (who: string, s: string) => `menandai ${who} Izin di ${s}`,
        hadirStatus: (who: string, s: string, st: string, al: string) =>
            `mengubah status hadir ${who} di ${s} jadi ${st}${al ? `. Alasan: ${al}` : ""}`,
        hadirTandai: (who: string, s: string) => `menandai ${who} hadir di ${s}`,
        potonganTarif: (rp: string, maks: unknown, mulai: string) =>
            `mengatur potongan telat ${rp} per menit, paling banyak ${maks} menit, mulai ${mulai}`,
        otomatisTolak: (s: string, sebab: string) => `tidak bisa memulai ${s} otomatis: ${sebab}`,
        sebab: {
            mode_tot: "Mode TOT sedang aktif",
            modul: "modulnya masih ditutup",
            lain: "alasan lain",
        },
        stHadir: {
            ikut: "mengikuti jam",
            tepat: "Tepat Waktu",
            telat: "Telat",
            mm: "Mangkir Mengajar",
            mangkir: "Mangkir",
            izin: "Izin",
        } as Record<string, string>,
        stMenit: (m: unknown) => ` ${m} Menit`,
        konsol: "memakai Konsol PC Server",
        perburuan: (mulai: boolean) => (mulai ? "memulai perburuan Modul 4" : "menyelesaikan perburuan Modul 4"),
        konsolTarget: (t: unknown) =>
            t === "terminal" ? "terminal (SSH)" : t === ":0" ? "layar PC Server (HDMI)" : "desktop virtual",
        konsolMinta: (x: string, srv: string, pk: string, why: unknown, langsung: boolean) =>
            `${langsung ? "membuka tanpa persetujuan" : "meminta"} Konsol PC Server ${x} di ${srv} (${pk}): ${why}`,
        konsolPaksa: (pk: string, why: unknown) => `memaksa ${pk} saat sesi berjalan: ${why}`,
        konsolSetujui: (pk: string) => `menyetujui ${pk}`,
        konsolTolak: (pk: string, why: string) => `menolak ${pk}${why ? `: ${why}` : ""}`,
        konsolBatal: (pk: string) => `membatalkan permintaan ${pk}`,
        konsolBuka: (pk: string, x: string) => `membuka ${pk} (${x})`,
        konsolAkhiri: (pk: string) => `menutup ${pk}`,
        konsolPutus: (pk: string, why: unknown) => `memutus ${pk}: ${why}`,
        konsolSelesai: (pk: string, data: string) => `${pk} selesai, ${data} lewat`,
        konsolOke: (pk: string) => `sudah melihat ${pk}`,
        konsolTanya: (pk: string, q: unknown) => `bertanya soal ${pk}: ${q}`,
        konsolGabung: (pk: string) => `ikut masuk ke ${pk}`,
        konsolMintaGabung: (pk: string, why: unknown) => `minta ikut masuk ke ${pk}: ${why}`,
        konsolGabungJawab: (pk: string, who: string, ok: boolean) =>
            `${ok ? "mengizinkan" : "menolak"} ${who} masuk ke ${pk}`,
        konsolKendali: (pk: string, who: string) => `memberi kendali ${pk} ke ${who}`,
        statusProses: "diproses",
        statusSelesai: "selesai",
        lain: (a: string) => a.replace(/_/g, " "),
    },
    en: {
        sesiMulai: (m: string, s: string) => `started a ${m} session${s}`,
        sesiAkhiri: (s: string) => `ended the ${s} session`,
        sesiBatal: (s: string) => `cancelled the ${s} session`,
        sesiLanjut: (s: string) => `resumed the ${s} session`,
        sesiDurasi: (s: string, a: unknown, b: unknown) => `changed the ${s} session from ${a} to ${b} minutes`,
        siarkan: (p: string) => (p ? `sent an announcement: "${p}"` : "cleared the announcement"),
        pasangan: (g: string, ke: string, dari: string, al: string) =>
            `paired ${ke} with ${g}${dari ? ` (was ${dari})` : ""}${al ? `. Reason: ${al}` : ""}`,
        ambilAlih: (g: string) => `took over ${g}`,
        bantuan: (g: string) => `answered ${g}'s raised hand`,
        tpNilai: (n: unknown, m: unknown, no: unknown) => `scored TP Module ${m} number ${no} for ${n}`,
        tpTanda: (n: unknown, m: unknown, on: boolean) =>
            on
                ? `marked ${n} as not submitting TP Module ${m}`
                : `took back the no submission mark on TP Module ${m} for ${n}`,
        tpTelat: (n: unknown, m: unknown, on: boolean) =>
            on ? `accepted ${n}'s late TP Module ${m}` : `refused ${n}'s late TP Module ${m}`,
        tpJendela: (m: unknown) => `changed the TP Module ${m} window`,
        tpPegang: (g: string, m: unknown, s: string) => `took ${g} for TP Module ${m} as a volunteer on ${s}`,
        tpPaket: (m: unknown) => `saved the TP Module ${m} questions`,
        tpKabar: (j: unknown) => `posted "${j}" to Praktikan`,
        tpKabarHapus: (j: unknown) => `removed the notice "${j}"`,
        tpKabarOto: "changed the automatic TP notices",
        tpPilih: (m: unknown) => `drew a new final set for TP Module ${m}`,
        tpBawaan: (m: unknown) => `reset the TP Module ${m} questions to the default`,
        tpLms: (a: unknown) => (a === "putus" ? "disconnected the LMS" : "connected the LMS"),
        tpSinkron: "synced TP from the LMS",
        nilai: (n: unknown, k: unknown, s: string) => `entered the ${k} score for ${n} in ${s}`,
        nilaiSeelabs: (n: unknown, k: unknown, s: string) => `copied ${n}'s ${k} score in ${s} from SeeLabs`,
        seelabsBaca: (sama: number, beda: number) => `read SeeLabs: ${sama} groups the same, ${beda} to check`,
        absen: (n: unknown, on: boolean, s: string) =>
            on ? `marked ${n} Absent in ${s}` : `took the Absent mark off ${n} in ${s}`,
        seelabsAkun: (g: string, a: string) =>
            a ? `used ${a}'s SeeLabs account for ${g}` : `stopped borrowing a SeeLabs account for ${g}`,
        seelabsManual: (g: string, a: string, on: boolean) =>
            on
                ? `marked ${g} as entered in SeeLabs by hand${a ? ` through ${a}'s account` : ""}`
                : `took back the entered-by-hand mark for ${g}`,
        seelabsSimpan: (g: string) => `marked ${g}'s scores as saved in SeeLabs`,
        seelabsBelum: (g: string) => `marked ${g}'s scores as not saved in SeeLabs`,
        transfer: (j: string, rp: string, who: string, p: unknown) =>
            `marked the ${j === "balik" ? "transfer back" : "gross transfer"} of ${rp} ${j === "balik" ? "from" : "to"} ${who} (${p}) as paid`,
        transferBatal: (who: string) => `undid a transfer mark for ${who}`,
        tarifUnit: (r: string, i: string) => `set the rate per group: Regular ${r}, International ${i}`,
        kasTarif: (p: unknown, mulai: string) => `set the cash fund to ${p}% from ${mulai}`,
        kasExc: (who: string, p: unknown) => `gave ${who} a cash fund exception of ${p}%`,
        kasExcHapus: (who: string) => `removed ${who}'s cash fund exception`,
        timTambah: (who: string) => `added ${who} to the Team`,
        timHapus: (who: string) => `removed ${who} from the Team`,
        timUbah: (who: string) => `changed ${who}'s details`,
        pnAlumni: (who: string) => `made ${who} alumni`,
        pnAsisten: (who: string, kode: unknown) => `made the Asisten account of ${who} (${kode})`,
        pnKembali: (who: string) => `made the Asisten account of ${who} active again`,
        pnAktif: (n: unknown, alumni: unknown) => `activated ${n} Asisten accounts, ${alumni ?? 0} became alumni`,
        pnBatal: "took back the new Asisten accounts",
        pnKonfirmasi: (n: unknown) => `confirmed the Acceptance list, ${n} accepted`,
        kodePilih: (kode: unknown) => `chose the Asisten code ${kode}`,
        hak: (who: string) => `changed ${who}'s rights (Admin override)`,
        serah: (st: string, kat: string, a: string, b: string) =>
            ({
                menunggu: `asked to hand ${kat} from ${a} to ${b}`,
                diterima: `accepted handing ${kat} from ${a} to ${b}`,
                ditolak: `declined handing ${kat} from ${a} to ${b}`,
                dibatalkan: `withdrew handing ${kat} from ${a} to ${b}`,
            })[st] ?? `${kat} handover: ${a} to ${b}`,
        bantu: (s: string) => `offered to help (I'll Help) on ${s}`,
        minta: (who: string, s: string) => `asked ${who} to cover ${s}`,
        jawab: (ok: boolean) => (ok ? "accepted a request to cover" : "declined a request to cover"),
        konfirmasi: (ok: boolean) => (ok ? "accepted an offer to help" : "declined an offer to help"),
        penugasanBatal: "withdrew an assignment request or offer",
        izin: (who: string, s: string) => `announced ${who} is excused on ${s} and asked for a cover`,
        jadwalUbah: (s: string) => `changed the ${s} slot in the Schedule`,
        jadwalPindah: (a: string, b: string) => `moved the ${a} slot to ${b}`,
        jadwalImpor: (n: unknown) => `imported the schedule (${n} slots)`,
        jadwalPengaturan: "changed the start window settings in the Schedule",
        jadwalJendela: (s: string, m: unknown) => `set the ${s} start window to ${m} minutes`,
        rosterSlot: (s: string, n: unknown) => `saved the ${s} roster (${n} students)`,
        rosterSusulan: (n: unknown) => `saved a makeup roster (${n} students)`,
        rosterSet: "replaced the old roster",
        praktikanTambah: (n: unknown) => `added ${n} students`,
        sesiModul: (a: unknown, b: unknown) => `Changed the running session from Module ${a} to Module ${b}`,
        sesiKelas: (a: unknown, b: unknown) => `Changed the running session's class type from ${a} to ${b}`,
        panggilDev: (c: unknown) => `Called the DEVs${c ? `: ${c}` : ""}`,
        panggilDevDatang: "Answered a DEV call: on the way",
        panggilDevBatal: "Cancelled a DEV call",
        kodeBuka: (nim: unknown) => `Unlocked the session code for ${nim}`,
        kodeLain: (nama: unknown, s: string) =>
            `${nama} typed the right session code for ${s}, which is not their session`,
        praktikanTambahSesi: (nim: unknown, k: unknown) => `put ${nim} in Group ${k} of the running session`,
        praktikumFinal: "finished this semester's practicum (all four histories open)",
        praktikumFinalBatal: "undid the practicum finish",
        susulanDraf: (t: string) => `made a makeup draft for ${t}`,
        susulanBatal: (s: string) => `cancelled the makeup draft ${s}`,
        susulanPulih: (s: string) => `undid cancelling the makeup draft ${s}`,
        modulAkses: (m: string) => (m ? `opened ${m}` : "closed every module"),
        totNyala: "switched TOT Mode on; the real roster was saved",
        totHapus: (n: unknown) => `cleared the TOT history (${n} sessions)`,
        totMati: "switched TOT Mode off; the real roster was put back",
        totAtur: (d: unknown, n: unknown) => `set the TOT participants: ${d}, ${n} per group`,
        totKeluar: (nim: unknown) =>
            nim === "semua" ? "signed out every TOT account" : `signed out TOT account ${nim}`,
        totReset: (n: unknown) => `cleared Group ${n}'s answers in the TOT session`,
        tot: " (TOT)",
        paksa: (a: string) => `, started anyway with the lab not ready. Reason: ${a}`,
        galatServer: (r: string, p: string) => `logged a server error${r ? ` in ${r}` : ""}: ${p}`,
        galatKlien: (h: string, p: string) => `logged an error on page ${h || "?"}: ${p}`,
        unggah: (m: string, ok: boolean, kode: string, via: string, sistem: string, usb: string) =>
            `uploaded Module ${m} code to a board from the browser: ${ok ? "worked" : `failed (${kode || "?"})`}, way in ${via || "?"}, ${sistem || "?"}${usb ? `, USB ${usb}` : ""}`,
        brief: (m: string, b: string) => `changed the ${m} Brief (${b})`,
        presentasi: "changed the presentation slides",
        profil: "changed the Lab Profile on Home",
        skema: (m: string) => `changed the ${m} wiring schematic`,
        pin: (m: string) => `changed the ${m} pin table`,
        pinReset: (m: string) => `restored the ${m} pin table`,
        serverDaftar: (s: string) => `registered the server ${s}`,
        serverUbah: (s: string) => `changed ${s}'s settings`,
        serverBatas: "changed the PC Server's warning limits",
        serverHapus: (s: string) => `removed the server ${s}`,
        serverToken: (s: string) => `made a new enrol token for ${s}`,
        perintah: (a: unknown, s: string) => `sent the command ${a} to ${s}`,
        perintahUlang: "repeated a server command",
        perintahBatal: "cancelled a server command",
        perintahHapus: (s: string) => `cleared ${s}'s command log`,
        riwayatHapus: (s: string) => `cleared ${s}'s history`,
        kelompokSet: (g: string, on: boolean) => `${on ? "turned on" : "turned off"} ${g}`,
        kelompokCatatan: (g: string) => `wrote a note for ${g}`,
        kejadianTambah: (s: string) => `added an incident to ${s}`,
        kejadianUbah: (s: string) => `edited an incident in ${s}`,
        kejadianHapus: (s: string) => `deleted an incident in ${s}`,
        kejadianPulih: (s: string) => `brought back an incident in ${s}`,
        catatanSesi: (s: string) => `wrote the ${s} session report`,
        laporanKirim: (j: unknown) => `sent the report "${j}"`,
        laporanStatus: (j: unknown, st: string) => `marked the report "${j}" ${st}`,
        sandiAtur: "set their password",
        sandiGanti: "changed their password",
        sandiReset: (who: string) => `reset ${who}'s password`,
        otomatisMulai: ", started by IRIS itself",
        hadirMasuk: (s: string, jam: string) => `checked in to teach at ${s}${jam ? ` at ${jam}` : ""}`,
        hadirBatal: (s: string) => `took back their check in at ${s}`,
        hadirGeser: (s: string, dari: unknown, ke: unknown, al: string) =>
            `moved the session clock of ${s} from ${dari} to ${ke}${al ? `. Reason: ${al}` : ""}`,
        hadirIzin: (who: string, s: string) => `marked ${who} as Izin at ${s}`,
        hadirStatus: (who: string, s: string, st: string, al: string) =>
            `changed ${who}'s attendance at ${s} to ${st}${al ? `. Reason: ${al}` : ""}`,
        hadirTandai: (who: string, s: string) => `checked ${who} in at ${s}`,
        potonganTarif: (rp: string, maks: unknown, mulai: string) =>
            `set the late cut to ${rp} a minute, at most ${maks} minutes, from ${mulai}`,
        otomatisTolak: (s: string, sebab: string) => `couldn't start ${s} by itself: ${sebab}`,
        sebab: {
            mode_tot: "TOT Mode is on",
            modul: "the module is still closed",
            lain: "another reason",
        },
        stHadir: {
            ikut: "following the clock",
            tepat: "On Time",
            telat: "Late",
            mm: "Mangkir Mengajar",
            mangkir: "Mangkir",
            izin: "Izin",
        } as Record<string, string>,
        stMenit: (m: unknown) => ` ${m} Minutes`,
        konsol: "used the PC Server Console",
        perburuan: (mulai: boolean) => (mulai ? "started the Module 4 hunt" : "ended the Module 4 hunt"),
        konsolTarget: (t: unknown) =>
            t === "terminal" ? "terminal (SSH)" : t === ":0" ? "PC Server screen (HDMI)" : "virtual desktop",
        konsolMinta: (x: string, srv: string, pk: string, why: unknown, langsung: boolean) =>
            `${langsung ? "opened without approval" : "asked for"} the PC Server Console ${x} on ${srv} (${pk}): ${why}`,
        konsolPaksa: (pk: string, why: unknown) => `forced ${pk} during a session: ${why}`,
        konsolSetujui: (pk: string) => `approved ${pk}`,
        konsolTolak: (pk: string, why: string) => `rejected ${pk}${why ? `: ${why}` : ""}`,
        konsolBatal: (pk: string) => `cancelled the request ${pk}`,
        konsolBuka: (pk: string, x: string) => `opened ${pk} (${x})`,
        konsolAkhiri: (pk: string) => `closed ${pk}`,
        konsolPutus: (pk: string, why: unknown) => `cut off ${pk}: ${why}`,
        konsolSelesai: (pk: string, data: string) => `${pk} ended, ${data} moved`,
        konsolOke: (pk: string) => `has seen ${pk}`,
        konsolTanya: (pk: string, q: unknown) => `asked about ${pk}: ${q}`,
        konsolGabung: (pk: string) => `joined ${pk}`,
        konsolMintaGabung: (pk: string, why: unknown) => `asked to join ${pk}: ${why}`,
        konsolGabungJawab: (pk: string, who: string, ok: boolean) => `${ok ? "let" : "didn't let"} ${who} into ${pk}`,
        konsolKendali: (pk: string, who: string) => `gave control of ${pk} to ${who}`,
        statusProses: "In Progress",
        statusSelesai: "Done",
        lain: (a: string) => a.replace(/_/g, " "),
    },
};

const KATEGORI: Record<Lang, Record<string, string>> = {
    id: {
        ketua: "Koordinator",
        wakil: "Wakil Koordinator",
        sekretaris: "Sekretaris",
        bendahara: "Bendahara",
    },
    en: {
        ketua: "Coordinator",
        wakil: "Deputy Coordinator",
        sekretaris: "Secretary",
        bendahara: "Treasurer",
    },
};
function katLabel(k: unknown, lang: Lang): string {
    const s = String(k ?? "");
    if (s.startsWith("kepala-")) {
        const d = s.slice(7);
        return lang === "en" ? `${d} Division Chief` : `Kepala Divisi ${d}`;
    }
    return KATEGORI[lang][s] ?? s;
}

export function bantuAudit(
    lang: Lang,
    ctx: AuditKonteks,
    nama: (nim: string) => string,
    slotJam: (slot: number) => string,
): Bantu {
    const sesiOf = new Map(ctx.sesi.map((s) => [s.id, s]));
    const kelOf = new Map(ctx.kelompok.map((k) => [k.id, k.nomor]));
    const jadOf = new Map(ctx.jadwal.map((j) => [j.id, j]));
    const srvOf = new Map(ctx.server.map((s) => [s.id, s]));
    const slotWord = "Slot";
    return {
        lang,
        who: (nim) => (typeof nim === "string" && nim ? nama(nim) : "?"),
        sesi: (id) => {
            const s = sesiOf.get(Number(id));
            if (!s) return lang === "en" ? "a session" : "sebuah sesi";
            const tgl = tanggalPanjang(s.tanggal, lang);
            return s.slot ? `${tgl} · ${slotWord} ${s.slot}` : tgl;
        },
        grup: (d) => {
            const n = Number.isInteger(d.nomor)
                ? (d.nomor as number)
                : (kelOf.get(Number(d.kelompokId)) ??
                  (Number.isInteger(d.kelompokNomor) ? (d.kelompokNomor as number) : null));
            return n
                ? kelompokLabel(n, lang, sesiOf.get(Number(d.sesiId))?.kelompokDari ?? 0)
                : lang === "en"
                  ? "a group"
                  : "sebuah kelompok";
        },
        slot: (jadwalId, tanggal) => {
            const j = jadOf.get(Number(jadwalId));
            const tgl = typeof tanggal === "string" ? tanggalPanjang(tanggal, lang) : null;
            if (!j) return tgl ?? "?";
            return `${tgl ?? hariLabel(j.hari, lang)} · ${slotWord} ${j.slot} (${slotJam(j.slot)})`;
        },
        server: (id) => {
            const s = srvOf.get(Number(id));
            return s ? `${s.nama} (${s.kode})` : lang === "en" ? "a server" : "sebuah server";
        },
    };
}

/** The slot an attendance line names: "j:<jadwalId>:<date>" or "s:<sesiId>". */
function slotKunci(b: Bantu, kunci: unknown): string {
    const m = typeof kunci === "string" ? /^(?:j:(\d+):(\d{4}-\d{2}-\d{2})|s:(\d+))$/.exec(kunci) : null;
    if (!m) return b.lang === "en" ? "a slot" : "sebuah slot";
    return m[3] ? b.sesi(m[3]) : b.slot(m[1], m[2]);
}

/** "12:41" in lab time from an ISO instant. */
function jamDariIso(iso: unknown): string {
    if (typeof iso !== "string") return "";
    const t = new Date(iso);
    return Number.isNaN(t.getTime())
        ? ""
        : t.toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
              timeZone: "Asia/Jakarta",
          });
}

/** "PK-0007", as the Konsol PC summary card names it. */
const pk = (id: unknown) => `PK-${String(Number(id) || 0).padStart(4, "0")}`;

export function kalimatAudit(row: AuditRow, b: Bantu): Kalimat {
    const w = W[b.lang];
    let d: D = {};
    try {
        d = (JSON.parse(row.detail ?? "{}") as D) ?? {};
    } catch {
        // an unreadable detail still reads as who did what
    }
    const jenis = jenisAudit(row.aksi, d);
    const k = (icon: Icon, teks: string, danger?: boolean): Kalimat => ({
        icon,
        teks,
        jenis,
        danger,
    });
    const slotHari = (hari: unknown, slot: unknown) => `${hariLabel(Number(hari), b.lang)} · ${"Slot"} ${slot}`;
    switch (row.aksi) {
        case "sesi_mulai": {
            const m = modulLabel(Number(d.modul), b.lang);
            const tgl = typeof d.tanggal === "string" ? tanggalPanjang(d.tanggal, b.lang) : "";
            const sfx = tgl ? ` · ${tgl}${d.slot ? ` · ${"Slot"} ${d.slot}` : ""}` : "";
            const paksa = d.dipaksa as { alasan?: unknown } | undefined;
            return k(
                PlayIcon,
                w.sesiMulai(m, sfx) +
                    (d.jenis === "tot" ? w.tot : "") +
                    (d.otomatis === true ? w.otomatisMulai : "") +
                    (paksa ? w.paksa(String(paksa.alasan ?? "")) : ""),
                !!paksa,
            );
        }
        case "sesi_akhiri":
            return k(StopIcon, w.sesiAkhiri(b.sesi(d.sesiId)));
        case "sesi_batal":
            return k(XCircleIcon, w.sesiBatal(b.sesi(d.sesiId)));
        case "sesi_lanjutkan":
            return k(ArrowsClockwiseIcon, w.sesiLanjut(b.sesi(d.sesiId)));
        case "sesi_durasi":
            return k(CalendarBlankIcon, w.sesiDurasi(b.sesi(d.sesiId), d.dari, d.ke));
        case "sesi_siarkan":
            return k(MegaphoneIcon, w.siarkan(typeof d.pesan === "string" ? d.pesan : ""));
        case "penugasan_ubah":
            return k(
                UserSwitchIcon,
                w.pasangan(
                    b.grup(d),
                    d.ke ? b.who(d.ke) : "?",
                    d.dari ? b.who(d.dari) : "",
                    typeof d.alasan === "string" ? d.alasan : "",
                ),
            );
        case "penugasan_ambil_alih":
            return k(UserSwitchIcon, w.ambilAlih(b.grup(d)));
        case "bantuan_selesai":
            return k(HandHeartIcon, w.bantuan(b.grup(d)));
        case "nilai_set":
            return k(
                PencilSimpleIcon,
                (d.sumber === "seelabs" ? w.nilaiSeelabs : w.nilai)(d.nim, d.komponen, b.sesi(d.sesiId)),
            );
        case "seelabs_baca":
            return k(ListChecksIcon, w.seelabsBaca(Number(d.sama ?? 0), Number(d.beda ?? 0)));
        case "tp_nilai_set":
            return k(PencilSimpleIcon, w.tpNilai(b.who(d.nim), d.modul, d.nomor));
        case "tp_tanda":
            return k(PencilSimpleIcon, w.tpTanda(b.who(d.nim), d.modul, d.kosong === true));
        case "tp_telat":
            return k(PencilSimpleIcon, w.tpTelat(b.who(d.nim), d.modul, d.terima === true));
        case "tp_pegang":
            return k(HandHeartIcon, w.tpPegang(b.grup(d), d.modul, b.slot(d.jadwalId, d.tanggal)));
        case "tp_jendela":
            return k(PencilSimpleIcon, w.tpJendela(d.modul ?? "-"));
        case "tp_paket":
            return k(PencilSimpleIcon, w.tpPaket(d.modul));
        case "tp_kabar":
            return k(MegaphoneIcon, w.tpKabar(d.judul));
        case "tp_kabar_hapus":
            return k(MegaphoneIcon, w.tpKabarHapus(d.judul));
        case "tp_kabar_oto":
            return k(MegaphoneIcon, w.tpKabarOto);
        case "tp_pilih":
            return k(PencilSimpleIcon, w.tpPilih(d.modul));
        case "tp_bawaan":
            return k(PencilSimpleIcon, w.tpBawaan(d.modul));
        case "tp_lms":
            return k(BroadcastIcon, w.tpLms(d.aksi));
        case "tp_sinkron":
            return k(BroadcastIcon, w.tpSinkron);
        case "nilai_absen":
            return k(PencilSimpleIcon, w.absen(d.nim, d.absen === true, b.sesi(d.sesiId)));
        case "perburuan_mulai":
        case "perburuan_selesai":
            return k(BroadcastIcon, w.perburuan(row.aksi === "perburuan_mulai"));
        case "seelabs_akun":
            return k(HandCoinsIcon, w.seelabsAkun(b.grup(d), d.akun ? b.who(d.akun) : ""));
        case "seelabs_manual":
            return k(HandCoinsIcon, w.seelabsManual(b.grup(d), d.akun ? b.who(d.akun) : "", d.manual === true));
        case "seelabs_simpan":
            return k(ListChecksIcon, w.seelabsSimpan(b.grup(d)));
        case "seelabs_belum":
            return k(ListChecksIcon, w.seelabsBelum(b.grup(d)));
        case "transfer_tandai":
            return k(BankIcon, w.transfer(String(d.jenis), rupiah(Number(d.jumlah) || 0), b.who(d.nim), d.periode));
        case "transfer_batal":
            return k(BankIcon, w.transferBatal(b.who(d.nim)));
        case "tarif_unit":
            return k(CoinsIcon, w.tarifUnit(rupiah(Number(d.reguler) || 0), rupiah(Number(d.internasional) || 0)));
        case "kas_tarif":
            return k(
                CoinsIcon,
                w.kasTarif(d.persen, typeof d.berlakuMulai === "string" ? tanggalPanjang(d.berlakuMulai, b.lang) : "?"),
            );
        case "kas_pengecualian":
            return k(CoinsIcon, w.kasExc(b.who(d.nim), d.persen));
        case "kas_pengecualian_hapus":
            return k(CoinsIcon, w.kasExcHapus(b.who(d.nim)));
        case "tim_tambah":
            return k(UserPlusIcon, w.timTambah(b.who(d.nim)));
        case "tim_hapus":
            return k(UserMinusIcon, w.timHapus(`${d.nama} (${d.kode})`));
        case "tim_ubah":
            return "hakOverride" in d
                ? k(ShieldStarIcon, w.hak(b.who(d.nim)))
                : k(UsersThreeIcon, w.timUbah(b.who(d.nim)));
        case "rec_pn_alumni":
            return k(UserMinusIcon, w.pnAlumni(b.who(d.nim)));
        case "rec_pn_asisten":
            return k(UserPlusIcon, w.pnAsisten(b.who(d.nim), d.kode));
        case "rec_pn_kembali":
            return k(UserPlusIcon, w.pnKembali(b.who(d.nim)));
        case "rec_pn_aktif":
            return k(UsersThreeIcon, w.pnAktif(d.n, d.alumni));
        case "rec_rollback_pn":
            return k(ArrowCounterClockwiseIcon, w.pnBatal);
        case "rec_pn_konfirmasi":
            return k(CheckCircleIcon, w.pnKonfirmasi(d.n));
        case "rec_kode_pilih":
            return k(KeyIcon, w.kodePilih(d.kode));
        case "tim_serah_terima":
            return k(
                HandshakeIcon,
                w.serah(String(d.status), katLabel(d.kategori, b.lang), b.who(d.dari), b.who(d.ke)),
            );
        case "penugasan_bantu":
            return k(HandHeartIcon, w.bantu(b.slot(d.jadwalId, d.tanggal)));
        case "penugasan_minta":
            return k(UserSwitchIcon, w.minta(b.who(d.nim), b.slot(d.jadwalId, d.tanggal)));
        case "penugasan_jawab":
            return k(UserSwitchIcon, w.jawab(d.terima === true));
        case "penugasan_konfirmasi":
            return k(HandHeartIcon, w.konfirmasi(d.terima === true));
        case "penugasan_batal":
            return k(XCircleIcon, w.penugasanBatal);
        case "izin_umumkan":
            return k(XCircleIcon, w.izin(b.who(d.nim), b.slot(d.jadwalId, d.tanggal)));
        case "jadwal_ubah":
            return k(CalendarDotsIcon, w.jadwalUbah(slotHari(d.hari, d.slot)));
        case "jadwal_pindah": {
            const x = (v: unknown) => (v ?? {}) as { hari?: unknown; slot?: unknown };
            return k(
                CalendarDotsIcon,
                w.jadwalPindah(slotHari(x(d.dari).hari, x(d.dari).slot), slotHari(x(d.ke).hari, x(d.ke).slot)),
            );
        }
        case "jadwal_impor":
            return k(CalendarDotsIcon, w.jadwalImpor(d.slot));
        case "jadwal_pengaturan":
            return k(SlidersHorizontalIcon, w.jadwalPengaturan);
        case "jadwal_jendela":
            return k(SlidersHorizontalIcon, w.jadwalJendela(slotHari(d.hari, d.slot), d.menit));
        case "roster_slot":
            return k(UsersThreeIcon, w.rosterSlot(slotHari(d.hari, d.slot), d.praktikan));
        case "roster_susulan":
            return k(UsersThreeIcon, w.rosterSusulan(d.praktikan));
        case "roster_set":
            return k(UsersThreeIcon, w.rosterSet);
        case "praktikan_tambah":
            return k(UserPlusIcon, w.praktikanTambah(d.ditambah));
        case "praktikum_final":
            return k(FlagCheckeredIcon, w.praktikumFinal);
        case "praktikum_final_batal":
            return k(FlagCheckeredIcon, w.praktikumFinalBatal);
        case "sesi_modul":
            return k(SlidersHorizontalIcon, w.sesiModul(d.dari, d.ke));
        case "sesi_kelas":
            return k(SlidersHorizontalIcon, w.sesiKelas(d.dari, d.ke));
        case "panggil_dev":
            return k(BroadcastIcon, w.panggilDev(d.catatan));
        case "panggil_dev_datang":
            return k(BroadcastIcon, w.panggilDevDatang);
        case "panggil_dev_batal":
            return k(BroadcastIcon, w.panggilDevBatal);
        case "kode_buka":
            return k(LockKeyOpenIcon, w.kodeBuka(d.nim));
        case "kode_sesi_lain":
            return k(WarningIcon, w.kodeLain(d.nama ?? d.nim, b.sesi(d.sesiId)));
        case "praktikan_tambah_sesi":
            return k(UserPlusIcon, w.praktikanTambahSesi(d.nim, d.ke));
        case "susulan_draf":
            return k(
                CalendarBlankIcon,
                w.susulanDraf(typeof d.tanggal === "string" ? tanggalPanjang(d.tanggal, b.lang) : "?"),
            );
        case "susulan_batal":
            return k(XCircleIcon, w.susulanBatal(b.sesi(d.sesiId)));
        case "susulan_pulih":
            return k(ArrowsClockwiseIcon, w.susulanPulih(b.sesi(d.sesiId)));
        case "tot_nyala":
            return k(ChalkboardTeacherIcon, w.totNyala);
        case "tot_hapus_riwayat":
            return k(TrashIcon, w.totHapus(d.sesi));
        case "tot_mati":
            return k(ChalkboardTeacherIcon, w.totMati);
        case "tot_atur":
            return k(
                ChalkboardTeacherIcon,
                w.totAtur(Array.isArray(d.divisi) ? d.divisi.join(", ") : "?", d.perKelompok),
            );
        case "tot_keluarkan":
            return k(ChalkboardTeacherIcon, w.totKeluar(d.nim));
        case "tot_reset_kelompok":
            return k(TrashIcon, w.totReset(d.kelompok));
        case "modul_akses_ubah": {
            const t = Array.isArray(d.terbuka) ? (d.terbuka as number[]) : [];
            return k(LockKeyIcon, w.modulAkses(t.map((m) => modulLabel(m, b.lang)).join(", ")));
        }
        case "modul_brief":
            return k(
                NotePencilIcon,
                w.brief(modulLabel(Number(d.modul), b.lang), String(d.bahasa ?? "").toUpperCase()),
            );
        case "presentasi_unggah":
        case "presentasi_tautan":
        case "presentasi_aktifkan":
        case "presentasi_nonaktifkan":
        case "presentasi_modul":
        case "presentasi_hapus":
            return k(FileTextIcon, w.presentasi);
        case "skema_unggah":
        case "skema_tautan":
        case "skema_aktifkan":
        case "skema_bawaan":
        case "skema_hapus":
            return k(FileTextIcon, w.skema(modulLabel(Number(d.modul), b.lang)));
        case "pin_modul":
            return k(FileTextIcon, (d.baris === null ? w.pinReset : w.pin)(modulLabel(Number(d.modul), b.lang)));
        case "server_daftar":
            return k(HardDrivesIcon, w.serverDaftar(b.server(d.serverId)));
        case "server_ubah":
            return k(HardDrivesIcon, w.serverUbah(b.server(d.id)));
        case "server_batas":
            return k(HardDrivesIcon, w.serverBatas);
        case "server_hapus":
            return k(TrashIcon, w.serverHapus(String(d.kode ?? "?")), true);
        case "server_token_baru":
            return k(KeyIcon, w.serverToken(b.server(d.id)));
        case "perintah_kirim":
            return k(TerminalWindowIcon, w.perintah(d.aksi, b.server(d.serverId)));
        case "perintah_ulang":
            return k(TerminalWindowIcon, w.perintahUlang);
        case "perintah_batal":
            return k(TerminalWindowIcon, w.perintahBatal);
        case "perintah_hapus":
            return k(TrashIcon, w.perintahHapus(b.server(d.serverId)));
        case "riwayat_hapus":
            return k(TrashIcon, w.riwayatHapus(b.server(d.serverId)));
        case "sesi_kelompok_set":
            return k(UsersThreeIcon, w.kelompokSet(b.grup(d), d.aktif === true));
        case "sesi_kelompok_catatan":
            return k(NotePencilIcon, w.kelompokCatatan(b.grup(d)));
        case "kejadian_tambah":
            return k(WarningIcon, w.kejadianTambah(b.sesi(d.sesiId)));
        case "kejadian_ubah":
            return k(WarningIcon, w.kejadianUbah(b.sesi(d.sesiId)));
        case "kejadian_hapus":
            return k(TrashIcon, w.kejadianHapus(b.sesi(d.sesiId)));
        case "kejadian_pulih":
            return k(WarningIcon, w.kejadianPulih(b.sesi(d.sesiId)));
        case "catatan_sesi":
            return k(NotePencilIcon, w.catatanSesi(b.sesi(d.sesiId)));
        case "laporan_kirim":
            return k(PaperPlaneTiltIcon, w.laporanKirim(d.judul));
        case "laporan_status":
            return k(ChatTextIcon, w.laporanStatus(d.judul, d.status === "selesai" ? w.statusSelesai : w.statusProses));
        case "sandi_diatur":
            return k(KeyIcon, w.sandiAtur);
        case "sandi_diganti":
            return k(KeyIcon, w.sandiGanti);
        case "sandi_direset":
            return k(KeyIcon, w.sandiReset(b.who(d.nim)));
        case "hadir_masuk":
            return k(CheckCircleIcon, w.hadirMasuk(slotKunci(b, d.kunci), jamDariIso(d.hadirPada)));
        case "hadir_batal":
            return k(ArrowCounterClockwiseIcon, w.hadirBatal(slotKunci(b, d.kunci)));
        case "hadir_geser":
            return k(ClockIcon, w.hadirGeser(slotKunci(b, d.kunci), d.dari, d.ke, String(d.alasan ?? "")));
        case "hadir_izin":
            return k(UserSwitchIcon, w.hadirIzin(b.who(d.nim), slotKunci(b, d.kunci)));
        case "hadir_status": {
            const st = String(d.status ?? "");
            const nama = (w.stHadir[st] ?? st) + (st === "telat" && d.menit ? w.stMenit(d.menit) : "");
            return k(
                PencilSimpleIcon,
                w.hadirStatus(b.who(d.nim), slotKunci(b, d.kunci), nama, String(d.alasan ?? "")),
            );
        }
        case "hadir_tandai":
            return k(CheckCircleIcon, w.hadirTandai(b.who(d.nim), slotKunci(b, d.kunci)));
        case "potongan_tarif":
            return k(
                CoinsIcon,
                w.potonganTarif(
                    `Rp${(Number(d.perMenit) || 0).toLocaleString("id-ID")}`,
                    d.maks,
                    typeof d.berlakuMulai === "string" ? tanggalPanjang(d.berlakuMulai, b.lang) : "?",
                ),
            );
        case "sesi_otomatis_tolak": {
            const kode = String(d.kode ?? "");
            const sebab =
                kode === "mode_tot" ? w.sebab.mode_tot : kode.startsWith("modul") ? w.sebab.modul : w.sebab.lain;
            return k(WarningIcon, w.otomatisTolak(b.slot(d.jadwalId, d.tanggal), sebab), true);
        }
        case "konsol_minta":
            return k(
                TerminalWindowIcon,
                w.konsolMinta(
                    w.konsolTarget(d.target),
                    b.server(d.serverId),
                    pk(d.id),
                    d.alasan,
                    d.pencipta === true || d.tanpaPersetujuan === true,
                ),
            );
        case "konsol_gabung":
            return k(TerminalWindowIcon, w.konsolGabung(pk(d.id)));
        case "konsol_minta_gabung":
            return k(TerminalWindowIcon, w.konsolMintaGabung(pk(d.id), d.alasan));
        case "konsol_gabung_setujui":
        case "konsol_gabung_tolak":
            return k(
                row.aksi === "konsol_gabung_setujui" ? TerminalWindowIcon : XCircleIcon,
                w.konsolGabungJawab(pk(d.id), b.who(d.nim), row.aksi === "konsol_gabung_setujui"),
            );
        case "konsol_kendali":
            return k(TerminalWindowIcon, w.konsolKendali(pk(d.id), b.who(d.ke)));
        case "konsol_paksa":
            return k(WarningIcon, w.konsolPaksa(pk(d.id), d.alasan), true);
        case "konsol_setujui":
            return k(TerminalWindowIcon, w.konsolSetujui(pk(d.id)));
        case "konsol_tolak":
            return k(XCircleIcon, w.konsolTolak(pk(d.id), String(d.catatan ?? d.teks ?? "")));
        case "konsol_batal":
            return k(XCircleIcon, w.konsolBatal(pk(d.id)));
        case "konsol_buka":
            return k(TerminalWindowIcon, w.konsolBuka(pk(d.id), w.konsolTarget(d.target)));
        case "konsol_akhiri":
            return k(StopIcon, w.konsolAkhiri(pk(d.id)));
        case "konsol_putus":
            return k(StopIcon, w.konsolPutus(pk(d.id), d.alasan), true);
        case "konsol_selesai": {
            const n = Number(d.bytes);
            const data = Number.isFinite(n)
                ? n < 1024 * 1024
                    ? `${Math.max(1, Math.round(n / 1024))} KB`
                    : `${(n / 1024 ** 2).toFixed(1)} MB`
                : "?";
            return {
                ...k(MonitorIcon, w.konsolSelesai(pk(d.id), data)),
                transkrip: typeof d.transkrip === "string" && d.transkrip ? d.transkrip : undefined,
            };
        }
        case "konsol_oke":
            return k(MonitorIcon, w.konsolOke(pk(d.id)));
        case "konsol_tanya":
            return k(ChatTextIcon, w.konsolTanya(pk(d.id), d.teks));
        case "galat_server":
            return k(WarningIcon, w.galatServer(String(d.rute ?? ""), String(d.pesan ?? "")), true);
        case "galat_klien":
            return k(WarningIcon, w.galatKlien(String(d.halaman ?? ""), String(d.pesan ?? "")), true);
        case "unggah_catat": {
            const ok = d.hasil === "ok";
            const usb = d.vid && d.pid ? `${d.vid}:${d.pid}` : "";
            return {
                ...k(
                    ok ? MonitorIcon : WarningIcon,
                    w.unggah(
                        String(d.modul ?? "?"),
                        ok,
                        String(d.kode ?? ""),
                        String(d.via ?? ""),
                        String(d.sistem ?? ""),
                        usb,
                    ),
                ),
                transkrip: typeof d.log === "string" && d.log ? d.log : undefined,
            };
        }
        default: {
            const simple = simpleSentence(row.aksi, d, b);
            if (simple) return k(NotePencilIcon, simple);
            if (row.aksi.startsWith("konsol_")) return k(MonitorIcon, w.konsol);
            if (row.aksi.startsWith("profil_")) return k(NotePencilIcon, w.profil);
            return k(BroadcastIcon, w.lain(row.aksi));
        }
    }
}
