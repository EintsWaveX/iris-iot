/**
 * /recruitment (v2, mockup 13): the guest's page (also an Asisten's, and a CaAs's this edition does not know), or a
 * CaAs's own journey. Who is looking decides; the calendar and the stages are the same for both.
 */
import { useEffect, useRef } from "react";
import { useTick } from "../../../lib/app";
import { jamServer } from "../../../lib/jam";
import type { Lang } from "../../../lib/kelas";
import { bukaAkun, useRecAkun, useRecCalendar, useRecEdition, useRecMe } from "../../../lib/recruitment/client";
import { docRules } from "../../../lib/recruitment/doc-rules";
import { useRecOrang } from "../../../lib/recruitment/latihan-client";
import { REC } from "../recruitmentStrings";
import StateView from "../../v2/StateView";
import { CAAS } from "./caasStrings";
import KalenderOprec from "./KalenderOprec";
import Perjalanan from "./Perjalanan";
import Tahapan from "./Tahapan";
import Tamu from "./Tamu";

/** ?daftar, ?berkas and ?masuk are asked once: read, then dropped from the address (?berkas of an older message is the tab now). */
function ambilPinta(): Set<string> {
    const q = new URLSearchParams(location.search);
    const ada = new Set(["daftar", "berkas", "masuk"].filter((k) => q.get(k) === "1"));
    if (!ada.size) return ada;
    ada.forEach((k) => q.delete(k));
    if (ada.has("berkas")) q.set("tab", "berkas");
    history.replaceState(history.state, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
    return ada;
}

export default function CaasPage({ lang }: { lang: Lang }) {
    const t = CAAS[lang];
    const me = useRecOrang();
    const asisten = me?.role === "asisten";
    // The CaAs is their oprec account, never the practicum sign-in (2026-10-24).
    const akun = useRecAkun(me !== undefined && !asisten);
    const caas = asisten ? null : (akun.data?.account ?? null);
    const rec = useRecMe(!!caas);
    const cal = useRecCalendar(me !== undefined);
    const edisi = useRecEdition(me !== undefined);
    useTick(30_000);
    const now = new Date(jamServer());
    const siap =
        me !== undefined &&
        (asisten || akun.updatedAt !== null) &&
        cal.updatedAt !== null &&
        edisi.updatedAt !== null &&
        (!caas || rec.updatedAt !== null);

    const pinta = useRef<Set<string> | null>(null);
    useEffect(() => {
        pinta.current ??= ambilPinta();
    }, []);
    useEffect(() => {
        if (!siap) return;
        const d = pinta.current;
        pinta.current = new Set();
        // ?daftar=1 lands on the card with the form; the other two need a CaAs.
        if (!asisten && !caas && (d?.has("masuk") || d?.has("berkas"))) return bukaAkun();
        // The browser looked for #kalender before the card existed.
        if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
    }, [siap]);

    // Signed in when the page opened, and no longer: the Panitia changed the code, or they signed out in another tab.
    // A refused /me comes as no data, not as an error (client.ts leaf), so that is what asks for the account again.
    const tertolak = !!caas && !!cal.data && rec.updatedAt !== null && !rec.data;
    const pernah = useRef(false);
    if (caas) pernah.current = true;
    useEffect(() => {
        if (tertolak) akun.refresh();
    }, [tertolak]);

    const putus =
        (!cal.data && cal.errors > 0) ||
        (!!caas && !rec.data && rec.errors > 0) ||
        (!asisten && !akun.data && akun.errors > 0) ||
        (!edisi.data && edisi.errors > 0);
    let isi;
    if (siap && !asisten && !caas && akun.data && pernah.current)
        isi = (
            <StateView
                kind="forbidden"
                title={t.keluar.judul}
                body={t.keluar.isi}
                action={
                    <button type="button" className="btn btn--primary" onClick={() => bukaAkun()}>
                        {t.keluar.masuk}
                    </button>
                }
            />
        );
    else if (putus)
        isi = (
            <StateView
                kind="error"
                title={t.gagal}
                body={t.gagalIsi}
                action={
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => [akun, rec, cal, edisi].forEach((x) => x.refresh())}
                    >
                        {t.coba}
                    </button>
                }
            />
        );
    else if (!siap || tertolak) isi = <StateView kind="loading" title={t.memuat} />;
    else if (!cal.data) isi = <StateView kind="empty" title={REC[lang].noEdition} />;
    else if (caas && rec.data?.candidate)
        isi = (
            <Perjalanan
                lang={lang}
                akun={caas}
                rec={{ ...rec, data: rec.data }}
                events={cal.data.events}
                rules={docRules(edisi.data?.docs)}
                onBerubah={() => [rec, cal].forEach((x) => x.refresh())}
            />
        );
    else {
        const events = cal.data.events;
        const siapa = asisten ? (edisi.data?.viewer === "panitia" ? "panitia" : "asisten") : caas ? "asing" : "tamu";
        isi = (
            <>
                <Tamu
                    lang={lang}
                    events={events}
                    rules={docRules(edisi.data?.docs)}
                    daftar={edisi.data?.daftar}
                    now={now}
                    siapa={siapa}
                />
                <Tahapan lang={lang} events={events} cand={null} />
                <KalenderOprec lang={lang} events={events} />
            </>
        );
    }
    return (
        <div className="v2">
            <div className="wrap rk">{isi}</div>
        </div>
    );
}
