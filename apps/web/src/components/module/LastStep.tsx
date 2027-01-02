/** The end of a module's page: handing in, and what is done. */
import StateView from "../ui/StateView";
import { CaptureList, useTangkapan } from "../live/Capture";
import { CV } from "../live/captureStrings";
import { href } from "../../lib/app";
import { modulLabel } from "../../lib/labels";
import type { Lang } from "../../lib/language";
import { NILAI_KOMPONEN } from "../../lib/scores/components";
import { unduhSketsa } from "../../lib/module/download-sketches";
import { DS } from "../dashboard/dashStrings";
import { DB } from "../dashboard/dasborStrings";
import type { Praktikum } from "../dashboard/jenis";
import Badge from "../ui/Badge";
import { M } from "./moduleStrings";
import { openSignIn } from "../../lib/signin";

export function Hands({
    lang,
    modul,
    guest,
    sesiModul,
    riwayatTunggu = false,
    bisaIkut = false,
}: {
    lang: Lang;
    modul: number;
    guest: boolean;
    sesiModul?: number;
    /** They did this practicum, but its history isn't open yet. */
    riwayatTunggu?: boolean;
    /** This module's session is theirs and runs, but they signed in without
     *  joining it, e.g. only to look around. */
    bisaIkut?: boolean;
}) {
    const t = M[lang];
    if (sesiModul && sesiModul !== modul)
        return (
            <StateView
                kind="forbidden"
                title={t.inSessionTitle(modulLabel(sesiModul, lang))}
                body={t.inSessionBody}
                action={
                    <a className="btn btn--primary" href={href(lang, `/modules/${sesiModul}?step=code`)}>
                        {t.goPracticum}
                    </a>
                }
            />
        );
    return (
        <StateView
            kind="forbidden"
            title={riwayatTunggu ? t.histTitle(modulLabel(modul, lang)) : t.lockedTitle(modulLabel(modul, lang))}
            body={
                guest
                    ? t.lockedBody
                    : riwayatTunggu
                      ? modul >= 4
                          ? t.histLast
                          : t.histBody(modulLabel(modul + 1, lang))
                      : t.lockedBodyP(modulLabel(modul, lang))
            }
            action={
                guest ? (
                    <button type="button" className="btn btn--primary" onClick={() => openSignIn()}>
                        {t.signIn}
                    </button>
                ) : (
                    <span className="acts">
                        <button
                            type="button"
                            className="btn"
                            onClick={() => window.dispatchEvent(new CustomEvent("iris:go-step", { detail: "modul" }))}
                        >
                            {t.readModule}
                        </button>
                        {bisaIkut && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => openSignIn(undefined, { ikut: true })}
                            >
                                {t.joinSession}
                            </button>
                        )}
                    </span>
                )
            }
        />
    );
}

/** A module they did: what was sent of the scores, the feedback, the sketches and the journal's captures. */
export function Done({
    lang,
    info,
    done,
    belum,
    onCoba,
    umpan,
}: {
    lang: Lang;
    info: { modul: number; berkas: { slug: string }[] };
    done?: Praktikum;
    /** The scores are not read yet, or could not be. */ belum: "muat" | "gagal" | null;
    onCoba: () => void;
    umpan: boolean;
}) {
    const d = DS[lang];
    const v = DB[lang];
    const cap = useTangkapan(info.modul, true);
    return (
        <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1">
            <section className="card modnilai">
                <div className="card__head">
                    <h2>{d.nilaiH}</h2>
                    {done?.rataRata != null && (
                        <p className="das-rata10">
                            <b className="mono">{done.rataRata}</b> <span className="small">{d.rataSingkat}</span>
                        </p>
                    )}
                </div>
                {done?.skor ? (
                    <dl className="das-skor">
                        {NILAI_KOMPONEN.map((k) => (
                            <div key={k}>
                                <dt>{v.komponen[k]}</dt>
                                <dd className="mono">{done.skor?.[k] ?? "-"}</dd>
                            </div>
                        ))}
                    </dl>
                ) : belum === "muat" ? (
                    <span className="das-skel" aria-busy="true" />
                ) : belum ? (
                    <p className="small" role="alert">
                        {d.nilaiGagal}{" "}
                        <button type="button" className="linkbtn" onClick={onCoba}>
                            {d.coba}
                        </button>
                    </p>
                ) : (
                    <p className="small">{d.nilaiNanti}</p>
                )}
                <div className="endrow">
                    {done?.sudahUmpanBalik ? <Badge tone="ok">{d.umpanTerkirim}</Badge> : <span />}
                    <span className="acts">
                        <button
                            type="button"
                            className="btn"
                            onClick={() =>
                                void unduhSketsa(info, lang).then(
                                    (n) => n < info.berkas.length && window.Toast?.show(v.unduhGagal, "danger"),
                                )
                            }
                        >
                            {d.unduhSketsa}
                        </button>
                        {done && umpan && (
                            <a
                                className="btn btn--primary"
                                href={href(lang, `/dashboard?view=feedback&session=${done.sesiId}`)}
                            >
                                {d.beriUmpan}
                            </a>
                        )}
                    </span>
                </div>
            </section>
            <section className="card modcap">
                <div className="card__head">
                    <h2>{CV[lang].listTitle}</h2>
                </div>
                {cap.rows === null ? (
                    <div className="das-skel" aria-busy="true" />
                ) : (
                    <CaptureList lang={lang} modul={info.modul} rows={cap.rows} />
                )}
            </section>
        </div>
    );
}
