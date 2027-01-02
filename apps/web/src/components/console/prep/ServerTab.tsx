/** Server: is the lab's PC alive, did today's ready check pass, and running it. The answer is awaited here. */
import { useEffect, useState } from "react";
import { HardDrivesIcon } from "@phosphor-icons/react";
import { href } from "../../../lib/app";
import { jamServer } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import type { Beranda } from "../../../lib/console/home";
import { kirim } from "../../server/data";
import StateView from "../../ui/StateView";
import { kapan } from "./kapan";
import { TS } from "./tabStrings";

/** The PC answers in seconds; after this long it is not going to. */
const SABAR = 60_000;

export const berdenyut = (pada: string | null | undefined) => !!pada && jamServer() - Date.parse(pada) < 5 * 60_000;

/** `cek`: how today's ready check stands; no words = not run yet. */
export default function ServerTab({
    lang,
    b,
    cek,
    slot,
    segarkan,
}: {
    lang: Lang;
    b: Beranda | null;
    cek: { nada: "ok" | "warn" | "bad"; kata: string | null };
    slot: string;
    segarkan: () => void;
}) {
    const t = TS[lang];
    /** The last answer when the check was sent (null = none yet): another one ends the wait. */
    const [tunggu, setTunggu] = useState<{ lama: string | null } | null>(null);
    const [diam, setDiam] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const srv = b?.server;
    const jawab = srv?.siap?.waktu ?? null;
    const jalan = tunggu !== null && jawab === tunggu.lama;

    useEffect(() => {
        if (!jalan) return;
        const lihat = setInterval(segarkan, 4000); // the live update normally comes first
        const habis = setTimeout(() => (setTunggu(null), setDiam(true)), SABAR);
        return () => (clearInterval(lihat), clearTimeout(habis));
    }, [jalan]);

    useEffect(() => setDiam(false), [jawab]); // it answered after all

    if (!b) return <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />;
    if (!srv)
        return (
            <StateView
                kind="empty"
                title={t.srvNone}
                body={t.srvNoneBody}
                action={
                    <a className="btn btn--primary" href={href(lang, "/servers?dari=persiapan")}>
                        {t.openServer}
                    </a>
                }
            />
        );

    async function jalankan(id: number) {
        setSibuk(true);
        setDiam(false);
        if (await kirim(id, "diag.siap", {}, lang, false)) setTunggu({ lama: jawab });
        setSibuk(false);
    }
    const hidup = berdenyut(srv.denyutPada);
    return (
        <section className="card" aria-labelledby="sv-h">
            <div className="card__head">
                <div>
                    <h2 id="sv-h">{srv.nama}</h2>
                    <p className="small">{t.srvFor(slot)}</p>
                </div>
                <a className="btn" href={href(lang, `/servers?id=${srv.id}&dari=persiapan#siap`)}>
                    <HardDrivesIcon aria-hidden="true" />
                    {t.openServer}
                </a>
            </div>
            <ul className="srvlights">
                <li data-tone={hidup ? "ok" : "bad"}>
                    <i />
                    <span>
                        <b>{t.pc}</b>
                        <span className="small">
                            {!srv.denyutPada ? t.never : (hidup ? t.beat : t.quiet)(kapan(srv.denyutPada, lang))}
                        </span>
                    </span>
                </li>
                <li data-tone={jalan ? "warn" : diam ? "bad" : cek.nada} role="status">
                    <i />
                    <span>
                        <b>{t.check}</b>
                        <span className="small">
                            {jalan ? t.running : diam ? t.noAnswer : (cek.kata ?? t.checkNone)}
                        </span>
                    </span>
                </li>
            </ul>
            <div className="endrow">
                <p className="small">{t.checkHow}</p>
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={sibuk || jalan}
                    aria-busy={sibuk || jalan || undefined}
                    onClick={() => void jalankan(srv.id)}
                >
                    {t.run}
                </button>
            </div>
        </section>
    );
}
