/**
 * The Self-host upgrade card on the Server page (10 Nov 2026, the Pencipta only) and in ZSH's Sistem. The website runs on
 * the lab PC, so putting a new version on it used to mean opening SSH there. This card does it from the
 * browser: Check for updates, Upgrade (hold to confirm), and Roll back to an earlier build.
 *
 * The page only asks; the work runs on the PC in a separate job (api/upgrade/[aksi].ts and
 * deploy/upgrade-job.mjs). A new build that does not come up is replaced by the previous one by
 * itself. A rollback goes only to a build that ran through this card, so the card never goes away.
 * The page reconnects on its own while the site restarts for a few seconds.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import StateView from "../ui/StateView";
import { VERSION } from "../../lib/versi";
import HoldButton from "../ui/HoldButton";
import { dict, titikDua } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { samaSha } from "../../../deploy/upgrade-lib.mjs";
import type { Release, UpgradeLatest, UpgradeStatus } from "../../../deploy/upgrade-lib.mjs";
import { Paged } from "../ui/Pager";
import { S } from "./strings";

interface Answer {
    ok: true;
    enabled: boolean;
    host: string;
    build: string | null;
    busy: boolean;
    status: UpgradeStatus | null;
    latest: UpgradeLatest | null;
    rollback: Release[];
    log: string[];
    examLive: boolean;
    sessionLive: boolean;
}

const T = dict({
    id: {
        title: "Upgrade Website",
        lead: "Pasang versi terbaru situs di PC lab, atau kembali ke versi sebelumnya, tanpa buka SSH.",
        running: "sedang jalan",
        on: "di",
        idle: "Siap",
        working: "Sedang bekerja",
        done: "Selesai",
        failed: "Gagal",
        notSetUp: "Belum dipasang di mesin ini. Pemasangan sekali jalan ada di DEPLOY.md bagian 7.",
        checkTitle: "Versi terbaru",
        checkedAt: (t: string) => `Dicek ${t}`,
        neverChecked: "Belum dicek.",
        upToDate: "Sudah versi terbaru.",
        checkFirst: "Cek pembaruan dulu.",
        ahead: (n: number) => `${n} perubahan baru di main`,
        check: "Cek Pembaruan",
        upgrade: "Tahan untuk Upgrade",
        upgradeHint:
            "Membangun versi baru dulu (2 sampai 4 menit), lalu situs mulai ulang sekitar 3 detik. Kalau gagal, versi lama dipasang lagi otomatis.",
        blockedExam: "Ada ruang ujian yang sedang jalan. Upgrade menunggu sampai selesai.",
        blockedSession: "Ada sesi praktikum yang sedang jalan. Upgrade menunggu sampai selesai.",
        blockedBusy: "Masih ada pekerjaan berjalan.",
        rollbackTitle: "Kembali ke versi sebelumnya",
        rollbackNone: "Belum ada versi untuk kembali. Daftarnya terisi setelah upgrade pertama lewat tombol ini.",
        rollbackHint: "Hanya versi yang pernah jalan lewat tombol ini, supaya tombolnya sendiri tidak hilang.",
        rollback: "Tahan untuk Kembali",
        seed: "versi saat tombol dipasang",
        viaDeploy: "upgrade",
        viaRollback: "rollback",
        logTitle: "Catatan pekerjaan",
        reconnecting: "Situs sedang mulai ulang. Halaman ini tersambung lagi sendiri.",
        asked: "Permintaan terkirim. Pekerjaannya mulai sebentar lagi.",
        fail: "Belum bisa mengirim permintaan. Coba lagi.",
        kode: {
            sedang_jalan: "Masih ada pekerjaan berjalan.",
            sedang_ujian: "Ada ruang ujian yang sedang jalan.",
            sedang_sesi: "Ada sesi praktikum yang sedang jalan.",
            belum_terpasang: "Belum dipasang di mesin ini.",
            bukan_tujuan_rollback: "Versi itu tidak bisa dipakai untuk rollback.",
            tanpa_hak: "Hanya Pencipta yang bisa memakai ini.",
        } as Record<string, string>,
    },
    en: {
        title: "Website Upgrade",
        lead: "Put the newest version of the site on the lab PC, or go back to an earlier one, without opening SSH.",
        running: "is running",
        on: "on",
        idle: "Ready",
        working: "Working",
        done: "Done",
        failed: "Failed",
        notSetUp: "Not set up on this machine yet. The one-time setup is in DEPLOY.md section 7.",
        checkTitle: "Latest version",
        checkedAt: (t: string) => `Checked ${t}`,
        neverChecked: "Not checked yet.",
        upToDate: "Already the newest version.",
        checkFirst: "Check for updates first.",
        ahead: (n: number) => `${n} newer change${n === 1 ? "" : "s"} on main`,
        check: "Check for Updates",
        upgrade: "Hold to Upgrade",
        upgradeHint:
            "Builds the new version first (2 to 4 minutes), then the site restarts for about 3 seconds. If it fails, the old version is put back by itself.",
        blockedExam: "An exam room is running. The upgrade waits until it is over.",
        blockedSession: "A practicum session is running. The upgrade waits until it is over.",
        blockedBusy: "A job is still running.",
        rollbackTitle: "Go back to an earlier version",
        rollbackNone: "Nothing to go back to yet. The list fills in after the first upgrade through this button.",
        rollbackHint: "Only versions that ran through this button, so the button itself never goes away.",
        rollback: "Hold to Go Back",
        seed: "the version when the button was added",
        viaDeploy: "upgrade",
        viaRollback: "rollback",
        logTitle: "Job log",
        reconnecting: "The site is restarting. This page reconnects by itself.",
        asked: "Request sent. The job starts in a moment.",
        fail: "Couldn't send the request. Please try again.",
        kode: {
            sedang_jalan: "A job is still running.",
            sedang_ujian: "An exam room is running.",
            sedang_sesi: "A practicum session is running.",
            belum_terpasang: "Not set up on this machine yet.",
            bukan_tujuan_rollback: "That version can't be used for a rollback.",
            tanpa_hak: "Only the Pencipta can use this.",
        } as Record<string, string>,
    },
});

const LOCALE: Record<Lang, string> = { id: "id-ID", en: "en-GB" };
const when = (ms: number, lang: Lang) =>
    titikDua(
        new Date(ms).toLocaleString(LOCALE[lang], {
            timeZone: "Asia/Jakarta",
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
        }),
    );

type Aksi = "check" | "deploy" | "rollback";
/** How the card reaches the PC: the Server page's own route, or ZSH behind its locks. */
export interface Jalur {
    status(): Promise<Answer | { ok: false }>;
    minta(aksi: Aksi, ref?: string): Promise<{ ok: boolean; kode?: string }>;
}
const JALUR_SERVER: Jalur = {
    status: () => fetch("/api/upgrade/status", { headers: { Accept: "application/json" } }).then((r) => r.json()),
    minta: (aksi, ref) =>
        fetch(`/api/upgrade/${aksi}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(ref ? { ref } : {}),
        }).then((r) => r.json()),
};

/**
 * The job's state lives in files on the PC, not in database rows, so no live-update topic can announce a
 * change. The card asks itself: every 3 s while a job runs (the site restarts in the middle of it, so a
 * failed ask keeps the last answer), every 20 s otherwise, and never while the tab is hidden.
 */
function useJobStatus(jalur: Jalur): { data: Answer | null; errors: number; refresh: () => void } {
    const [data, setData] = useState<Answer | null>(null);
    const [errors, setErrors] = useState(0);
    const busy = useRef(false);
    const load = useCallback(async () => {
        try {
            const a = await jalur.status();
            if (!a.ok) throw new Error("refused");
            busy.current = a.busy;
            setData(a);
            setErrors(0);
        } catch {
            setErrors((n) => n + 1);
        }
    }, [jalur]);
    useEffect(() => {
        let lalu = 0;
        const tik = () => {
            if (document.hidden || (!busy.current && Date.now() - lalu < 19_000)) return;
            lalu = Date.now();
            void load();
        };
        tik();
        const id = setInterval(tik, 3000);
        return () => clearInterval(id);
    }, [load]);
    return { data, errors, refresh: () => void load() };
}

export default function WebUpgrade({ lang, jalur = JALUR_SERVER }: { lang: Lang; jalur?: Jalur }) {
    const t = T[lang];
    const poll = useJobStatus(jalur);
    const d = poll.data;
    const [sending, setSending] = useState(false);

    async function ask(aksi: Aksi, ref?: string) {
        setSending(true);
        const j = await jalur.minta(aksi, ref).catch(() => ({ ok: false, kode: undefined }));
        if (j.ok) window.Toast?.show(t.asked, "ok");
        else window.Toast?.show((j.kode && t.kode[j.kode]) || t.fail, "danger");
        setSending(false);
        poll.refresh();
    }

    // The log of the last job stays open when it ends: a failure is read there.
    const pernah = useRef(false);
    if (!d)
        return (
            <section className="card web10">
                <StateView
                    kind={poll.errors ? "error" : "loading"}
                    title={poll.errors ? S[lang].fail : t.title}
                    action={
                        poll.errors > 0 && (
                            <button type="button" className="btn btn--small" onClick={poll.refresh}>
                                {S[lang].retry}
                            </button>
                        )
                    }
                />
            </section>
        );

    const st = d.status;
    const running = d.busy && st?.state === "running";
    if (running) pernah.current = true;
    const [tone, state] = running
        ? (["warn", t.working] as const)
        : st?.state === "failed"
          ? (["danger", t.failed] as const)
          : st?.state === "ok"
            ? (["ok", t.done] as const)
            : (["muted", t.idle] as const);
    const blocked = d.busy ? t.blockedBusy : d.examLive ? t.blockedExam : d.sessionLive ? t.blockedSession : null;
    // The last check only counts for the build that runs now; after a manual deploy it is out of date.
    const fresh = !!d.latest && samaSha(d.latest.current, d.build);
    const ahead = fresh ? (d.latest?.ahead ?? []) : [];
    // Why Upgrade cannot be pressed: a job or an exam first, then nothing new, or nothing checked yet.
    const reason = blocked ?? (!fresh ? t.checkFirst : ahead.length === 0 ? t.upToDate : null);
    const kabar = running ? `${st.step}${poll.errors > 0 ? ` · ${t.reconnecting}` : ""}` : st?.message;

    return (
        <section className="card web10 @container" aria-labelledby="web-h">
            <div className="card__head">
                <div>
                    <h2 id="web-h">{t.title}</h2>
                    <p className="small">{t.lead}</p>
                </div>
                <Badge tone={tone}>{state}</Badge>
            </div>
            {!d.enabled ? (
                <p className="note note--warn">{t.notSetUp}</p>
            ) : (
                <>
                    {kabar && (
                        <p
                            className={`note web10__job${!running && st?.state === "failed" ? " note--warn" : ""}`}
                            role="status"
                        >
                            {kabar}
                        </p>
                    )}
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 @min-[760px]:grid-cols-2 @min-[760px]:gap-12">
                        <div className="web10__col">
                            <h3 className="h3">{t.checkTitle}</h3>
                            <p className="web10__v">
                                <b>v{VERSION}</b> {t.running} {t.on} {d.host}{" "}
                                <span className="small mono">{d.build ?? "?"}</span>
                            </p>
                            <p className="small">
                                {d.latest ? t.checkedAt(when(d.latest.fetchedAt, lang)) : t.neverChecked}
                                {ahead.length > 0 && ` · ${t.ahead(ahead.length)}`}
                            </p>
                            {ahead.length > 0 && (
                                <Paged items={ahead} id="web-commit" size={5} lang={lang}>
                                    {(hal) => (
                                        <ul className="web10__new small">
                                            {hal.map((c) => (
                                                <li key={c.sha}>
                                                    <b>{c.versi ? `v${c.versi}` : c.sha}</b> {c.subject}{" "}
                                                    {c.versi && <span className="mono">{c.sha.slice(0, 7)}</span>}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </Paged>
                            )}
                            <div className="acts">
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={sending || d.busy}
                                    onClick={() => void ask("check")}
                                >
                                    <ArrowsClockwiseIcon aria-hidden="true" />
                                    {t.check}
                                </button>
                                <HoldButton
                                    label={t.upgrade}
                                    disabled={sending || !!reason}
                                    onHeld={() => void ask("deploy")}
                                />
                            </div>
                            <p className="small web10__why">{reason ?? t.upgradeHint}</p>
                        </div>
                        <div className="web10__col">
                            <h3 className="h3">{t.rollbackTitle}</h3>
                            {d.rollback.length === 0 ? (
                                <p className="small">{t.rollbackNone}</p>
                            ) : (
                                <>
                                    <Paged items={d.rollback} id="web-mundur" size={5} lang={lang}>
                                        {(hal) => (
                                            <ul className="rows web10__old">
                                                {hal.map((r) => (
                                                    <li key={r.sha}>
                                                        <span>
                                                            <b>{r.versi ? `v${r.versi}` : r.sha}</b>{" "}
                                                            <span className="small">
                                                                {r.versi && `${r.sha.slice(0, 7)} · `}
                                                                {r.action === "seed"
                                                                    ? t.seed
                                                                    : `${r.action === "rollback" ? t.viaRollback : t.viaDeploy} · ${when(r.at, lang)}`}
                                                            </span>
                                                        </span>
                                                        <HoldButton
                                                            label={t.rollback}
                                                            ms={1500}
                                                            disabled={sending || d.busy}
                                                            onHeld={() => void ask("rollback", r.sha)}
                                                        />
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </Paged>
                                    <p className="small">{t.rollbackHint}</p>
                                </>
                            )}
                        </div>
                    </div>
                    {d.log.length > 0 && (
                        <details className="web10__log" open={pernah.current || undefined}>
                            <summary>{t.logTitle}</summary>
                            <pre className="out10 mono" tabIndex={0}>
                                {d.log.join("\n")}
                            </pre>
                        </details>
                    )}
                </>
            )}
        </section>
    );
}
