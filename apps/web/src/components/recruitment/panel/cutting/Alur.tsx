/** The head of a Cutting: where it stands (Usulan, Terkunci, Diumumkan), the one next act, and what is seldom needed under "Lainnya". */
import { useState } from "react";
import { CaretDownIcon, CheckIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { useTick } from "../../../../lib/app";
import { selisihJam } from "../../../../lib/clock";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { bukaKunciTampil, kunciTertutup, tally } from "../../../../lib/recruitment/admission/cutting";
import type { CutLock, CutRowView, CutStage, LockResponse } from "../../../../lib/recruitment/types";
import Menu, { Baris } from "../../../reports/home/Menu";
import Confirm from "../../../ui/Confirm";
import Dialog from "../../../ui/Dialog";
import HoldButton from "../../../ui/HoldButton";
import { REC } from "../../recruitmentStrings";
import { S2 } from "../../s2Strings";
import { saat } from "../../waktu";
import { RK } from "../iv/mengajar/rekapKata";
import { RT } from "../tubes/rekapKata";
import RollbackDialog, { ringkasCounts } from "../rollback/RollbackDialog";
import { RB } from "../rollback/rollbackStrings";
import { CS } from "./cutStrings";

const dua = (n: number) => String(n).padStart(2, "0");

/** "Terbuka dalam 2 hari 03:12:09." by the server's clock. */
function Dalam({ ke, lang }: { ke: string; lang: Lang }) {
    const s = Math.max(0, Math.floor((Date.parse(ke) - useTick(1000) - selisihJam()) / 1000));
    const h = Math.floor(s / 86400);
    const t = REC[lang].count;
    return (
        <span className="tabular-nums">
            {CS[lang].dalam(
                `${h ? `${h} ${h === 1 ? t.day : t.days} ` : ""}${dua(Math.floor((s % 86400) / 3600))}:${dua(Math.floor((s % 3600) / 60))}:${dua(s % 60)}`,
            )}
        </span>
    );
}

type Buka = "kunci" | "lepas" | "kosong" | "segel" | "tarik" | null;

export default function Alur(p: {
    lang: Lang;
    stage: CutStage;
    rows: CutRowView[];
    lock: CutLock;
    ketua: boolean;
    /** Mengajar: without its recap there is nothing to lock */
    belum: boolean;
    /** Each opens its dialog; left out without the right. */
    onAtur?: () => void;
    onTeks?: () => void;
    /** Shows only the ones still on Tahan, or without a proposal. */
    onLihat(f: "tahan" | "belum"): void;
    onUbah(): void;
}) {
    const { lang, stage, rows, lock, ketua } = p;
    const c = CS[lang],
        t = S2[lang].cut,
        r = RB[lang],
        tahap = t.stageName[stage];
    const [buka, setBuka] = useState<Buka>(null);
    const [sibuk, setSibuk] = useState(false);
    const tutup = () => setBuka(null);
    // Somebody added after the lock leaves the stage locked for the others.
    const terkunci = lock.locked || lock.sisa > 0,
        dibuka = terkunci && lock.revealed;
    const di = dibuka ? 2 : terkunci ? 1 : 0;
    const waktu = (iso: string) => `${saat(iso, lang)} WIB`;
    const amplop = lock.revealAt ?? lock.defaultRevealAt;
    const hitung = tally(rows.filter((x) => !x.locked));

    async function kunci() {
        setSibuk(true);
        const x = await recPost<LockResponse>("lock", { stage });
        setSibuk(false);
        if (isFail(x))
            window.Toast?.show(
                x.kode === "rekap_belum"
                    ? (stage === "tubes" ? RT : RK)[lang].cutting.kunci
                    : x.kode === "ada_tahan"
                      ? t.heldFail(Number(x.tahan) || hitung.tahan)
                      : x.kode === "tanpa_pengumuman"
                        ? t.noAnnounce
                        : x.kode === "belum_lengkap" && (x.missing || hitung.belum)
                          ? c.missing(Number(x.missing) || hitung.belum)
                          : t.lockFail,
                "danger",
            );
        else {
            tutup();
            window.Toast?.show(t.locked(tahap, waktu(x.revealAt ?? "")), "ok");
        }
        p.onUbah();
    }
    /** A question answered yes: sends it, says how it went, and shuts only when it worked. */
    async function kirim<T extends { ok: true }>(aksi: string, gagal: string, jadi: (x: T) => void) {
        setSibuk(true);
        const x = await recPost<T>(aksi, { stage });
        setSibuk(false);
        if (isFail(x)) window.Toast?.show(RB[lang].blocked[x.kode]?.(0) ?? gagal, "danger");
        else {
            tutup();
            jadi(x);
        }
        p.onUbah();
    }

    const lain: [string, () => void][] = [
        ...(p.onAtur ? [[c.start, p.onAtur] as [string, () => void]] : []),
        ...(p.onTeks ? [[c.words, p.onTeks] as [string, () => void]] : []),
        ...(ketua && !terkunci && rows.some((x) => x.proposal)
            ? [[r.clear.button, () => setBuka("kosong")] as [string, () => void]]
            : []),
        ...(ketua && dibuka && lock.opened > 0
            ? [[r.seal.button, () => setBuka("segel")] as [string, () => void]]
            : []),
        ...(ketua && dibuka && !bukaKunciTampil(terkunci, dibuka) && stage !== "penerimaan"
            ? [[r.unlock.button, () => setBuka("tarik")] as [string, () => void]]
            : []),
    ];
    const perluKunci = rows.length > 0 && !lock.locked && !p.belum;

    return (
        <div className="pan-cut__h">
            <div>
                <ol className="pan-alur" aria-label={c.railLabel}>
                    {c.rail.map((x, i) => (
                        <li
                            key={x}
                            data-st={i < di ? "sudah" : i === di ? "kini" : undefined}
                            aria-current={i === di ? "step" : undefined}
                        >
                            <i aria-hidden="true">{i < di ? <CheckIcon /> : i + 1}</i>
                            <span>{x}</span>
                        </li>
                    ))}
                </ol>
                <p className="small">
                    {dibuka ? (
                        <>
                            {t.announced(waktu(lock.revealAt!))}.{" "}
                            {c.opened(lock.opened, rows.filter((x) => x.locked).length)}
                        </>
                    ) : terkunci ? (
                        <>
                            {t.lockedBy(lock.lockedBy ?? "", lock.lockedAt ? waktu(lock.lockedAt) : "")}.{" "}
                            {lock.revealAt && c.opensAt(waktu(lock.revealAt))}{" "}
                            {lock.revealAt && <Dalam ke={lock.revealAt} lang={lang} />}
                        </>
                    ) : (
                        <>
                            {c.open} {amplop ? c.opensAt(waktu(amplop)) : t.noAnnounce}
                        </>
                    )}
                    {lock.sisa > 0 && <b> {c.late(lock.sisa)}</b>}
                </p>
            </div>
            <div className="acts">
                {!ketua && !lock.locked && <span className="small">{t.lockOnly}</span>}
                {ketua && bukaKunciTampil(terkunci, dibuka) && (
                    <button type="button" className="btn" onClick={() => setBuka("lepas")}>
                        {t.unlock}
                    </button>
                )}
                {dibuka && !bukaKunciTampil(terkunci, dibuka) && lock.locked && (
                    <span className="small">{c.final}</span>
                )}
                {lain.length > 0 && (
                    <Menu
                        label={c.more}
                        align="end"
                        pemicu={
                            <button type="button" className="btn">
                                {c.more}
                                <CaretDownIcon aria-hidden="true" />
                            </button>
                        }
                    >
                        {(shut) =>
                            lain.map(([label, f]) => (
                                <Baris
                                    key={label}
                                    onClick={() => {
                                        shut();
                                        f();
                                    }}
                                >
                                    {label}
                                </Baris>
                            ))
                        }
                    </Menu>
                )}
                {ketua && perluKunci && (
                    <button type="button" className="btn btn--primary" onClick={() => setBuka("kunci")}>
                        <LockSimpleIcon aria-hidden="true" />
                        {lock.sisa > 0 ? c.lockLate : c.lock}
                    </button>
                )}
            </div>

            {buka === "kunci" && (
                <Dialog
                    open
                    onClose={tutup}
                    title={c.lockTitle(tahap)}
                    sub={
                        !amplop
                            ? t.noAnnounce
                            : lock.sisa > 0
                              ? dibuka
                                  ? c.lateNow
                                  : c.lateBody(waktu(amplop))
                              : c.lockBody(waktu(amplop))
                    }
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn dlg__left" onClick={tutup}>
                                {c.cancel}
                            </button>
                            <HoldButton
                                label={c.hold}
                                utama
                                ms={1600}
                                disabled={
                                    sibuk ||
                                    kunciTertutup({
                                        baris: hitung.total,
                                        missing: hitung.belum,
                                        adaWaktu: !!amplop,
                                        tahan: hitung.tahan,
                                    })
                                }
                                onHeld={() => void kunci()}
                            />
                        </>
                    }
                >
                    <dl className="figs pan-cut__figs">
                        <div>
                            <dt>{c.figs.lolos}</dt>
                            <dd>{hitung.lolos}</dd>
                        </div>
                        <div>
                            <dt>{c.figs.gagal}</dt>
                            <dd>{hitung.gagal}</dd>
                        </div>
                    </dl>
                    {hitung.tahan + hitung.belum > 0 && (
                        <ul className="pan-sisa">
                            {(["tahan", "belum"] as const)
                                .filter((f) => hitung[f] > 0)
                                .map((f) => (
                                    <li key={f}>
                                        {f === "tahan" ? c.held(hitung.tahan) : c.missing(hitung.belum)}{" "}
                                        <button
                                            type="button"
                                            className="linkbtn"
                                            onClick={() => {
                                                tutup();
                                                p.onLihat(f);
                                            }}
                                        >
                                            {t.show}
                                        </button>
                                    </li>
                                ))}
                        </ul>
                    )}
                </Dialog>
            )}
            {buka === "lepas" && (
                <Confirm
                    title={t.unlockTitle}
                    body={t.unlockBody(amplop ? waktu(amplop) : "")}
                    no={c.cancel}
                    yes={t.unlock}
                    busy={sibuk}
                    lang={lang}
                    onNo={tutup}
                    onYes={() => void kirim("unlock", t.lockFail, () => window.Toast?.show(t.unlockDone, "warn"))}
                />
            )}
            {buka === "segel" && (
                <Confirm
                    title={r.seal.title}
                    body={r.seal.body}
                    no={c.cancel}
                    yes={r.seal.run}
                    busy={sibuk}
                    lang={lang}
                    onNo={tutup}
                    onYes={() =>
                        void kirim<{ ok: true; sealed: number }>("envelope-reset", r.failed, (x) =>
                            window.Toast?.show(
                                x.sealed ? r.seal.done(x.sealed) : r.seal.none,
                                x.sealed ? "ok" : "warn",
                            ),
                        )
                    }
                />
            )}
            {buka === "tarik" && (
                <RollbackDialog
                    open
                    onOpenChange={tutup}
                    lang={lang}
                    aksi="cut-unlock-force"
                    body={{ stage }}
                    title={r.unlock.title(tahap)}
                    intro={r.unlock.intro(tahap)}
                    kata={stage}
                    jalankan={r.unlock.run}
                    selesai={r.unlock.done}
                    ringkas={ringkasCounts as never}
                    onDone={p.onUbah}
                />
            )}
            {buka === "kosong" && (
                <RollbackDialog
                    open
                    onOpenChange={tutup}
                    lang={lang}
                    aksi="cut-clear"
                    body={{ stage }}
                    title={r.clear.title(tahap)}
                    intro={r.clear.intro}
                    kata={stage}
                    jalankan={r.clear.run}
                    selesai={r.clear.done}
                    onDone={p.onUbah}
                />
            )}
        </div>
    );
}
