/**
 * /dashboard: the praktikan's home. Three tabs (Hari Ini, Nilaiku, Kalender) under their four-module trail, and two views
 * in the address: `?view=summary&session=N` (opens by itself when the asisten ends the session) and
 * `?view=feedback&session=N`. On the projector (`?proyektor=N`) an asisten sees one group's Hari Ini, nothing personal.
 */
import { useEffect, useRef, useState } from "react";
import { CalendarBlankIcon, SunHorizonIcon, TableIcon } from "@phosphor-icons/react";
import { getJson, href, KELOMPOK_NAMA, useMe, useSessionNow } from "../../../lib/app";
import { useAliranAtauTopik } from "../../../lib/aliran-ruang";
import { adaBelumSimpan } from "../../../lib/belum-simpan";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/kelas";
import { tampil } from "../../../lib/nomor-tampil";
import { bacaProyektor, useProyektor } from "../../../lib/proyektor";
import { openSignIn } from "../../../lib/signin";
import { panggilan } from "../../../lib/tot";
import { journeyFrom } from "../../shared/Instruments";
import Kalender from "../../schedule/v2/Kalender";
import { namaGrup } from "../../schedule/v2/Kode";
import PageHeader from "../../v2/PageHeader";
import StateView from "../../v2/StateView";
import Tabs from "../../v2/Tabs";
import CoachMarks from "../CoachMarks";
import { DS } from "../dashStrings";
import { useTpSaya } from "../../tp/shared";
import Berjalan from "./Berjalan";
import { DB } from "./dasborStrings";
import Jejak from "./Jejak";
import Luar from "./Luar";
import Nilaiku from "./Nilaiku";
import Ringkasan from "./Ringkasan";
import UmpanBalik from "./UmpanBalik";
import { TpBaris } from "./TpHariIni";
import { nomorDi, type Hasil, type ModulInfo, type Praktikum, type Tampilan } from "./jenis";

type Tab = "kini" | "nilai" | "kal";
const TABS: Tab[] = ["kini", "nilai", "kal"];

function bacaTampilan(): Tampilan {
    const q = new URLSearchParams(location.search);
    const sesi = Number(q.get("session"));
    if (q.get("view") === "summary" && sesi > 0) return { v: "summary", sesi, ended: q.get("ended") === "1" };
    return q.get("view") === "feedback" && sesi > 0 ? { v: "feedback", sesi } : { v: "home" };
}

function useTampilan(): [Tampilan, (v: Tampilan) => void] {
    const [view, setView] = useState<Tampilan>({ v: "home" });
    useEffect(() => {
        // Back with something typed in the feedback: the dialog stays, and its own question decides.
        const baca = () => {
            if (!adaBelumSimpan()) setView(bacaTampilan());
        };
        baca();
        window.addEventListener("popstate", baca);
        return () => window.removeEventListener("popstate", baca);
    }, []);
    function go(v: Tampilan) {
        const q = new URLSearchParams(location.search);
        for (const k of ["view", "session", "feedback", "ended"]) q.delete(k);
        if (v.v !== "home") {
            q.set("view", v.v);
            q.set("session", String(v.sesi));
        }
        history.pushState(null, "", `${location.pathname}${q.size ? `?${q}` : ""}`);
        setView(v);
        if (v.v === "summary") window.scrollTo({ top: 0 });
    }
    return [view, go];
}

function useTab(): [Tab, (t: Tab) => void] {
    const [tab, setTab] = useState<Tab>("kini");
    useEffect(() => {
        const mau = new URLSearchParams(location.search).get("tab") as Tab;
        if (TABS.includes(mau)) setTab(mau);
    }, []);
    function buka(t: Tab) {
        const q = new URLSearchParams(location.search);
        if (t === "kini") q.delete("tab");
        else q.set("tab", t);
        history.replaceState(history.state, "", `${location.pathname}${q.size ? `?${q}` : ""}`);
        setTab(t);
    }
    return [tab, buka];
}

