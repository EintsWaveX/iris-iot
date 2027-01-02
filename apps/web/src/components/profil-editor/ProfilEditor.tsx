/**
 * Profil Lab (/lab-profile, page 12): what Beranda shows of the lab, for the "profil" right (ADC, DEV, Admins and whoever an Admin gives it).
 * Three tabs, each a list with one form. Every text needs ID and EN; every save reaches the open Berandas at once.
 */
import { useEffect, useState } from "react";
import { ArrowSquareOutIcon, CalendarDotsIcon, ImageIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { getJson, href, useMe } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import type { ProfilData } from "../../lib/team/lab-profile";
import { useTanyaPergi } from "../schedule/BelumDisimpan";
import ErrorView from "../ui/ErrorView";
import PageHeader from "../ui/PageHeader";
import LoadView from "../ui/LoadView";
import StateView from "../ui/StateView";
import Tabs from "../ui/Tabs";
import AcaraTab from "./AcaraTab";
import BersamaTab from "./BersamaTab";
import DivisiTab from "./DivisiTab";
import { E } from "./editorStrings";

const TABS = [
    { id: "divisi", Ikon: UsersThreeIcon, Isi: DivisiTab },
    { id: "bersama", Ikon: ImageIcon, Isi: BersamaTab },
    { id: "acara", Ikon: CalendarDotsIcon, Isi: AcaraTab },
] as const;

export default function ProfilEditor({ lang }: { lang: Lang }) {
    const t = E[lang];
    const me = useMe();
    const asisten = me?.role === "asisten";
    // The time in the address asks past the edge's copy.
    const poll = usePoll(
        () =>
            getJson<ProfilData>(`/api/profil/baca?v=${Date.now()}`).then((d) =>
                d.ok ? d : Promise.reject(new Error("profil")),
            ),
        300_000,
        asisten,
        ["profil"],
    );
    const { data, refresh } = poll;
    const [mau, setMau] = useState("divisi");
    const { jaga, pergi, dialog } = useTanyaPergi(lang);
    useEffect(() => setMau(new URLSearchParams(location.search).get("tab") ?? "divisi"), []);

    if (me !== undefined && !asisten)
        return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} why={me ? t.tolakJ : undefined} />;

    const tab = TABS.find((x) => x.id === mau) ?? TABS[0];
    const beranda = (
        <a className="btn" href={href(lang, "/")}>
            <ArrowSquareOutIcon aria-hidden="true" />
            {t.lihat}
        </a>
    );
    const isi = () => {
        if (me && !me.hak?.profil) {
            const k = data?.divisi.find((d) => d.kode === "ADC")?.anggota.find((o) => o.peran === "kepala");
            return (
                <StateView
                    kind="forbidden"
                    title={t.tolakJ}
                    body={t.tolakI(k ? `${k.nama} (${k.kode})` : t.tolakSiapa)}
                    action={beranda}
                />
            );
        }
        if (me && data)
            return (
                <>
                    <PageHeader title={t.judul} context={t.sub} action={beranda} />
                    <Tabs
                        label={t.bagian}
                        tabs={TABS.map((x) => ({
                            id: x.id,
                            label: t.tab[x.id],
                            icon: <x.Ikon aria-hidden="true" />,
                        }))}
                        value={tab.id}
                        onChange={(x) =>
                            pergi(() => {
                                setMau(x);
                                history.replaceState(history.state, "", `${location.pathname}?tab=${x}`);
                            })
                        }
                        panels
                    />
                    <section className="gpanel prof" id={`p-${tab.id}`} role="tabpanel" aria-labelledby={`t-${tab.id}`}>
                        <tab.Isi lang={lang} data={data} jaga={jaga} pergi={pergi} muat={refresh} />
                    </section>
                    {dialog}
                </>
            );
        return <LoadView lang={lang} poll={poll} loading={t.memuat} failed={t.gagalMuat} />;
    };
    return (
        <div className="v2">
            <div className="wrap">{isi()}</div>
        </div>
    );
}
