/**
 * Pembaruan: what the agent says is installed against what is newest (the bundle CI built, signed and published; the PC's own
 * packages). The three bundle rows install the one signed bundle, so they share one button; root on the PC checks the
 * signature first. Never during a session. Below it, installing the agent again.
 */
import { useState } from "react";
import { ArrowsClockwiseIcon, DownloadSimpleIcon, TerminalWindowIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import Lalu from "../ui/Lalu";
import { useTick } from "../../lib/app";
import type { Lang } from "../../lib/language";
import {
    bacaHasilPembaruan,
    barisPembaruan,
    LANGKAH_PASANG,
    pengelolaPaket,
    posisiPasang,
    type BarisPembaruan,
} from "../../lib/pc/server-facts";
import { kirim, sedangBerjalan, type Detail } from "./data";
import { bacaPerintah } from "./Enroll";
import type { PanelProps } from "./Overview";
import { S, type SStrings } from "./strings";

type Aksi = BarisPembaruan["aksi"];
const TONE = { terbaru: "ok", perlu: "warn", beda: "warn", tidak_tahu: "muted" } as const;

function versi(t: SStrings, b: BarisPembaruan): string {
    if (b.k === "agen") return t.updProto(b.sekarang, b.baru ?? "");
    if (b.k === "apt") return t.updApt(b.sekarang, b.keamanan ?? 0);
    return t.updSite(b.sekarang, b.baru && b.baru.slice(0, 7));
}

/** One line on how this server's install stands. */
function SetupState({ lang, id, data }: { lang: Lang; id: number; data: Detail }) {
    const t = S[lang];
    const s = data.server;
    const pos = posisiPasang(
        data.pasang,
        s.terdaftarPada ?? null,
        data.denyutTerakhir?.pada ?? null,
        bacaPerintah(id)?.dibuat ?? null,
    );
    if (pos.gagal) return t.setupFail;
    if (pos.langkah === 4) return t.setupBeat;
    if (pos.langkah !== LANGKAH_PASANG && data.pasang) return t.setupRun(t.wizRows[pos.langkah]);
    return s.terdaftar ? <Lalu iso={s.terdaftarPada} lang={lang} fmt={t.setupDone} /> : t.setupNone;
}

export default function Updates({ lang, id, data, refresh, bisa, onSetup }: PanelProps & { onSetup: () => void }) {
    const t = S[lang];
    const now = useTick(5_000);
    const [ask, setAsk] = useState<Aksi | null>(null);
    const s = data.server;
    const terbit = data.bundelTerbit;
    const rows = barisPembaruan(s.infoSistem, s.agenVersi, data.situsIot, terbit);
    const pm = pengelolaPaket(s.infoSistem);
    const memeriksa = sedangBerjalan(data, "info.segarkan");
    const hasil = {
        "pembaruan.bundel": bacaHasilPembaruan(s.infoSistem, "bundel", now),
        "pembaruan.apt": bacaHasilPembaruan(s.infoSistem, "apt", now),
    };
    // Sent and not yet picked up, or picked up and still installing.
    const jalan = (a: Aksi) => sedangBerjalan(data, a) || hasil[a]?.status === "berjalan";
    const tertinggal = (a: Aksi) => rows.some((b) => b.aksi === a && (b.status === "perlu" || b.status === "beda"));
    const sesi = data.sesiModul !== null;

    const kelompok = (a: Aksi) => {
        const h = hasil[a];
        const alasan = sesi ? t.updInSession : a === "pembaruan.bundel" && !terbit ? t.updNoBundle : null;
        const perlu = tertinggal(a) || jalan(a);
        return (
            <div className="upd10__grup" key={a}>
                <ul className="rows">
                    {rows
                        .filter((b) => b.aksi === a)
                        .map((b) => (
                            <li key={b.k}>
                                <span>
                                    <b>{b.k === "apt" ? t.updPkg(pm) : t.updRow[b.k]}</b>
                                    <span className="small mono">{versi(t, b)}</span>
                                </span>
                                <Badge tone={TONE[b.status]}>{t.updSt[b.status]}</Badge>
                            </li>
                        ))}
                </ul>
                {h && (
                    <p className={h.status === "gagal" ? "note note--warn" : "small"}>
                        {a === "pembaruan.bundel" ? t.updLast.bundel : t.updLastPkg(pm)}: {t.updHasilSt[h.status]}
                        {h.pada && (
                            <Lalu iso={new Date(h.pada * 1000).toISOString()} lang={lang} fmt={(x) => ` · ${x}`} />
                        )}
                        {h.status === "gagal" && h.pesan && (
                            <span className="mono block mt-1 text-[0.86rem] [overflow-wrap:anywhere]">{h.pesan}</span>
                        )}
                    </p>
                )}
                {bisa.server && perlu && (
                    <div className="upd10__do">
                        <button
                            type="button"
                            className="btn btn--primary btn--small"
                            disabled={jalan(a) || !!alasan}
                            aria-busy={jalan(a) || undefined}
                            onClick={() => setAsk(a)}
                        >
                            <DownloadSimpleIcon aria-hidden="true" />
                            {t.updDo}
                        </button>
                        {alasan && <span className="small">{alasan}</span>}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="grid gap-5 items-start desktop:grid-cols-2">
            <section className="card" aria-labelledby="pb-h">
                <div className="card__head">
                    <div>
                        <h2 id="pb-h">{t.upd}</h2>
                        <p className="small">
                            {s.infoSistemPada ? (
                                <Lalu iso={s.infoSistemPada} lang={lang} fmt={t.updHint} />
                            ) : (
                                t.updNever
                            )}
                        </p>
                    </div>
                    {bisa.server && (
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={memeriksa}
                            aria-busy={memeriksa || undefined}
                            onClick={() => void kirim(id, "info.segarkan", {}, lang, t.updChecking).then(refresh)}
                        >
                            <ArrowsClockwiseIcon aria-hidden="true" />
                            {t.updCheck}
                        </button>
                    )}
                </div>
                {kelompok("pembaruan.bundel")}
                {kelompok("pembaruan.apt")}
                <p className="small">{bisa.server ? t.updNote : t.needServer}</p>
            </section>
            {bisa.full && (
                <section className="card" aria-labelledby="ps-h">
                    <div>
                        <h2 id="ps-h" className="m-0 font-display font-bold text-[1.25rem]">
                            {t.setupTitle}
                        </h2>
                        <p className="note" role="status">
                            <SetupState lang={lang} id={id} data={data} />
                        </p>
                    </div>
                    <p className="small">{t.setupSub}</p>
                    <button type="button" className="btn upd10__pasang" onClick={onSetup}>
                        <TerminalWindowIcon aria-hidden="true" />
                        {s.terdaftar ? t.setupOpen : t.setupContinue}
                    </button>
                </section>
            )}
            {ask && (
                <Confirm
                    title={ask === "pembaruan.apt" ? t.updAskApt : t.updAskBundle}
                    body={
                        ask === "pembaruan.apt"
                            ? t.updAptBody(pm)
                            : t.updBundleBody((terbit?.aso ?? "").slice(0, 7), (terbit?.iot ?? "").slice(0, 7))
                    }
                    no={t.cancel}
                    yes={t.updDo}
                    lang={lang}
                    onNo={() => setAsk(null)}
                    onYes={() => {
                        void kirim(id, ask, {}, lang, t.updSent).then(refresh);
                        setAsk(null);
                    }}
                />
            )}
        </div>
    );
}
