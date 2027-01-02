/**
 * Siap Praktikum: runs the PC's own preflight (diag.siap) for one module or all, and shows the newest result: what every
 * module needs from the PC, then each module's own checks. A failed check the site can fix has its button.
 */
import { useState } from "react";
import { ListChecksIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import Lalu from "../ui/Lalu";
import { href, MODUL_NAMA } from "../../lib/app";
import { modulLabel } from "../../lib/labels";
import { bacaHasilSiap, bacaPulih, modulCek, MODUL_SIAP, type CekSiap } from "../../lib/pc/server-facts";
import { kirim, sedangBerjalan, waktuPendek } from "./data";
import type { PanelProps } from "./Overview";
import { S } from "./strings";

const LAYANAN_CEK = new Map([
    ["mosquitto", "mosquitto"],
    ["iris-modul2-ws.service", "modul2-ws"],
    ["modul4.service", "modul4"],
]);

/** A failed check the site can fix with one command, or in the Pembaruan tab. */
function perbaikan(id: string): { aksi: string; argumen: Record<string, string> } | "upd" | null {
    const layanan = LAYANAN_CEK.get(id);
    if (layanan) return { aksi: "layanan.mulai", argumen: { layanan } };
    if (id === "chrony") return { aksi: "jam.selaraskan", argumen: {} };
    return id === "agen" || id === "versi-agen" ? "upd" : null;
}

export default function Ready({
    lang,
    id,
    data,
    refresh,
    siapa,
    dari,
    onUpdates,
}: PanelProps & { dari: string | null; onUpdates: () => void }) {
    const t = S[lang];
    const runs = data.siapRiwayat;
    const last = runs[0] ?? null;
    const hasil = bacaHasilSiap(last?.keluaran);
    const jalan = sedangBerjalan(data, "diag.siap");
    const pulih = bacaPulih(data.server.infoSistem);
    const [modul, setModul] = useState<string>(() => {
        const m = data.sesiModul;
        return m !== null && m >= 2 && m <= 4 ? String(m) : (last?.argumen?.modul ?? "");
    });
    const cek = () => void kirim(id, "diag.siap", modul ? { modul } : {}, lang, t.readyWait).then(refresh);

    const baris = (c: CekSiap, i: number) => {
        const fix = c.status === "gagal" ? perbaikan(c.id) : null;
        return (
            <li key={i} data-res={c.status}>
                <i aria-hidden="true" />
                <span>
                    <b>
                        {c.judul}
                        {(c.status === "ok" || c.status === "gagal") && (
                            <span className="sr">: {c.status === "ok" ? t.ready : t.status.gagal}</span>
                        )}
                    </b>
                    {c.status !== "ok" && c.perbaikan && <span className="small">{c.perbaikan}</span>}
                    {fix && (
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={fix !== "upd" && sedangBerjalan(data, fix.aksi, fix.argumen.layanan)}
                            onClick={() =>
                                fix === "upd" ? onUpdates() : void kirim(id, fix.aksi, fix.argumen, lang).then(refresh)
                            }
                        >
                            {fix === "upd" ? t.fixUpd : fix.aksi === "jam.selaraskan" ? t.fixSync : t.start}
                        </button>
                    )}
                </span>
            </li>
        );
    };
    const nilai = (gagal: number) => <Badge tone={gagal ? "warn" : "ok"}>{gagal ? t.toFix(gagal) : t.ready}</Badge>;
    const gagalDi = (x: CekSiap[]) => x.filter((c) => c.status === "gagal").length;
    const umum = (hasil?.cek ?? []).filter((c) => modulCek(c.id) === null);

    return (
        <div className="siap10">
            <section className="card" aria-labelledby="sp-h">
                <div className="card__head">
                    <div>
                        <h2 id="sp-h">{t.readyTitle}</h2>
                        <p className="small">
                            {last ? (
                                <Lalu
                                    iso={last.selesaiPada ?? last.dimintaPada}
                                    lang={lang}
                                    fmt={(s) => t.readyLast(s, siapa(last.dimintaOleh))}
                                />
                            ) : (
                                t.readyNever
                            )}
                        </p>
                    </div>
                    {hasil && (
                        <Badge tone={hasil.lulus ? "ok" : "warn"}>
                            {hasil.lulus ? t.readyPass : t.readyFail(hasil.gagal)}
                        </Badge>
                    )}
                </div>
                <div className="siap10__run">
                    <div className="seg" role="group" aria-label={t.readyModul}>
                        {MODUL_SIAP.map((m) => (
                            <button
                                key={m || "semua"}
                                type="button"
                                aria-pressed={modul === m}
                                onClick={() => setModul(m)}
                            >
                                {m ? t.readyMod(m) : t.readyAll}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={jalan}
                        aria-busy={jalan || undefined}
                        onClick={cek}
                    >
                        <ListChecksIcon aria-hidden="true" />
                        {t.readyRun}
                    </button>
                    <span className="small" role="status">
                        {jalan ? t.readyWait : t.m1Note}
                    </span>
                </div>
                {hasil?.lulus && !jalan && dari === "persiapan" && (
                    <div className="gbanner" role="status">
                        <span>{t.readyBackBody}</span>
                        <a className="btn btn--primary btn--small" href={href(lang, "/preparation#server")}>
                            {t.backPrep}
                        </a>
                    </div>
                )}
                {last && !hasil && (
                    <>
                        <p className="note note--warn">{t.readyBad}</p>
                        <pre className="out10 mono" tabIndex={0}>
                            {last.keluaran}
                        </pre>
                    </>
                )}
            </section>

            {hasil && (
                <section className="card" aria-labelledby="pc-h">
                    <div className="card__head">
                        <h2 id="pc-h">{t.pcTitle}</h2>
                        {nilai(gagalDi(umum))}
                    </div>
                    <ul className="cek10 tablet:grid-cols-2 desktop:grid-cols-3 tablet:gap-x-8">{umum.map(baris)}</ul>
                    {pulih && (
                        <div className="siap10__pulih">
                            <h3 className="h3">{t.repairTitle}</h3>
                            <p className="small">
                                {pulih.pada ? (
                                    <Lalu
                                        iso={new Date(pulih.pada * 1000).toISOString()}
                                        lang={lang}
                                        fmt={t.repairAt}
                                    />
                                ) : (
                                    t.repairSub
                                )}
                                {!pulih.gagal.length && !pulih.diperbaiki.length && ` · ${t.repairClean}`}
                            </p>
                            <ul className="cek10 tablet:grid-cols-2 desktop:grid-cols-3 tablet:gap-x-8">
                                {pulih.gagal.map((l) => (
                                    <li key={l} data-res="gagal">
                                        <i aria-hidden="true" />
                                        <span>
                                            {l}
                                            <span className="sr">: {t.status.gagal}</span>
                                        </span>
                                    </li>
                                ))}
                                {pulih.diperbaiki.map((l) => (
                                    <li key={l} data-res="ok">
                                        <i aria-hidden="true" />
                                        <span>
                                            {l}
                                            <span className="sr">: {t.repairOk}</span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>
            )}

            {last && (
                <div className="grid gap-5 desktop:grid-cols-3">
                    {(["2", "3", "4"] as const).map((m) => {
                        // Its own newest run, or the newest run of every module.
                        const r = runs.find((x) => (x.argumen?.modul ?? "") === m || !x.argumen?.modul);
                        const h = bacaHasilSiap(r?.keluaran);
                        const milik = (h?.cek ?? []).filter((c) => modulCek(c.id) === m);
                        return (
                            <section key={m} className="card siapm" aria-labelledby={`sm${m}-h`}>
                                <div className="card__head">
                                    <div>
                                        <h2 id={`sm${m}-h`}>{modulLabel(Number(m), lang)}</h2>
                                        <p className="small">
                                            {MODUL_NAMA[Number(m)]}
                                            {r && r !== last && (
                                                <Lalu
                                                    iso={r.selesaiPada ?? r.dimintaPada}
                                                    lang={lang}
                                                    fmt={(s) => ` · ${t.lastRun(s)}`}
                                                />
                                            )}
                                        </p>
                                    </div>
                                    {h && milik.length ? (
                                        nilai(gagalDi(milik))
                                    ) : (
                                        <Badge tone="muted">{r && !h ? t.unreadable : t.notChecked}</Badge>
                                    )}
                                </div>
                                {h &&
                                    (milik.length ? (
                                        <ul className="cek10">{milik.map(baris)}</ul>
                                    ) : (
                                        <p className="note">{t.modNone}</p>
                                    ))}
                            </section>
                        );
                    })}
                </div>
            )}

            {runs.length > 1 && (
                <section className="card" aria-labelledby="rc-h">
                    <h2 id="rc-h" className="m-0 font-display font-bold text-[1.25rem]">
                        {t.readyHist}
                    </h2>
                    <ul className="rows">
                        {runs.slice(1, 9).map((p) => {
                            const h = bacaHasilSiap(p.keluaran);
                            return (
                                <li key={p.id}>
                                    <span>
                                        <b>{waktuPendek(p.selesaiPada ?? p.dimintaPada, lang)}</b>{" "}
                                        <span className="small">
                                            {[
                                                p.argumen?.modul ? t.readyMod(p.argumen.modul) : t.readyAll,
                                                siapa(p.dimintaOleh),
                                            ]
                                                .filter(Boolean)
                                                .join(" · ")}
                                        </span>
                                    </span>
                                    {h ? nilai(h.gagal) : <Badge tone="danger">{t.status.gagal}</Badge>}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}
        </div>
    );
}
