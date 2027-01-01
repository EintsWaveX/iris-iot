/**
 * Data Semester (2026-10-10): the retention rule in Laporan. Practicum
 * records live one semester; on the first day of the next one everything
 * before it is deleted (api/_lib/retensi.ts). The dialog lists what each
 * semester still holds and lets the Admin tier delete a finished semester
 * early, after typing its name. A banner warns every Asisten in the two
 * weeks before an automatic deletion, so exports happen in time.
 */
import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import { dict, getJson, jamMenit, postJson, tanggalPanjang } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import Badge from "../v2/Badge";
import Dialog from "../v2/Dialog";
import Field from "../v2/Field";
import StateView from "../v2/StateView";
import { tanggalWib } from "./data";
import { Paged } from "../ui/Pager";

interface Catatan {
    batas: string;
    pada: string;
    oleh: string;
    otomatis: boolean;
}

interface Retensi {
    ok: boolean;
    sekarang: string;
    batas: string;
    berikut: string;
    terakhir: Catatan | null;
    semester: string[];
    boleh: boolean;
}

const T = dict({
    id: {
        open: "Data Semester",
        title: "Data Semester",
        rule: (hapus: string, label: string) =>
            `Catatan praktikum disimpan satu semester. Pada ${hapus}, semua data ${label} terhapus otomatis: sesi, kehadiran, jawaban, nilai, umpan balik, honor, laporan tertulis, jadwal dan log.`,
        export: "Ekspor yang masih kamu perlukan dari Laporan sebelum tanggal itu.",
        last: (pada: string, oleh: string, batas: string) =>
            `Terakhir dihapus ${pada} oleh ${oleh}: semua data sebelum ${batas}.`,
        system: "sistem",
        now: "Semester Berjalan",
        held: "Masih Tersimpan",
        remove: "Hapus",
        loading: "Memuat data semester",
        loadFail: "Data semester belum bisa dimuat.",
        again: "Coba Lagi",
        onlyAdmin: "Hanya Admin yang bisa menghapus lebih awal.",
        typeTitle: (label: string) => `Hapus Semua Data ${label}`,
        typeBody: (label: string) =>
            `Ini tidak bisa dibatalkan. Semua data ${label} dan sebelumnya terhapus. Ketik "${label}" untuk melanjutkan.`,
        typeLabel: "Nama semester",
        confirm: "Hapus Sekarang",
        cancel: "Batal",
        done: (label: string) => `Data ${label} sudah dihapus.`,
        err: {
            sesi_berjalan: "Ada sesi yang sedang berjalan. Hapus setelah sesinya selesai.",
            konfirmasi_salah: "Nama semester belum cocok.",
            tidak_berhak: "Hanya Admin yang bisa menghapus.",
            semester_mendatang: "Semester ini belum berjalan.",
            lain: "Gagal menghapus. Coba lagi sebentar.",
        } as Record<string, string>,
        banner: (label: string, hapus: string) =>
            `Data ${label} terhapus otomatis ${hapus}. Ekspor yang masih kamu perlukan sebelum itu.`,
        none: "Tidak ada data semester yang tersimpan.",
        sem: (ganjil: boolean, a: number, b: number) => `${ganjil ? "Ganjil" : "Genap"} ${a}/${b}`,
    },
    en: {
        open: "Semester Data",
        title: "Semester Data",
        rule: (hapus: string, label: string) =>
            `Practicum records are kept for one semester. On ${hapus}, all ${label} data is deleted automatically: sessions, attendance, answers, scores, feedback, pay, written reports, the schedule and the logs.`,
        export: "Export what you still need from Reports before that date.",
        last: (pada: string, oleh: string, batas: string) =>
            `Last deleted ${pada} by ${oleh}: everything before ${batas}.`,
        system: "the system",
        now: "Current Semester",
        held: "Still Stored",
        remove: "Delete",
        loading: "Loading semester data",
        loadFail: "Semester data couldn't be loaded.",
        again: "Try Again",
        onlyAdmin: "Only an Admin can delete early.",
        typeTitle: (label: string) => `Delete All ${label} Data`,
        typeBody: (label: string) =>
            `This can't be undone. All ${label} data and everything older is deleted. Type "${label}" to go on.`,
        typeLabel: "Semester name",
        confirm: "Delete Now",
        cancel: "Cancel",
        done: (label: string) => `${label} data deleted.`,
        err: {
            sesi_berjalan: "A session is running. Delete after it ends.",
            konfirmasi_salah: "The semester name doesn't match yet.",
            tidak_berhak: "Only an Admin can delete.",
            semester_mendatang: "That semester hasn't started.",
            lain: "Couldn't delete. Try again in a moment.",
        } as Record<string, string>,
        banner: (label: string, hapus: string) =>
            `${label} data is deleted automatically on ${hapus}. Export what you still need before then.`,
        none: "No semester data is stored.",
        sem: (ganjil: boolean, a: number, b: number) => `${ganjil ? "Odd" : "Even"} ${a}/${b}`,
    },
});