export default function Dasbor({ lang, modules }: { lang: Lang; modules: ModulInfo[] }) {
    const t = DS[lang];
    const v = DB[lang];
    const me = useMe();
    const pro = useProyektor(me);
    const sendiri = me?.role === "praktikan";
    const aktif = sendiri || pro !== null;
    const [view, go] = useTampilan();
    const [tab, setTab] = useTab();
    const now = useSessionNow(aktif);
    const sesi = now.data && now.data.milikSaya !== false ? now.data : null;
    const hasilPoll = usePoll(
        () => getJson<Hasil>(`/api/session/results${pro ? `?kelompok=${pro}` : ""}`),
        60_000,
        aktif,
        ["sesi", "nilai", "jurnal", "tangkapan", "buru"],
        0,
        pro,
    );
    // This group's blank results through the session room, not every group's.
    useAliranAtauTopik(
        { ruang: "sesi", sesiId: now.data?.id ?? null },
        ["jawaban"],
        ["jawaban"],
        hasilPoll.refresh,
        aktif,
        pro ?? me?.kelompok ?? null,
    );
    const minePoll = usePoll(
        () =>
            getJson<{ ok: boolean; jumlahModul: number; praktikum: Praktikum[] }>("/api/session/mine").then((d) =>
                d.ok ? d : Promise.reject(new Error("mine")),
            ),
        60_000,
        sendiri,
        ["sesi", "nilai"],
    );
    const tp = useTpSaya(sendiri);
    const hasil = hasilPoll.data;

    useEffect(() => {
        if (me === null) location.assign(href(lang, "/login?next=/dashboard"));
        else if (me?.role === "asisten" && bacaProyektor() === null) location.replace(href(lang, "/session"));
    }, [me, lang]);

    // ?feedback=1 (an older link) opens the feedback of the latest session.
    useEffect(() => {
        if (!pro && hasil?.ok && hasil.sesi && new URLSearchParams(location.search).get("feedback") === "1")
            go({ v: "feedback", sesi: hasil.sesi.id });
    }, [hasil?.ok, hasil?.sesi?.id]);

    // The moment the asisten ends the running session, its summary opens, whichever tab is open.
    const berjalan = useRef<number | null>(null);
    useEffect(() => {
        if (sesi && hasil?.sesi?.status === "berjalan") berjalan.current = hasil.sesi.id;
        if (sesi || berjalan.current === null || now.updatedAt === null) return;
        const id = berjalan.current;
        berjalan.current = null;
        hasilPoll.refresh();
        if (sendiri) minePoll.refresh();
        if (view.v === "home" && !pro) go({ v: "summary", sesi: id, ended: true });
    }, [sesi, hasil?.sesi?.id, hasil?.sesi?.status, now.updatedAt]);

    const bingkai = (isi: React.ReactNode) => (
        <div className="v2">
            <div className="wrap das">{isi}</div>
        </div>
    );
    const gagal = (ulang: () => void) => (
        <StateView
            kind="error"
            title={t.gagal}
            body={t.gagalP}
            action={
                <button type="button" className="btn btn--primary" onClick={ulang}>
                    {t.coba}
                </button>
            }
        />
    );
    if (hasilPoll.errors >= 2 && !hasil) return bingkai(gagal(hasilPoll.refresh));
    if (!me || !aktif || (hasilPoll.updatedAt === null && !hasil) || (sendiri && !minePoll.data && !minePoll.errors))
        return bingkai(
            <div className="das-tunggu" aria-busy="true">
                <span className="sr">{v.memuat}</span>
                <span />
                <span />
                <span />
            </div>,
        );

    const list = minePoll.data?.praktikum ?? [];
    const nilaiku = minePoll.data ? (
        <Nilaiku lang={lang} list={list} jumlah={minePoll.data.jumlahModul} tp={tp.data} go={go} />
    ) : (
        gagal(minePoll.refresh)
    );
    const lain = pro ?? me.kelompok;
    const k = nomorDi(hasil) ?? (lain ? tampil(lain) : null);
    const namaKlp = k ? KELOMPOK_NAMA[k] : undefined;
    const nama = pro ? (namaKlp ?? namaGrup(k ?? pro, lang)) : panggilan(me);
    // Their session runs, but they signed in without joining it.
    const belumIkut = sendiri && !sesi && now.data?.milikSaya === false && now.data.bisaIkut === true;

    const kini = () => {
        if (sesi)
            return (
                <Berjalan
                    lang={lang}
                    sesi={sesi}
                    hasil={hasil?.sesi?.status === "berjalan" ? hasil : null}
                    modules={modules}
                    me={me.nama}
                >
                    {sendiri && <TpBaris lang={lang} d={tp.data} />}
                </Berjalan>
            );
        if (belumIkut)
            return (
                <div className="das-col">
                    <StateView
                        kind="empty"
                        title={t.ikutH}
                        body={t.ikutP}
                        action={
                            <button
                                type="button"
                                className="btn btn--primary btn--lg"
                                onClick={() => openSignIn(undefined, { ikut: true })}
                            >
                                {t.ikutBtn}
                            </button>
                        }
                    />
                    <TpBaris lang={lang} d={tp.data} />
                </div>
            );
        return (
            <Luar
                lang={lang}
                hasil={hasil ?? null}
                pro={pro !== null}
                tp={tp.data}
                me={me.nama}
                go={go}
                riwayat={list.length ? nilaiku : null}
            />
        );
    };

    if (view.v === "summary" && !pro)
        return bingkai(
            <Ringkasan key={view.sesi} lang={lang} sesi={view.sesi} ended={view.ended} modules={modules} go={go} />,
        );
    return bingkai(
        <>
            <PageHeader
                title={t.halo(nama)}
                eyebrow={k ? `${namaGrup(k, lang)}${namaKlp ? ` · ${namaKlp}` : ""}` : undefined}
                action={
                    (minePoll.data || pro) && (
                        <Jejak
                            lang={lang}
                            stops={journeyFrom(list, sesi?.modul ?? null)}
                            onPick={(x) => {
                                const p = list.find((y) => y.modul === x.m && y.status === "selesai");
                                if (x.state === "done" && p) go({ v: "summary", sesi: p.sesiId });
                                else location.assign(href(lang, `/modules/${x.m}`));
                            }}
                        />
                    )
                }
            />
            {pro ? (
                kini()
            ) : (
                <>
                    <Tabs
                        label={v.views}
                        panels
                        value={tab}
                        onChange={(x) => setTab(x as Tab)}
                        tabs={[
                            { id: "kini", label: v.tabs.kini, icon: <SunHorizonIcon aria-hidden="true" /> },
                            { id: "nilai", label: v.tabs.nilai, icon: <TableIcon aria-hidden="true" /> },
                            { id: "kal", label: v.tabs.kal, icon: <CalendarBlankIcon aria-hidden="true" /> },
                        ]}
                    />
                    <div className="das-panel" role="tabpanel" id={`p-${tab}`} aria-labelledby={`t-${tab}`}>
                        {tab === "kini" && kini()}
                        {tab === "nilai" && nilaiku}
                        {tab === "kal" && <Kalender lang={lang} pribadi />}
                    </div>
                </>
            )}
            {sesi && !pro && tab === "kini" && view.v === "home" && <CoachMarks lang={lang} />}
            {view.v === "feedback" && !pro && (
                <UmpanBalik
                    key={view.sesi}
                    lang={lang}
                    sesi={view.sesi}
                    onClose={() => go({ v: "home" })}
                    onSent={() => {
                        hasilPoll.refresh();
                        minePoll.refresh();
                    }}
                />
            )}
        </>,
    );
}
