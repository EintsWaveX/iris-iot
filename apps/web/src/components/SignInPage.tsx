/**
 * Sign-in, its own page at /login (Phase 9 mockup p-login; a dialog over
 * any page until then).
 *
 * - One card, two roles: a praktikan types only the NIM (shown in big
 *   monospace digits), an assistant types their three-letter code in three
 *   boxes (2026-10-09) and a password. While a session runs
 *   the server first asks a praktikan why (perlu_tujuan): joining goes on
 *   to the 4-digit code dialog (perlu_kode) and the other-session gate;
 *   looking around signs in at once, with no attendance (2026-10-07).
 *   `?ikut=1` (a "join" button elsewhere) already means joining.
 * - Validation is the page's own (no browser "please fill in this field"
 *   bubbles): the form is noValidate and errors sit under their field.
 * - A student's successful check-in shows the module, their group and its
 *   assistant (never a slot or a time), then one button into the practicum,
 *   or to the dashboard when no session runs.
 * - An assistant still on the starting password gets the set-password
 *   stage, with show/hide and a strength meter; "Later" keeps working and
 *   the Asisten home keeps a reminder until it is done.
 * - Where to go next: `?next=` if present (every "Masuk" button sets it to
 *   the page it was pressed on, see lib/signin.ts), otherwise the role's
 *   home (Dasbor or Konsol). A student in the International class with no
 *   language choice of their own lands on the English pages.
 * - "Saya CaAs" (DECISIONS 30, only while an Open Recruitment is on; `?caas=1` turns it on): NIM and Kode CaAs, a
 *   sign-in of its own that lands on the recruitment side.
 * - Someone already signed in who opens /login goes straight on.
 */
import { useEffect, useState, type FormEvent } from "react";
import KodeSesiDialog from "./KodeSesiDialog";
import TujuanMasukDialog from "./TujuanMasukDialog";
import PasswordField from "./ui/PasswordField";
import {
    dict,
    getJson,
    href,
    KELOMPOK_NAMA,
    meChanged,
    postJson,
    MODUL_NAMA,
    tanggalPanjang,
    type SesiNow,
} from "../lib/app";
import { langForKelas, pathForLang, type Lang } from "../lib/kelas";
import { readLangPref } from "../lib/hooks";
import { sesiSekarang } from "../lib/sesi-sekarang";
import { namaAsisten } from "../lib/people";
import { jamServer } from "../lib/jam";
import { tujuanMasuk } from "../lib/signin";
import { aturKelompokDari, tampil } from "../lib/nomor-tampil";
import Badge from "./ui/Badge";
import Field from "./ui/Field";
import KodeBox from "./ui/KodeBox";
import { isFail, recGet, recPost } from "../lib/recruitment/client";
import { KODE_CAAS_DEF, rapikanKode } from "../lib/recruitment/kode-caas";
import type { AccountResponse, EditionResponse } from "../lib/recruitment/types";

type Role = "praktikan" | "asisten";
/** What a Kode CaAs looks like this edition; the default while the answer is on its way. */
type BentukKode = NonNullable<EditionResponse["kodeCaas"]>;
type Stage = "login" | "set-password" | "welcome";

