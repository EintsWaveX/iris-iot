/**
 * The audit lines that only need one sentence: what was done, without the actor's name, Indonesian first and English
 * second. `{nim}` becomes that person's name, `{sesiId}` the session, `{stage}` the stage of Open Recruitment, `{key}` a
 * setting's name and `{group:x}` the group whose number is in x; any other `{word}` is that part of the line's detail.
 * What reads more than one way is in audit.ts.
 */
import { SETTINGS, type SettingKey } from "../../lib/recruitment/settings";
import type { StageKey } from "../../lib/recruitment/types";
import { REC } from "../recruitment/recruitmentStrings";
import type { Bantu } from "./audit";

const SENTENCES: Record<string, readonly [id: string, en: string]> = {
    // ---- An assistant's code ----
    rec_kode_minta: ["meminta kode lain: {wanted}", "asked for another code: {wanted}"],
    rec_kode_tarik: ["menarik permintaan kodenya", "withdrew their code request"],
    rec_kode_setuju: [
        "menyetujui kode baru {nim}, dari {lama} menjadi {kode}",
        "approved a new code for {nim}, from {lama} to {kode}",
    ],
    rec_kode_tetap: ["menetapkan kode {nim}, dari {lama} menjadi {kode}", "set {nim}'s code, from {lama} to {kode}"],
    rec_kode_tolak: [
        "menolak permintaan kode {nim} ({wanted}): {reason}",
        "refused {nim}'s code request ({wanted}): {reason}",
    ],
    rec_pn_kode: ["mengatur kode {n} CaAs yang diterima", "set the code of {n} accepted CaAs"],
    rec_pn_minta: ["mencatat kode yang diminta seorang CaAs: {wanted}", "noted the codes a CaAs asked for: {wanted}"],
    rec_pn_kode_tolak: [
        "menolak kode yang diminta seorang CaAs: {reason}",
        "refused the codes a CaAs asked for: {reason}",
    ],

    // ---- Team, schedule, sessions ----
    tim_impor: ["mengimpor data {nim} ke Tim", "imported {nim} into the Team"],
    asisten_hadir: ["menandai {nim} hadir di {sesiId}", "marked {nim} present in {sesiId}"],
    praktikan_hadir: ["menandai {nim} hadir di {sesiId}", "marked {nim} present in {sesiId}"],
    praktikan_pindah: [
        "memindahkan {nim} dari {group:dari} ke {group:ke} di {sesiId}",
        "moved {nim} from {group:dari} to {group:ke} in {sesiId}",
    ],
    sesi_kit: ["mencatat pengembalian kit di {sesiId}", "noted the returned kits of {sesiId}"],
    nilai_kirim: ["mengirim nilai {group:kelompok} di {sesiId}", "sent the scores of {group:kelompok} in {sesiId}"],
    jadwal_tunda_modul: ["mengubah minggu modul di Jadwal", "changed a module week in the Schedule"],
    jadwal_pasangan_modul: ["mengubah pasangan asisten per modul", "changed the assistant pairs per module"],
    jadwal_jumlah_modul: ["mengatur jumlah modul menjadi {jumlahModul}", "set the number of modules to {jumlahModul}"],
    kode_terbit: [
        "menerbitkan kode jurnal Modul {modul}, versi {nomor}",
        "published the journal code of Module {modul}, version {nomor}",
    ],
    beacon_hunt: ["mengubah beacon perburuan Modul 4", "changed the beacons of the Module 4 hunt"],
    jaringan_hunt: ["mengubah jaringan perburuan Modul 4", "changed the network of the Module 4 hunt"],
    kuis_aturan: ["mengubah aturan Kuis", "changed the rules of the Quiz"],
    kuis_soal: ["menyimpan {jumlah} soal Kuis", "saved {jumlah} Quiz questions"],
    konsol_gabung_batal: [
        "membatalkan permintaan bergabung ke Konsol PC",
        "cancelled a request to join the PC console",
    ],
    konsol_keberatan: ["keberatan atas sesi Konsol PC", "objected to a PC console session"],
    web_upgrade: ["memakai pembaruan web ({action})", "used the web update ({action})"],
    retensi_manual: [
        "menghapus data praktikum yang lewat masa simpannya (sebelum {batas})",
        "deleted practicum data past its keeping time (before {batas})",
    ],
    retensi_otomatis: [
        "menghapus data praktikum yang lewat masa simpannya (sebelum {batas}), otomatis",
        "deleted practicum data past its keeping time (before {batas}), automatically",
    ],

    // ---- TP and SeeLabs ----
    tp_unggah: ["mengunggah TP Modul {modul}", "uploaded their TP of Module {modul}"],
    tp_perpanjang: [
        "mengatur perpanjangan TP Modul {modul} untuk {nim}",
        "set the TP extension of Module {modul} for {nim}",
    ],
    tp_perpanjang_semua: [
        "memperpanjang TP Modul {modul} untuk {jumlah} Praktikan",
        "extended the TP of Module {modul} for {jumlah} students",
    ],
    tp_kecuali: ["mengubah apakah {nim} ikut TP", "changed whether {nim} takes part in TP"],
    tp_pegang_lepas: [
        "melepas pegangan TP Modul {modul} {group:nomor}",
        "let go of the TP of Module {modul}, {group:nomor}",
    ],
    seelabs_akun_berubah: [
        "mengantre ulang nilai {group:kelompok} di {sesiId} karena akun SeeLabs berubah",
        "queued the scores of {group:kelompok} in {sesiId} again because the SeeLabs account changed",
    ],
    seelabs_gerbang: ["mengatur gerbang SeeLabs", "changed the SeeLabs gate"],
    seelabs_hubung: ["menghubungkan akun SeeLabs", "connected a SeeLabs account"],
    seelabs_kunci: ["mengganti kunci robot SeeLabs", "replaced the SeeLabs robot's key"],
    seelabs_putus: ["memutus akun SeeLabs", "disconnected a SeeLabs account"],
    seelabs_robot: ["mengubah pengaturan robot SeeLabs", "changed the SeeLabs robot's settings"],
    seelabs_tugas: ["menutup satu tugas robot SeeLabs", "finished a task of the SeeLabs robot"],

    // ---- Open Recruitment: the edition, the committee, the calendar ----
    rec_setting: ["mengubah pengaturan Oprec: {key}", "changed a recruitment setting: {key}"],
    rec_hak: ["mengubah tabel hak Panitia Oprec", "changed the rights of the recruitment committee"],
    rec_duduk: ["memberi {nim} kursi di Panitia Oprec", "gave {nim} a seat in the recruitment committee"],
    rec_cabut: ["mencabut kursi {nim} dari Panitia Oprec", "took {nim}'s seat in the recruitment committee away"],
    rec_tampil: ["mengubah apakah Oprec terlihat di web", "changed whether recruitment shows on the site"],
    rec_acara_simpan: ["menyimpan acara Oprec {title}", "saved the recruitment event {title}"],
    rec_acara_hapus: ["menghapus acara Oprec {title}", "deleted the recruitment event {title}"],
    rec_edisi_tutup: ["menutup edisi Oprec {year}", "closed the {year} recruitment edition"],
    rec_rollback_buka_edisi: ["membuka lagi edisi Oprec {year}", "opened the {year} recruitment edition again"],
    rec_edisi_hapus: ["menghapus data {n} CaAs edisi {year}", "deleted the data of {n} CaAs of the {year} edition"],
    rec_latihan_ulang: ["menyiapkan latihan Oprec dari awal", "set up the recruitment practice from the start"],
    rec_latihan_reset: ["mengulang latihan Oprec", "reset the recruitment practice"],
    rec_latihan_samakan: [
        "menyamakan latihan Oprec dengan data aslinya",
        "brought the recruitment practice in line with the real data",
    ],
    rec_latihan_lompat: ["memindahkan latihan Oprec ke tahap {stage}", "moved the recruitment practice to {stage}"],

    // ---- Open Recruitment: the candidates ----
    rec_daftar: ["mendaftar Open Recruitment", "applied for Open Recruitment"],
    rec_mundur: ["mundur dari Open Recruitment", "withdrew from Open Recruitment"],
    rec_dokumen: ["mengunggah berkas pendaftaran", "uploaded an application document"],
    rec_dokumen_panitia: ["mengunggah berkas untuk {nim}", "uploaded a document for {nim}"],
    rec_berkas_baca: ["membuka berkas {nim}", "opened a document of {nim}"],
    rec_berkas_hapus: ["menghapus satu berkas {nim}", "deleted a document of {nim}"],
    rec_tinjau: ["meninjau pendaftaran {nim}", "reviewed {nim}'s application"],
    rec_kandidat_tambah: ["menambahkan CaAs {nim}", "added the CaAs {nim}"],
    rec_kandidat_ubah: ["mengubah data CaAs {nim}", "changed the data of the CaAs {nim}"],
    rec_kandidat_hapus: ["menghapus CaAs {nim}", "deleted the CaAs {nim}"],
    rec_kandidat_catatan: ["mengubah catatan Panitia tentang seorang CaAs", "changed the committee's note on a CaAs"],
    rec_kandidat_meta: ["mengubah data seleksi seorang CaAs", "changed a CaAs's selection data"],
    rec_rollback_pulihkan: ["mengaktifkan lagi CaAs {nim} yang mundur", "took back the CaAs {nim}, who had withdrawn"],
    rec_rollback_kandidat: ["mengembalikan CaAs {nim} ke tahap {toStage}", "put the CaAs {nim} back to {toStage}"],
    rec_kode_ganti: ["membuat ulang kode masuk {nim}", "made a new sign-in code for {nim}"],
    rec_kode_buka: ["membuka kunci akun CaAs {nim}", "unlocked the CaAs account of {nim}"],
    rec_kode_buat: ["membuat {dibuat} kode masuk CaAs", "made {dibuat} CaAs sign-in codes"],
    rec_hadir_manual: ["menandai seorang CaAs hadir: {reason}", "marked a CaAs present: {reason}"],
    rec_hadir_batal: ["membatalkan kehadiran seorang CaAs", "took back a CaAs's attendance"],
    rec_hadir_uji_reset: ["menghapus {removed} kehadiran percobaan", "deleted {removed} trial attendances"],

    // ---- Open Recruitment: choosing a slot, and the Susulan ----
    rec_pilih: ["memilih jadwal tesnya", "chose their test slot"],
    rec_ubah_jadwal: ["meminta pindah jadwal tes", "asked to move to another test slot"],
    rec_putus_ubah: ["memutuskan permintaan pindah jadwal tes", "decided a request for another test slot"],
    rec_slot_buat: ["menambah slot {stage}", "added a {stage} slot"],
    rec_slot_ubah: ["mengubah slot tes", "changed a test slot"],
    rec_slot_hapus: ["menghapus slot tes", "deleted a test slot"],
    rec_slot_pindah: ["memindahkan seorang CaAs ke slot {stage} lain", "moved a CaAs to another {stage} slot"],
    rec_jendela_pilih: ["mengubah waktu memilih jadwal {stage}", "changed when {stage} slots can be chosen"],
    rec_isi_otomatis: [
        "menempatkan {placed} CaAs di slot {stage}, otomatis",
        "placed {placed} CaAs in {stage} slots automatically",
    ],
    rec_isi_batal: ["membatalkan penempatan otomatis {stage}", "undid the automatic {stage} placement"],
    rec_susulan_tawar: ["menawarkan susulan {stage} ke seorang CaAs", "offered a CaAs the make-up of {stage}"],
    rec_susulan_jawab: [
        "mencatat jawaban susulan {stage} seorang CaAs",
        "noted a CaAs's answer on the make-up of {stage}",
    ],
    rec_susulan_jawab_caas: ["menjawab tawaran susulan {stage}", "answered the make-up offer of {stage}"],
    rec_susulan_lepas: ["melepas seorang CaAs dari susulan {stage}", "released a CaAs from the make-up of {stage}"],
    rec_susulan_tarik: ["menarik tawaran susulan {stage}", "took back a make-up offer of {stage}"],

    // ---- Open Recruitment: the written test ----
    rec_exam_config: ["mengubah susunan Tes Tulis", "changed how the written test is made up"],
    rec_bank_impor: ["mengimpor {n} soal Tes Tulis", "imported {n} written test questions"],
    rec_soal_hapus: ["menghapus satu soal Tes Tulis", "deleted a written test question"],
    rec_soal_batal: ["membatalkan satu soal Tes Tulis", "voided a written test question"],
    rec_soal_pulih: ["memulihkan satu soal Tes Tulis", "restored a voided written test question"],
    rec_masalah_baru: ["menambah soal Live Code {title}", "added the live code problem {title}"],
    rec_masalah_ubah: ["mengubah satu soal Live Code", "changed a live code problem"],
    rec_masalah_hapus: ["menghapus soal Live Code {title}", "deleted the live code problem {title}"],
    rec_masalah_impor: ["mengimpor {n} soal Live Code", "imported {n} live code problems"],
    rec_ruang_buat: ["membuat ruang tes", "made a test room"],
    rec_ruang_ubah: ["mengubah ruang tes", "changed a test room"],
    rec_ruang_hapus: ["menghapus ruang tes {title}", "deleted the test room {title}"],
    rec_ruang_pindah: ["memindahkan seorang CaAs ke ruang tes lain", "moved a CaAs to another test room"],
    rec_kursi_reset: ["mengulang kursi tes seorang CaAs", "reset a CaAs's test seat"],
    rec_kit: ["mencatat kit tes seorang CaAs", "noted a CaAs's test kit"],
    rec_antrean_ulang: ["menilai ulang {count} kiriman Live Code", "judged {count} live code submissions again"],
    rec_antrean_tutup: [
        "menutup antrean penilaian Live Code, {count} kiriman",
        "closed the live code judging queue, {count} submissions",
    ],
    rec_nilai_final: ["mengunci nilai Tes Tulis", "made the written test scores final"],
    rec_nilai_buka: ["membuka lagi nilai Tes Tulis", "opened the written test scores again"],

    // ---- Open Recruitment: interviews and teaching ----
    rec_iv_crew: ["mengatur penguji {stage}", "set the examiners of {stage}"],
    rec_iv_pasangan: ["mengatur pasangan penguji {stage}", "set the examiner pairs of {stage}"],
    rec_iv_standin: ["menggantikan penguji {stage}", "stood in for an examiner of {stage}"],
    rec_iv_kirim: ["mengirim lembar {stage} seorang CaAs", "sent a CaAs's {stage} sheet"],
    rec_iv_buka: ["membuka lagi lembar {stage} seorang CaAs", "opened a CaAs's {stage} sheet again"],
    rec_iv_reset: ["mengosongkan lembar {stage} seorang CaAs", "emptied a CaAs's {stage} sheet"],
    rec_iv_kasus: ["mencatat kejadian {stage} seorang CaAs", "noted what happened at a CaAs's {stage}"],
    rec_iv_kasus_batal: ["membatalkan catatan kejadian {stage}", "took back what was noted at {stage}"],
    rec_iv_catatan: ["menulis catatan {stage} seorang CaAs", "wrote a note on a CaAs's {stage}"],
    rec_mg_varian: ["mengatur varian Tes Mengajar", "set the teaching test variants"],
    rec_tahap_kirim: ["mengubah kiriman {stage} ke Cutting", "changed whether {stage} is sent to the Cutting"],

    // ---- Open Recruitment: the Cutting and the envelopes ----
    rec_usul: ["mengusulkan hasil {n} CaAs di {stage}", "proposed the result of {n} CaAs in {stage}"],
    rec_kunci: ["mengunci hasil {stage}, {n} CaAs", "locked the results of {stage}, {n} CaAs"],
    rec_buka_kunci: ["membuka kunci hasil {stage}", "unlocked the results of {stage}"],
    rec_rollback_buka: ["membatalkan hasil {stage} yang sudah dikunci", "undid the locked results of {stage}"],
    rec_rollback_kosong: ["mengosongkan {n} usulan hasil {stage}", "cleared {n} proposed results of {stage}"],
    rec_rollback_amplop: ["menyegel lagi {n} amplop {stage}", "sealed {n} {stage} envelopes again"],
    rec_pn_putusan: ["mengubah keputusan Penerimaan seorang CaAs", "changed the final decision on a CaAs"],

    // ---- Open Recruitment: Tubes ----
    rec_tim_admin: ["mengubah kelompok Tubes", "changed a Tubes group"],
    rec_tim_otomatis: ["membagi kelompok Tubes, otomatis", "made the Tubes groups automatically"],
    rec_tim_kunci: ["mengubah kunci kelompok Tubes", "changed the lock on the Tubes groups"],
    rec_tubes_topik: ["menyimpan topik Tubes {title}", "saved the Tubes topic {title}"],
    rec_tubes_topik_hapus: ["menghapus satu topik Tubes", "deleted a Tubes topic"],
    rec_tubes_topik_atur: ["mengatur topik satu kelompok Tubes", "set the topic of a Tubes group"],
    rec_tubes_roulette: ["memutar roulette topik Tubes", "spun the Tubes topic roulette"],
    rec_tubes_roulette_reveal: ["membuka topik satu kelompok Tubes", "revealed the topic of a Tubes group"],
    rec_tubes_undi: ["mengundi topik {count} kelompok Tubes", "drew the topics of {count} Tubes groups"],
    rec_tubes_undi_ulang: ["mengulang undian topik Tubes", "started the Tubes topic draw over"],
    rec_tubes_izin: ["memberi kelompok Tubes waktu kumpul tambahan", "gave a Tubes group more time to hand in"],
    rec_tubes_izin_hapus: ["mencabut waktu kumpul tambahan kelompok Tubes", "took a Tubes group's extra time back"],
    rec_tubes_meja: ["mengatur meja presentasi Tubes", "set the tables of the Tubes presentations"],
    rec_tubes_urutan: ["mengubah urutan presentasi Tubes", "changed the order of the Tubes presentations"],
    rec_tubes_urutan_bagi: ["membagi urutan presentasi Tubes", "dealt the order of the Tubes presentations"],
    rec_tubes_penguji: ["mengatur penguji satu kelompok Tubes", "set the examiners of a Tubes group"],
    rec_tubes_pj: ["mengatur PJ presentasi Tubes", "set who is in charge of the Tubes presentations"],
    rec_tubes_kunci_plot: ["mengubah kunci plotting Tubes", "changed the lock on the Tubes plotting"],
    rec_tubes_hadir: ["mencatat kehadiran seorang anggota Tubes", "noted the attendance of a Tubes member"],
    rec_tubes_desk: ["menulis tentang satu kelompok Tubes", "wrote about a Tubes group"],
    rec_tubes_nilai_ubah: ["mengubah nilai satu kelompok Tubes", "changed the scores of a Tubes group"],
    rec_tubes_nilai_kirim: ["mengirim nilai satu kelompok Tubes", "sent the scores of a Tubes group"],
    rec_tubes_nilai_kosong: ["mengosongkan lembar nilai Tubes dari {nim}", "emptied the Tubes score sheet of {nim}"],
    rec_tubes_sepakat: ["menyepakati satu nilai Tubes", "settled a Tubes score"],
    rec_tubes_file: ["mengumpulkan satu bagian Tubes", "handed in a part of Tubes"],
    rec_tubes_file_hapus: [
        "menghapus satu bagian Tubes yang dikumpulkan",
        "deleted a part of Tubes that was handed in",
    ],
};

/** The sentence of an action, or null when it has none here. */
export function simpleSentence(action: string, d: Record<string, unknown>, b: Bantu): string | null {
    if (!Object.hasOwn(SENTENCES, action)) return null;
    const words = SENTENCES[action]![b.lang === "id" ? 0 : 1];
    return words.replace(/\{(group:)?(\w+)\}/g, (_, group: string | undefined, key: string) => {
        const v = d[key];
        if (group) return b.grup({ nomor: v, sesiId: d.sesiId });
        if (key === "nim") return b.who(v);
        if (key === "sesiId") return b.sesi(v);
        const name =
            key === "stage" || key === "toStage"
                ? REC[b.lang].stageShort[v as StageKey]
                : key === "key" && SETTINGS[v as SettingKey]?.label[b.lang];
        return name || (Array.isArray(v) ? v.join(", ") : String(v ?? "?"));
    });
}
