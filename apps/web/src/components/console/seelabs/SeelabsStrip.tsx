/** The SeeLabs strip under a sent group: where
 *  the robot's save stands, Antre, Diproses, Disimpan, Terverifikasi, or why
 *  it stopped, with Coba Lagi and the Token Khusus field. Every group of the
 *  page shares one poll of the session's robot jobs. */
import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import { getJson, jamMenit, pageLang, postJson } from "../../../lib/app";
import { usePollBersama } from "../../../lib/hooks";
import { RB } from "./robotStrings";

interface TugasRobot {
    id: number;
    jenis: string;
    kelompok: number | null;
    klp: string | null;
    status: "antre" | "diambil" | "selesai" | "gagal" | "batal";
    percobaan: number;
    galat: string | null;
    rinci?: string | null;
    jalanPada: string;
}

/** The newest job of each KLP for one group, oldest KLP first. */
function tugasKelompok(semua: TugasRobot[], nomor: number): TugasRobot[] {
    const per = new Map<string, TugasRobot>();
    for (const t of semua)
        if (t.jenis === "nilai" && t.kelompok === nomor && t.status !== "batal" && !per.has(t.klp ?? ""))
            per.set(t.klp ?? "", t);
    return [...per.values()].sort((a, b) => Number(a.klp) - Number(b.klp));
}

function useRobotSesi(sesiId: number | null) {
    return usePollBersama(
        `robot-sesi-${sesiId}`,
        () => getJson<{ ok: boolean; nyala: boolean; tugas: TugasRobot[] }>(`/api/session/robot?sesiId=${sesiId}`),
        60_000,
        sesiId !== null,
        ["seelabs"],
    );
}

const LANGKAH = (t: TugasRobot) => (t.status === "selesai" ? 4 : t.status === "diambil" ? 1 : 0);

export default function SeelabsStrip({ sesiId, nomor }: { sesiId: number; nomor: number }) {
    const lang = pageLang();
    const r = RB[lang];
    const { data, refresh } = useRobotSesi(sesiId);
    const [token, setToken] = useState("");
    const [busy, setBusy] = useState(false);
    const jobs = data?.ok ? tugasKelompok(data.tugas, nomor) : [];
    if (!jobs.length) return null;

    // The slowest KLP sets the strip; a failure anywhere shows first.
    const gagal = jobs.find((j) => j.status === "gagal");
    const langkah = Math.min(...jobs.map(LANGKAH));
    const tunggu = jobs.find((j) => j.status === "antre" && j.galat);

    async function kirim(aksi: "ulang" | "token", id: number) {
        setBusy(true);
        const res = await postJson<{ ok: boolean }>("/api/session/robot", {
            aksi,
            tugasId: id,
            ...(aksi === "token" ? { token: token.trim() } : {}),
        }).catch(() => ({ ok: false }));
        setBusy(false);
        window.Toast?.show(res.ok ? r.queued : r.failed, res.ok ? "ok" : "danger");
        if (res.ok) setToken("");
        refresh();
    }

    const label = gagal ? r.job.gagal : langkah >= 4 ? r.job.selesai : r.steps[Math.min(langkah, 3)];
    const warna = (i: number) =>
        langkah >= 4 || i < langkah
            ? "text-ok"
            : i > langkah
              ? "text-faint *:first:bg-surface-3"
              : gagal
                ? "text-danger"
                : "text-accent-bright *:first:bg-accent";
    return (
        <div
            className="grid gap-3 p-3 min-[520px]:py-3.5 min-[520px]:px-4 rounded-ctl border border-hairline bg-surface-1"
            role="status"
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-h-10">
                <span className="t-label text-muted">{r.strip}</span>
                <b className="min-w-0 flex-1">
                    {label}
                    {jobs.length > 1 && (
                        <span className="text-muted text-[0.8rem]"> · KLP {jobs.map((j) => j.klp).join(", ")}</span>
                    )}
                </b>
            </div>
            <ol className="grid grid-cols-4 gap-1.5 min-[520px]:gap-2" aria-label={label}>
                {r.steps.map((s, i) => (
                    <li key={s} className={`grid gap-1.5 ${warna(i)}`}>
                        <i className="block h-1.5 rounded-pill bg-current transition-colors duration-200" />
                        <span className="text-[0.82rem] font-semibold text-center [overflow-wrap:anywhere] max-[519px]:hidden">
                            {s}
                        </span>
                    </li>
                ))}
            </ol>
            {tunggu && !gagal && (
                <span className="text-muted text-[0.8rem]">
                    {r.err[tunggu.galat!] ?? ""} {r.retryAt(jamMenit(tunggu.jalanPada, lang))}
                </span>
            )}
            {gagal && (
                <>
                    <div className="gbanner gbanner--danger">
                        <WarningIcon aria-hidden="true" />
                        <span>
                            {r.err[gagal.galat ?? "bentuk_berubah"] ?? r.failed}
                            {gagal.galat === "seelabs_menolak" && gagal.rinci ? ` "${gagal.rinci}"` : ""}
                        </span>
                    </div>
                    {gagal.galat === "butuh_token" || gagal.galat === "token_salah" ? (
                        <>
                            <form
                                className="grid items-end gap-2.5 min-[520px]:grid-cols-[minmax(0,1fr)_auto]"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    void kirim("token", gagal.id);
                                }}
                            >
                                <label className="fld">
                                    <span className="t-label">{r.tokenLabel}</span>
                                    <input
                                        className="mono"
                                        value={token}
                                        placeholder={r.tokenPh}
                                        autoComplete="off"
                                        spellCheck={false}
                                        onChange={(e) => setToken(e.target.value)}
                                    />
                                </label>
                                <button
                                    type="submit"
                                    className="btn btn--primary"
                                    disabled={busy || token.trim().length < 3}
                                >
                                    {r.tokenSend}
                                </button>
                            </form>
                            {/* The list opens without a token once the schedule is right. */}
                            <div className="grid">
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={busy}
                                    onClick={() => void kirim("ulang", gagal.id)}
                                >
                                    {r.tryAgain}
                                </button>
                            </div>
                        </>
                    ) : gagal.galat !== "ditolak" && gagal.galat !== "segel_rusak" ? (
                        <div className="grid">
                            <button
                                type="button"
                                className="btn"
                                disabled={busy}
                                onClick={() => void kirim("ulang", gagal.id)}
                            >
                                {r.tryAgain}
                            </button>
                        </div>
                    ) : null}
                </>
            )}
        </div>
    );
}