const T = dict({
    id: {
        title: "Masuk",
        consent: "Dengan masuk, kehadiran dan pekerjaan praktikummu dicatat untuk penilaian. Baca",
        consentLink: "Kebijakan Privasi",
        setTitle: "Setel kata sandi asli",
        role: "Peran",
        praktikan: "Praktikan",
        asisten: "Asisten",
        nim: "NIM",
        nimPh: "2311102001",
        kodeA: "Kode asisten",
        huruf: (i: number) => `Huruf ke-${i}`,
        needKode: "Isi tiga huruf kode asistenmu dulu.",
        salahA: "Kode asisten atau kata sandi tidak cocok.",
        pwLabel: "Kata sandi",
        caas: {
            saya: "Saya CaAs",
            sayaD: "Peserta Open Recruitment masuk dengan Kode CaAs dari Panitia.",
            kode: "Kode CaAs",
            kotak: (i: number) => (i === 1 ? "Huruf jurusan" : `Angka ke-${i - 1}`),
            bentuk: (n: number, jur: string, contoh: string) =>
                `Huruf jurusan lalu ${["", "", "dua", "tiga", "empat"][n]} angka: ${jur}. Contoh ${contoh}.`,
            format: (n: number, huruf: string) =>
                `Kode CaAs berisi huruf jurusan (${huruf}) lalu ${["", "", "dua", "tiga", "empat"][n]} angka.`,
            atau: " atau ",
            salah: "NIM atau Kode CaAs tidak cocok.",
            ramai: (d: number) =>
                `Terlalu banyak kode salah dari jaringan ini, bukan hanya darimu. Coba lagi dalam ${Math.ceil(d / 60)} menit, pakai jaringan lain, atau minta Panitia membuka kuncimu.`,
            tunggu: (d: number) =>
                `Terlalu banyak kode salah. Coba lagi dalam ${d < 60 ? `${d} detik` : `${Math.ceil(d / 60)} menit`}.`,
            kunci: "Akunmu terkunci karena kodenya terlalu sering salah. Minta Panitia membukanya.",
            tutup: "Open Recruitment sedang tidak dibuka.",
            consent: "Dengan masuk, kehadiran, berkas dan hasil tesmu dicatat untuk seleksi. Baca",
        },
        submit: "Masuk",
        needNim: "Isi NIM dulu.",
        needPw: "Isi kata sandi dulu.",
        kodeD: {
            title: "Kode Sesi",
            desc: "Sesi sedang berjalan. Ketik 4 angka yang tampil di layar depan kelas.",
            digit: (i: number) => `Angka ke-${i}`,
            submit: "Masuk",
            cancel: "Batal",
            checking: "Memeriksa…",
            triesLeft: (n: number) => (n === 1 ? "Sisa 1 kali coba." : `Sisa ${n} kali coba.`),
            locked: (w: string) => `Dua kode salah. Coba lagi dalam ${w}.`,
            lockedNote:
                "Lihat lagi angkanya di layar depan. Tiap kali salah dua kali, waktu tunggunya jadi dua kali lipat.",
        },
        tujuanD: {
            title: "Sesi Sedang Berjalan",
            desc: "Mau ikut praktikum, atau cuma lihat-lihat?",
            ikut: "Ikut Praktikum",
            ikutD: "Pakai kode sesi dari layar depan. Kehadiranmu tercatat.",
            lihat: "Lihat-lihat Saja",
            lihatD: "Ringkasan modul, riwayat jurnal dan nilai. Tidak tercatat hadir.",
            cancel: "Batal",
        },
        bukanSesimu: (tgl: string, jam: string) =>
            `Sesi yang berjalan sekarang bukan sesimu. Kamu bisa masuk mulai ${tgl} pukul ${jam.replace(":", ".")}.`,
        lihatSaja: "Lihat-lihat Saja",
        lihatBanner:
            "Kamu masuk untuk lihat-lihat, jadi tidak tercatat hadir. Ringkasan, riwayat jurnal dan nilaimu ada di Dasbor.",
        setLede:
            "Kata sandi awal akun ini mudah ditebak. Setel kata sandi asli sekali di sini, dan kata sandi awal berhenti berlaku.",
        newPw: "Kata sandi baru",
        newPw2: "Ulangi kata sandi baru",
        min8: "Minimal 8 karakter.",
        mismatch: "Kedua kata sandi belum sama.",
        later: "Nanti saja",
        setBtn: "Setel kata sandi",
        welcome: (nama: string) => `Halo, ${nama}`,
        inSession: "Kamu masuk ke sesi",
        noSession: "Belum ada sesi berjalan. Kamu tetap bisa melihat nilai dan jurnal yang sudah kamu kerjakan.",
        modul: (m: number) => `Modul ${m}`,
        group: (n: number, nama?: string) => `Kelompok ${tampil(n)}${nama ? ` · ${nama}` : ""}`,
        asistenL: (n: string) => `Asisten: ${n}`,
        belumAda: "belum ada",
        go: "Masuk ke Praktikum",
        goDash: "Ke Dasbor",
        lanjut: "Lanjut",
        offline: "Tidak dapat menghubungi server.",
        codes: {
            format_salah: "Formatnya belum benar. Periksa kembali isiannya.",
            terkunci: "Terlalu banyak percobaan gagal. Tunggu beberapa menit lalu coba lagi.",
            tidak_cocok: "NIM atau kata sandi tidak cocok.",
            perlu_kode: "Sesi sedang berjalan. Masukkan juga kode sesi dari layar depan.",
            kode_salah: "Kode sesinya belum cocok. Lihat lagi di layar depan.",
            tidak_ada_sesi:
                "Belum ada sesi yang berjalan. Masuk bisa dilakukan begitu asisten memulai sesi di jam praktikummu.",
            tidak_terdaftar: "NIM ini tidak ada di roster sesi yang berjalan. Tanyakan ke asistenmu.",
            mode_tot: "Akun latihan ini hanya bisa dipakai saat Mode TOT menyala.",
            nonaktif:
                "Akunmu ditandai Nonaktif, jadi belum bisa masuk. Kalau keliru, minta Admin mengubahnya di halaman Tim.",
            alumni: "Kamu sudah menjadi alumni IRIS, jadi akun ini tidak bisa masuk lagi. Datamu tetap tersimpan. Kalau keliru, hubungi Admin.",
            terlalu_pendek: "Kata sandi minimal 8 karakter.",
            sudah_diatur: "Kata sandi aslimu sudah diatur. Ganti lewat halaman Akun.",
            galat_server: "Server sedang bermasalah. Coba lagi sesaat lagi.",
        } as Record<string, string>,
        fallback: "Masuk gagal. Coba lagi.",
    },
    en: {
        title: "Sign in",
        consent: "Signing in records your attendance and practicum work for scoring. Read the",
        consentLink: "Privacy Notice",
        setTitle: "Set your own password",
        role: "Role",
        praktikan: "Student",
        asisten: "Assistant",
        nim: "NIM",
        nimPh: "2311102001",
        kodeA: "Assistant code",
        huruf: (i: number) => `Letter ${i}`,
        needKode: "Enter your three-letter assistant code first.",
        salahA: "The assistant code or password does not match.",
        pwLabel: "Password",
        caas: {
            saya: "I am a CaAs",
            sayaD: "Open Recruitment candidates sign in with the CaAs code from the committee.",
            kode: "CaAs code",
            kotak: (i: number) => (i === 1 ? "Programme letter" : `Digit ${i - 1}`),
            bentuk: (n: number, jur: string, contoh: string) =>
                `Your programme's letter, then ${["", "", "two", "three", "four"][n]} digits: ${jur}. For example ${contoh}.`,
            format: (n: number, huruf: string) =>
                `A CaAs code is your programme's letter (${huruf}), then ${["", "", "two", "three", "four"][n]} digits.`,
            atau: " or ",
            salah: "The NIM or the CaAs code does not match.",
            ramai: (d: number) =>
                `Too many wrong codes from this network, not only from you. Try again in ${Math.ceil(d / 60)} m, use another network, or ask the committee to open your account.`,
            tunggu: (d: number) =>
                `Too many wrong codes. Try again in ${d < 60 ? `${d} s` : `${Math.ceil(d / 60)} m`}.`,
            kunci: "Your account is locked after too many wrong codes. Ask the committee to open it.",
            tutup: "Open Recruitment is not open right now.",
            consent: "Signing in records your attendance, documents and test results for the selection. Read the",
        },
        submit: "Sign in",
        needNim: "Enter your NIM first.",
        needPw: "Enter your password first.",
        kodeD: {
            title: "Session Code",
            desc: "A session is running. Type the 4 digits on the screen at the front of the class.",
            digit: (i: number) => `Digit ${i}`,
            submit: "Sign In",
            cancel: "Cancel",
            checking: "Checking…",
            triesLeft: (n: number) => (n === 1 ? "1 try left." : `${n} tries left.`),
            locked: (w: string) => `Two wrong codes. Try again in ${w}.`,
            lockedNote: "Check the digits on the front screen again. Each time two tries fail, the wait doubles.",
        },
        tujuanD: {
            title: "A Session Is Running",
            desc: "Joining the practicum, or just looking around?",
            ikut: "Join the Practicum",
            ikutD: "Use the session code on the front screen. Your attendance counts.",
            lihat: "Just Look Around",
            lihatD: "Module briefs, journal history and scores. Not counted as attendance.",
            cancel: "Cancel",
        },
        bukanSesimu: (tgl: string, jam: string) =>
            `The session running now isn't yours. You can sign in from ${tgl} at ${jam}.`,
        lihatSaja: "Just Look Around",
        lihatBanner:
            "You signed in to look around, so this doesn't count as attendance. Your module briefs, journal history and scores are on the Dashboard.",
        setLede:
            "This account's starting password is easy to guess. Set your own once here and the starting one stops working.",
        newPw: "New password",
        newPw2: "Repeat the new password",
        min8: "At least 8 characters.",
        mismatch: "The two passwords do not match yet.",
        later: "Later",
        setBtn: "Set password",
        welcome: (nama: string) => `Hi, ${nama}`,
        inSession: "You are in the session",
        noSession: "No session is running. You can still see your scores and the journals you have done.",
        modul: (m: number) => `Module ${m}`,
        group: (n: number, nama?: string) => `Group ${tampil(n)}${nama ? ` · ${nama}` : ""}`,
        asistenL: (n: string) => `Assistant: ${n}`,
        belumAda: "not yet",
        go: "Go to the Practicum",
        goDash: "To the Dashboard",
        lanjut: "Continue",
        offline: "Could not reach the server.",
        codes: {
            format_salah: "That format is not right. Check what you typed.",
            terkunci: "Too many failed attempts. Wait a few minutes and try again.",
            tidak_cocok: "The NIM or password does not match.",
            perlu_kode: "A session is running. Also enter the session code from the front screen.",
            kode_salah: "That session code doesn't match. Check the front screen again.",
            tidak_ada_sesi:
                "No session is running yet. You can sign in once an assistant starts the session for your slot.",
            tidak_terdaftar: "This NIM isn't on the running session's roster. Ask your assistant.",
            mode_tot: "This practice account only works while TOT Mode is on.",
            nonaktif:
                "Your account is marked Inactive, so you can't sign in. If that is a mistake, ask an Admin to change it on the Team page.",
            alumni: "You are an IRIS alumnus now, so this account can't sign in any more. Your data is kept. If that is a mistake, contact an Admin.",
            terlalu_pendek: "The password needs at least 8 characters.",
            sudah_diatur: "You already set your own password. Change it on the Account page.",
            galat_server: "The server is having trouble. Try again in a moment.",
        } as Record<string, string>,
        fallback: "Sign-in failed. Try again.",
    },
});