/** "2026-ganjil" as the people say it: Ganjil 2026/2027 */
export function label(s: string, lang: Lang): string {
    const [y, j] = s.split("-");
    const n = Number(y);
    return j === "ganjil" ? T[lang].sem(true, n, n + 1) : T[lang].sem(false, n - 1, n);
}

/** What each semester still holds and when the next deletion is. */
export function useRetensi() {
    return usePoll(
        async () => {
            const d = await getJson<Retensi>("/api/session/retensi");
            if (!d.ok) throw new Error("retensi");
            return d;
        },
        300_000,
        true,
        ["sesi"],
        10_000,
    );
}

/** Shown in the two weeks before the automatic deletion. */
export function DataSemesterBanner({
    lang,
    s,
    hariIni,
    onOpen,
}: {
    lang: Lang;
    s: Retensi;
    hariIni: string;
    onOpen(): void;
}) {
    const t = T[lang];
    const sisa = (Date.parse(s.berikut) - Date.parse(hariIni)) / 86_400_000;
    if (sisa > 14 || sisa < 0) return null;
    return (
        <div className="gbanner gbanner--warn" role="status">
            <WarningIcon aria-hidden="true" />
            <span>{t.banner(label(s.sekarang, lang), tanggalPanjang(s.berikut, lang))}</span>
            <button type="button" className="btn btn--small" onClick={onOpen}>
                {t.open}
            </button>
        </div>
    );
}

export default function DataSemester({
    lang,
    poll,
    onClose,
}: {
    lang: Lang;
    poll: ReturnType<typeof useRetensi>;
    onClose(): void;
}) {
    const t = T[lang];
    const s = poll.data;
    const [pilih, setPilih] = useState<string | null>(null);
    const [ketik, setKetik] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const nama = pilih ? label(pilih, lang) : "";

    async function hapus() {
        if (ketik.trim().toLowerCase() !== nama.toLowerCase()) return setErr(t.err.konfirmasi_salah!);
        setBusy(true);
        setErr("");
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/retensi", {
            semester: pilih,
            konfirmasi: pilih,
        }).catch((): { ok: boolean; kode?: string } => ({ ok: false }));
        setBusy(false);
        if (!r.ok) return setErr(t.err[r.kode ?? "lain"] ?? t.err.lain!);
        window.Toast?.show(t.done(nama), "ok");
        onClose();
        location.reload();
    }
    const kembali = () => {
        setPilih(null);
        setKetik("");
        setErr("");
    };

    return (
        <Dialog
            open
            onClose={onClose}
            tahan={() => busy}
            title={pilih ? t.typeTitle(nama) : t.title}
            lang={lang}
            actions={
                pilih ? (
                    <>
                        <button type="button" className="btn dlg__left" disabled={busy} onClick={kembali}>
                            {t.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--danger"
                            disabled={busy || !ketik.trim()}
                            aria-busy={busy || undefined}
                            onClick={() => void hapus()}
                        >
                            {t.confirm}
                        </button>
                    </>
                ) : undefined
            }
        >
            {!s ? (
                <StateView
                    kind={poll.errors ? "error" : "loading"}
                    title={poll.errors ? t.loadFail : t.loading}
                    action={
                        poll.errors ? (
                            <button type="button" className="btn" onClick={() => void poll.refresh()}>
                                {t.again}
                            </button>
                        ) : undefined
                    }
                />
            ) : pilih ? (
                <>
                    <p>{t.typeBody(nama)}</p>
                    <Field label={t.typeLabel} error={err || undefined}>
                        <input value={ketik} autoComplete="off" onChange={(e) => setKetik(e.target.value)} />
                    </Field>
                </>
            ) : (
                <>
                    <p>{t.rule(tanggalPanjang(s.berikut, lang), label(s.sekarang, lang))}</p>
                    <p className="small muted">
                        {t.export}{" "}
                        {s.terakhir &&
                            t.last(
                                `${tanggalPanjang(tanggalWib(s.terakhir.pada), lang)} ${jamMenit(s.terakhir.pada)}`,
                                s.terakhir.otomatis ? t.system : s.terakhir.oleh,
                                tanggalPanjang(s.terakhir.batas, lang),
                            )}
                    </p>
                    {s.semester.length === 0 ? (
                        <p className="muted">{t.none}</p>
                    ) : (
                        <Paged items={[...s.semester].reverse()} id="data-semester" size={5} lang={lang}>
                            {(hal) => (
                                <ul className="ds11">
                                    {hal.map((k) => (
                                        <li key={k}>
                                            <b>{label(k, lang)}</b>
                                            <Badge tone={k === s.sekarang ? "muted" : "warn"}>
                                                {k === s.sekarang ? t.now : t.held}
                                            </Badge>
                                            {s.boleh && (
                                                <button
                                                    type="button"
                                                    className="btn btn--danger btn--small"
                                                    onClick={() => setPilih(k)}
                                                >
                                                    {t.remove}
                                                </button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Paged>
                    )}
                    {!s.boleh && <p className="small muted">{t.onlyAdmin}</p>}
                </>
            )}
        </Dialog>
    );
}
