/** Akses Modul: which modules the class can open, whose history the praktikan may read, and finishing the semester's practicum. */
import { useState } from "react";
import { getJson, MODUL_NAMA, postJson } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/language";
import { modulLabel } from "../../../lib/labels";
import { useDirektori } from "../../../lib/team/people";
import { riwayatTerbuka } from "../../../lib/session/history-access";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import StateView from "../../ui/StateView";
import { P } from "../prepStrings";
import { useAkses } from "../ModuleAccess";
import { kapan } from "./kapan";
import { PS } from "./persiapanStrings";
import { RW, TS } from "./tabStrings";
import { useBolehJadwal } from "./TanpaHak";
import Switch from "../../ui/Switch";

const MODUL = [1, 2, 3, 4];

interface Riwayat {
    ok: boolean;
    final: { pada: string; oleh: string | null } | null;
    terbuka: number[];
}

export default function AksesTab({ lang }: { lang: Lang }) {
    const t = TS[lang];
    const rw = RW[lang];
    const boleh = useBolehJadwal();
    const dir = useDirektori();
    const { terbuka, meta, dimuat, gagal, muat, busy, flip } = useAkses();
    const final = usePoll(
        () => getJson<Riwayat>("/api/session/final").then((d) => (d.ok ? d : Promise.reject(new Error("final")))),
        120_000,
        true,
        ["akses"],
    );
    const [tanya, setTanya] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const f = final.data;
    const buka = f ? riwayatTerbuka(f.terbuka, !!f.final) : [];

    async function kirim(aktif: boolean) {
        setSibuk(true);
        const r = await postJson<{ ok: boolean }>("/api/session/final", { aktif }).catch(() => ({
            ok: false,
        }));
        setSibuk(false);
        if (!r.ok) return window.Toast?.show(rw.fail, "danger");
        setTanya(false);
        window.Toast?.show(aktif ? rw.done : rw.undone, "ok");
        final.refresh();
    }
    const galat = (lagi: () => void) => (
        <StateView
            kind="error"
            title={t.failTitle}
            body={PS[lang].failBody}
            action={
                <button type="button" className="btn" onClick={lagi}>
                    {PS[lang].retry}
                </button>
            }
        />
    );

    return (
        <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1">
            {gagal ? (
                galat(muat)
            ) : (
                <section className="card" aria-labelledby="ak-h">
                    <div className="card__head">
                        <div>
                            <h2 id="ak-h">{P[lang].tabs.akses}</h2>
                            <p className="small">{t.aksesSub}</p>
                        </div>
                    </div>
                    <ul className="acm" aria-busy={!dimuat || undefined}>
                        {MODUL.map((m) => (
                            <li key={m}>
                                <span className="acm__id">
                                    <span className="mbadge" data-m={m}>
                                        {modulLabel(m, lang)}
                                    </span>
                                    <b>{MODUL_NAMA[m]}</b>
                                </span>
                                <Switch
                                    checked={terbuka.includes(m)}
                                    disabled={!boleh || !dimuat || busy === m}
                                    aria-label={`${modulLabel(m, lang)} ${MODUL_NAMA[m]}`}
                                    onChange={() => void flip(m, lang)}
                                >
                                    <span>{!dimuat ? "…" : terbuka.includes(m) ? t.open : t.closed}</span>
                                </Switch>
                            </li>
                        ))}
                    </ul>
                    {meta.diubahPada && meta.diubahOleh && (
                        <p className="small">{t.lastBy(dir.nama(meta.diubahOleh), kapan(meta.diubahPada, lang))}</p>
                    )}
                </section>
            )}
            {final.errors > 0 && !f ? (
                galat(final.refresh)
            ) : (
                <section className="card" aria-labelledby="rw-h">
                    <div className="card__head">
                        <div>
                            <h2 id="rw-h">{rw.title}</h2>
                            <p className="small">{rw.sub}</p>
                        </div>
                    </div>
                    <ul className="acm acm--plain" aria-busy={!f || undefined}>
                        {MODUL.map((m) => (
                            <li key={m}>
                                <span className="mbadge" data-m={m}>
                                    {modulLabel(m, lang)}
                                </span>
                                {f && (
                                    <Badge tone={buka.includes(m) ? "ok" : "muted"}>
                                        {buka.includes(m)
                                            ? rw.open
                                            : m >= 4
                                              ? rw.waitFinal
                                              : rw.waitNext(modulLabel(m + 1, lang))}
                                    </Badge>
                                )}
                            </li>
                        ))}
                    </ul>
                    {f && (
                        <div className="endrow">
                            <p className="small">
                                {f.final
                                    ? rw.finalDone(
                                          f.final.oleh ? dir.nama(f.final.oleh) : "?",
                                          kapan(f.final.pada, lang),
                                      )
                                    : rw.finalBody}
                            </p>
                            {boleh && (
                                <button type="button" className="btn" onClick={() => setTanya(true)}>
                                    {f.final ? rw.undo : rw.finalBtn}
                                </button>
                            )}
                        </div>
                    )}
                </section>
            )}
            {tanya && f && (
                <Confirm
                    title={f.final ? rw.undoTitle : rw.confirmTitle}
                    body={f.final ? rw.undoBody : rw.confirmBody}
                    no={PS[lang].cancel}
                    yes={f.final ? rw.undoConfirm : rw.confirm}
                    danger={!!f.final}
                    busy={sibuk}
                    onYes={() => void kirim(!f.final)}
                    onNo={() => setTanya(false)}
                    lang={lang}
                />
            )}
        </div>
    );
}