/** "E, T atau B" */
const daftarAtau = (x: string[], atau: string) =>
    x.length > 1 ? x.slice(0, -1).join(", ") + atau + x[x.length - 1] : (x[0] ?? "");
/** An example with the second jurusan's letter: T07 (T007 with three digits). */
const contohKode = (b: BentukKode) => (b.jurusan[1] ?? b.jurusan[0]).huruf + "7".padStart(b.digit, "0");

function destination(role: Role, lang: Lang, kelas: string | null): string {
    const pref = readLangPref();
    const want: Lang = pref ?? (kelas ? langForKelas(kelas as "reguler" | "internasional") : lang);
    return tujuanMasuk(new URLSearchParams(location.search).get("next"), role, want);
}

export default function SignInPage({ lang = "id" }: { lang?: Lang }) {
    const t = T[lang];
    const [stage, setStage] = useState<Stage>("login");
    const [role, setRole] = useState<Role>("praktikan");
    const [nim, setNim] = useState("");
    const [kodeA, setKodeA] = useState("");
    const [password, setPassword] = useState("");
    const [caas, setCaas] = useState(false);
    const [kodeC, setKodeC] = useState("");
    /** null: no Open Recruitment on this site now (or not known yet), so nothing to switch on */
    const [bentuk, setBentuk] = useState<BentukKode | null>(null);
    const [err, setErr] = useState<{
        field: "nim" | "pw" | "kode" | "form";
        msg: string;
    } | null>(null);
    // The session code dialog, once the server says a session runs
    // (perlu_kode), with the server's count of tries and lock (2026-10-07).
    const [kodeBuka, setKodeBuka] = useState(false);
    // Why they sign in while a session runs (perlu_tujuan, 2026-10-07): asked
    // once per visit; a "join" button elsewhere sends ?ikut=1 instead.
    const [tujuanBuka, setTujuanBuka] = useState(false);
    const [tujuan, setTujuan] = useState<"praktikum" | "lihat" | null>(() =>
        typeof location !== "undefined" && new URLSearchParams(location.search).has("ikut") ? "praktikum" : null,
    );
    // Someone else's session (bukan_sesimu): this NIM waits for its own; `pesan` shows whenever that NIM is in the field.
    const [gerbang, setGerbang] = useState<{ nim: string; sampai: number; pesan: string } | null>(null);
    useEffect(() => {
        if (!gerbang) return;
        const id = window.setTimeout(
            () => setGerbang(null),
            Math.min(Math.max(0, gerbang.sampai - jamServer()), 2 ** 31 - 1),
        );
        return () => window.clearTimeout(id);
    }, [gerbang]);
    const tertahan = !!gerbang && role === "praktikan" && !caas && gerbang.nim === nim.trim().toUpperCase();
    const [kodeSt, setKodeSt] = useState<{ sisa: number; detik: number; pesan: string | null }>({
        sisa: 2,
        detik: 0,
        pesan: null,
    });
    const [loading, setLoading] = useState(false);
    const [pw1, setPw1] = useState("");
    const [pw2, setPw2] = useState("");
    const [setErrMsg, setSetErrMsg] = useState<{ field: 1 | 2 | 0; msg: string } | null>(null);
    const [welcome, setWelcome] = useState<{
        nama: string;
        kelompok?: number;
        kelompokNama?: string;
        sesi: SesiNow | null;
        asisten: { kode: string; nama: string } | null;
        lihat?: boolean;
    } | null>(null);

    // Already signed in: nothing to do here, go on to where they were headed.
    // Unless the app sent them to sign in again (?ulang=1, lib/signin), or as a CaAs, which is a sign-in of its own.
    useEffect(() => {
        const q = new URLSearchParams(location.search);
        if (q.has("ulang") || q.has("caas")) return;
        getJson<{ ok: boolean; role?: string }>("/api/auth/me")
            .then((me) => {
                if (me.ok && (me.role === "asisten" || me.role === "praktikan"))
                    location.replace(destination(me.role, lang, null));
            })
            .catch(() => {});
    }, [lang]);

    useEffect(() => {
        const minta = new URLSearchParams(location.search).has("caas");
        void recGet<EditionResponse>("edition").then((e) => {
            if (!isFail(e) && !e.edition) return minta ? setErr({ field: "form", msg: t.caas.tutup }) : undefined;
            setBentuk((!isFail(e) && e.kodeCaas) || KODE_CAAS_DEF);
            if (minta) setCaas(true);
        });
        if (!minta) return;
        // Sent here to sign in as a CaAs: whoever still is one goes on.
        void recGet<AccountResponse>("account").then((a) => {
            if (!isFail(a) && a.account) keRekrutmen();
        });
    }, [lang]);

    const keRekrutmen = () =>
        location.replace(tujuanMasuk(new URLSearchParams(location.search).get("next"), "caas", readLangPref() ?? lang));

    async function masukCaas() {
        if (loading || !bentuk) return;
        const n = nim.trim();
        if (!n) {
            document.getElementById("login-nim")?.focus();
            return setErr({ field: "nim", msg: t.needNim });
        }
        // A code given before the setting got more digits is shorter than the row; that is fine.
        const kode = rapikanKode(kodeC);
        if (!kode)
            return setErr({
                field: "kode",
                msg: t.caas.format(
                    bentuk.digit,
                    daftarAtau(
                        bentuk.jurusan.map((j) => j.huruf),
                        t.caas.atau,
                    ),
                ),
            });
        setErr(null);
        setLoading(true);
        const r = await recPost<AccountResponse>("account-signin", { nim: n, kode });
        if (!isFail(r)) {
            meChanged();
            return keRekrutmen();
        }
        setLoading(false);
        if (r.kode === "data_salah")
            return setErr({
                field: r.field === "nim" ? "nim" : "kode",
                msg: r.field === "nim" ? t.codes.format_salah : t.caas.salah,
            });
        if (r.kode === "salah") return setErr({ field: "kode", msg: t.caas.salah });
        setErr({
            field: "form",
            msg:
                r.kode === "terlalu_sering"
                    ? (r.jaringan ? t.caas.ramai : t.caas.tunggu)(Number(r.detik) || 30)
                    : r.kode === "terkunci_panitia"
                      ? t.caas.kunci
                      : r.kode === "tidak_ada_edisi"
                        ? t.caas.tutup
                        : r.kode === "offline"
                          ? t.offline
                          : t.fallback,
        });
    }

    function finish(r: Role, kelas: string | null, path?: string) {
        meChanged();
        const to = path
            ? pathForLang(path, readLangPref() ?? (kelas ? langForKelas(kelas as "reguler" | "internasional") : lang))
            : destination(r, lang, kelas);
        if (to === location.pathname + location.search) location.reload();
        else location.assign(to);
    }

    function submitLogin(ev: FormEvent) {
        ev.preventDefault();
        void (role === "praktikan" && caas ? masukCaas() : masuk());
    }

    async function masuk(kodeSesi?: string, pilih?: "praktikum" | "lihat") {
        if (loading) return;
        const mau = pilih ?? tujuan;
        const n = nim.trim();
        if (role === "praktikan" && !n) {
            document.getElementById("login-nim")?.focus();
            return setErr({ field: "nim", msg: t.needNim });
        }
        if (role === "asisten" && !/^[A-Z]{3}$/.test(kodeA)) return setErr({ field: "kode", msg: t.needKode });
        if (role === "asisten" && !password) return setErr({ field: "pw", msg: t.needPw });
        setErr(null);
        setLoading(true);
        try {
            const data = await postJson<{
                ok: boolean;
                kode?: string;
                nama?: string;
                kelompok?: number;
                kelompokNama?: string;
                perluAturSandi?: boolean;
                sisaPercobaan?: number;
                sisaDetik?: number;
                sesiBerikutnya?: { tanggal: string; buka: string; bukaPada: string };
                lihat?: boolean;
            }>(
                role === "praktikan" ? "/api/auth/student" : "/api/auth/assistant",
                role === "asisten"
                    ? { kode: kodeA, password }
                    : { nim: n, ...(mau ? { tujuan: mau } : {}), ...(kodeSesi ? { kodeSesi } : {}) },
            );
            if (!data.ok) {
                const msg = t.codes[data.kode ?? ""] ?? t.fallback;
                if (data.kode === "perlu_tujuan") {
                    setTujuanBuka(true);
                    return;
                }
                if (data.kode === "perlu_kode" || data.kode === "kode_salah" || data.kode === "kode_terkunci") {
                    // Being asked for the code isn't a mistake; a wrong one is.
                    setKodeSt({
                        sisa: data.sisaPercobaan ?? 2,
                        detik: data.sisaDetik ?? 0,
                        pesan: data.kode === "kode_salah" ? msg : null,
                    });
                    setKodeBuka(true);
                    return;
                }
                setKodeBuka(false);
                if (data.kode === "bukan_sesimu" && data.sesiBerikutnya) {
                    const nb = data.sesiBerikutnya;
                    setGerbang({
                        nim: n.toUpperCase(),
                        sampai: Date.parse(nb.bukaPada),
                        pesan: t.bukanSesimu(tanggalPanjang(nb.tanggal, lang), nb.buka),
                    });
                    return;
                }
                if (role === "asisten")
                    setErr({
                        field: data.kode === "tidak_cocok" ? "pw" : data.kode === "format_salah" ? "kode" : "form",
                        msg: data.kode === "tidak_cocok" ? t.salahA : msg,
                    });
                else setErr({ field: "nim", msg });
                return;
            }
            if (role === "asisten") {
                if (data.perluAturSandi) {
                    setStage("set-password");
                    return;
                }
                finish("asisten", null);
                return;
            }
            // Someone who just typed the right code has joined a running session, so the answer must show it.
            const gabung = !!kodeSesi && !data.lihat;
            const [now, hasil] = await Promise.all([
                sesiSekarang(gabung, () => getJson<{ ok: boolean; sesi: SesiNow | null }>("/api/session/now")),
                getJson<{ ok: boolean; asisten?: { kode: string; nama: string } | null }>("/api/session/results").catch(
                    () => ({ ok: false, asisten: null }),
                ),
            ]);
            const mine = now.sesi && now.sesi.milikSaya !== false ? now.sesi : null;
            aturKelompokDari(mine?.kelompokDari); // their group's number from 1 (src/lib/nomor-tampil.ts)
            setWelcome({
                nama: data.nama ?? n,
                kelompok: data.kelompok,
                kelompokNama: data.kelompokNama,
                sesi: mine,
                asisten: mine ? (hasil.asisten ?? null) : null,
                lihat: !!data.lihat,
            });
            setKodeBuka(false);
            setStage("welcome");
        } catch {
            setKodeBuka(false); // the reason shows on the card, not behind the dialog
            setErr({ field: "form", msg: t.offline });
        } finally {
            setLoading(false);
        }
    }

    async function submitSetPassword(ev: FormEvent) {
        ev.preventDefault();
        if (loading) return;
        if (pw1.length < 8) return setSetErrMsg({ field: 1, msg: t.min8 });
        if (pw1 !== pw2) return setSetErrMsg({ field: 2, msg: t.mismatch });
        setSetErrMsg(null);
        setLoading(true);
        try {
            const data = await postJson<{ ok: boolean; kode?: string }>("/api/auth/set-password", {
                password: pw1,
            });
            if (!data.ok) {
                setSetErrMsg({ field: 1, msg: t.codes[data.kode ?? ""] ?? t.fallback });
                return;
            }
            finish("asisten", null);
        } catch {
            setSetErrMsg({ field: 0, msg: t.offline });
        } finally {
            setLoading(false);
        }
    }

    const title =
        stage === "set-password" ? t.setTitle : stage === "welcome" && welcome ? t.welcome(welcome.nama) : t.title;

    // A praktikan outside a session goes on to where they were headed; the button says Dasbor only when that is the Dasbor.
    const keDasbor =
        stage === "welcome" &&
        destination("praktikan", lang, null) === tujuanMasuk(null, "praktikan", readLangPref() ?? lang);
    const tekan = (r: Role) => {
        setRole(r);
        setErr(null);
    };
    return (
        <div className="v2">
            <div className="wrap grid place-items-center min-h-[calc(100dvh-14rem)] py-10">
                <section
                    className="card login9"
                    aria-labelledby="masuk-h"
                    aria-live={stage === "welcome" ? "polite" : undefined}
                >
                    {stage === "welcome" && welcome?.sesi && <Badge tone="ok">{t.inSession}</Badge>}
                    <h1 id="masuk-h">{title}</h1>
                    {stage === "login" && (
                        <form onSubmit={submitLogin} className="login9__f" noValidate>
                            <div className="seg seg--big login9__role" role="group" aria-label={t.role}>
                                <button
                                    type="button"
                                    aria-pressed={role === "praktikan"}
                                    disabled={loading}
                                    onClick={() => tekan("praktikan")}
                                >
                                    {t.praktikan}
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={role === "asisten"}
                                    disabled={loading}
                                    onClick={() => tekan("asisten")}
                                >
                                    {t.asisten}
                                </button>
                            </div>
                            {role === "praktikan" ? (
                                <>
                                    <Field
                                        label={t.nim}
                                        error={tertahan ? gerbang?.pesan : err?.field === "nim" ? err.msg : undefined}
                                    >
                                        <input
                                            id="login-nim"
                                            className="mono login9__nim"
                                            value={nim}
                                            onChange={(ev) => {
                                                setNim(ev.target.value.replace(/\s/g, ""));
                                                setErr(null);
                                            }}
                                            placeholder={t.nimPh}
                                            autoComplete="username"
                                            inputMode="numeric"
                                            autoFocus
                                        />
                                    </Field>
                                    {bentuk && (
                                        <label className="switch">
                                            <input
                                                type="checkbox"
                                                role="switch"
                                                checked={caas}
                                                disabled={loading}
                                                onChange={(ev) => {
                                                    setCaas(ev.target.checked);
                                                    setErr(null);
                                                }}
                                            />
                                            <span>
                                                <b>{t.caas.saya}</b>
                                                <span className="small">{t.caas.sayaD}</span>
                                            </span>
                                        </label>
                                    )}
                                    {bentuk && caas && (
                                        <div className="fld">
                                            <span id="login-caas-l">{t.caas.kode}</span>
                                            <KodeBox
                                                id="login-caas"
                                                value={kodeC}
                                                onChange={(v) => {
                                                    setKodeC(v);
                                                    if (err?.field === "kode") setErr(null);
                                                }}
                                                onEnter={() => void masukCaas()}
                                                jenis={["huruf", "angka"]}
                                                n={1 + bentuk.digit}
                                                labelledBy="login-caas-l"
                                                tiap={t.caas.kotak}
                                                describedBy="login-caas-ket"
                                                invalid={err?.field === "kode"}
                                            />
                                            {err?.field === "kode" ? (
                                                <p id="login-caas-ket" className="fld__error" role="alert">
                                                    {err.msg}
                                                </p>
                                            ) : (
                                                <span id="login-caas-ket" className="small">
                                                    {t.caas.bentuk(
                                                        bentuk.digit,
                                                        bentuk.jurusan
                                                            .map((j) => `${j.huruf} ${j.nama.replace(/^Teknik /, "")}`)
                                                            .join(", "),
                                                        contohKode(bentuk),
                                                    )}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <>
                                    <div className="fld">
                                        <span id="login-kode-l">{t.kodeA}</span>
                                        <KodeBox
                                            key="asisten"
                                            id="login-kode"
                                            value={kodeA}
                                            onChange={(v) => {
                                                setKodeA(v);
                                                if (err?.field === "kode") setErr(null);
                                            }}
                                            onEnter={() => void masuk()}
                                            jenis="huruf"
                                            n={3}
                                            labelledBy="login-kode-l"
                                            tiap={t.huruf}
                                            describedBy={err?.field === "kode" ? "login-kode-msg" : undefined}
                                            invalid={err?.field === "kode"}
                                            autoFocus
                                            autoComplete="username"
                                        />
                                        {err?.field === "kode" && (
                                            <p id="login-kode-msg" className="fld__error" role="alert">
                                                {err.msg}
                                            </p>
                                        )}
                                    </div>
                                    <PasswordField
                                        label={t.pwLabel}
                                        value={password}
                                        onChange={setPassword}
                                        autoComplete="current-password"
                                        error={err?.field === "pw" ? err.msg : undefined}
                                        lang={lang}
                                    />
                                </>
                            )}
                            {err?.field === "form" && (
                                <p className="fld__error" role="alert">
                                    {err.msg}
                                </p>
                            )}
                            {tertahan && (
                                <button
                                    type="button"
                                    className="btn btn--lg"
                                    disabled={loading}
                                    onClick={() => {
                                        setTujuan("lihat");
                                        void masuk(undefined, "lihat");
                                    }}
                                >
                                    {t.lihatSaja}
                                </button>
                            )}
                            <button type="submit" className="btn btn--primary btn--lg" disabled={loading || tertahan}>
                                {loading ? t.kodeD.checking : t.submit}
                            </button>
                            <p className="small login9__note">
                                {role === "praktikan" && caas ? t.caas.consent : t.consent}{" "}
                                <a href={href(lang, "/privacy")}>{t.consentLink}</a>.
                            </p>
                        </form>
                    )}

                    {stage === "set-password" && (
                        <form onSubmit={submitSetPassword} className="login9__f" noValidate>
                            <p className="m-0 text-muted">{t.setLede}</p>
                            <PasswordField
                                label={t.newPw}
                                value={pw1}
                                onChange={setPw1}
                                autoComplete="new-password"
                                meter
                                hint={t.min8}
                                error={setErrMsg?.field === 1 ? setErrMsg.msg : undefined}
                                lang={lang}
                                autoFocus
                            />
                            <PasswordField
                                label={t.newPw2}
                                value={pw2}
                                onChange={setPw2}
                                autoComplete="new-password"
                                error={setErrMsg?.field === 2 ? setErrMsg.msg : undefined}
                                lang={lang}
                            />
                            {setErrMsg?.field === 0 && (
                                <p className="fld__error" role="alert">
                                    {setErrMsg.msg}
                                </p>
                            )}
                            <div className="login9__two">
                                <button type="button" className="btn btn--lg" onClick={() => finish("asisten", null)}>
                                    {t.later}
                                </button>
                                <button type="submit" className="btn btn--primary btn--lg" disabled={loading}>
                                    {loading ? t.kodeD.checking : t.setBtn}
                                </button>
                            </div>
                        </form>
                    )}

                    {stage === "welcome" && welcome && (
                        <div className="login9__f">
                            {welcome.sesi ? (
                                <div className="login9__two">
                                    <div className="login9__kotak">
                                        <b>{t.modul(welcome.sesi.modul)}</b>
                                        <span className="small">{MODUL_NAMA[welcome.sesi.modul]}</span>
                                    </div>
                                    <div className="login9__kotak">
                                        <b
                                            style={
                                                welcome.kelompok
                                                    ? { color: `var(--group-${tampil(welcome.kelompok)})` }
                                                    : undefined
                                            }
                                        >
                                            {welcome.kelompok
                                                ? t.group(welcome.kelompok, KELOMPOK_NAMA[tampil(welcome.kelompok)])
                                                : "-"}
                                        </b>
                                        <span className="small">
                                            {t.asistenL(welcome.asisten ? namaAsisten(welcome.asisten) : t.belumAda)}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <p className="m-0 text-muted">{welcome.lihat ? t.lihatBanner : t.noSession}</p>
                            )}
                            <button
                                type="button"
                                className="btn btn--primary btn--lg"
                                onClick={() =>
                                    welcome.sesi
                                        ? finish(
                                              "praktikan",
                                              welcome.sesi.kelas ?? null,
                                              `/modules/${welcome.sesi.modul}?step=setup`,
                                          )
                                        : finish("praktikan", null)
                                }
                            >
                                {welcome.sesi ? t.go : keDasbor ? t.goDash : t.lanjut}
                            </button>
                        </div>
                    )}
                </section>
            </div>

            <TujuanMasukDialog
                open={tujuanBuka}
                onClose={() => setTujuanBuka(false)}
                lang={lang}
                t={t.tujuanD}
                busy={loading}
                onPilih={(v) => {
                    setTujuan(v);
                    setTujuanBuka(false);
                    void masuk(undefined, v);
                }}
            />
            <KodeSesiDialog
                open={kodeBuka}
                onClose={() => {
                    // Backing out of the code is backing out of joining: ask again. The page closing it is not.
                    if (kodeBuka) setTujuan(null);
                    setKodeBuka(false);
                }}
                lang={lang}
                t={t.kodeD}
                sisaPercobaan={kodeSt.sisa}
                sisaDetik={kodeSt.detik}
                pesan={kodeSt.pesan}
                busy={loading}
                onSubmit={(k) => void masuk(k, "praktikum")}
            />
        </div>
    );
}
