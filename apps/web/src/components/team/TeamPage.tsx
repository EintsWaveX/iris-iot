/**
 * Tim (page 12), one island for /team and /en/team: the people and their positions, who teaches which slot this week,
 * and (for the Tim right) the pay. Every asisten reads it. The address keeps the tab: ?tab=slot|bayar; the older #penugasan and
 * #pembayaran still open theirs.
 */
import { useEffect, useMemo, useState } from "react";
import { CalendarDotsIcon, MoneyIcon, PlusIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { getJson, useMe } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { semesterDariTanggal } from "../../lib/jadwal-parser";
import type { Lang } from "../../lib/kelas";
import { useBayar } from "../bayar/data";
import PayBoard, { XlsxButton } from "../bayar/PayBoard";
import { B } from "../bayar/strings";
import { J } from "../schedule/strings";
import { useTanyaPergi } from "../schedule/v2/BelumDisimpan";
import { labelSemester } from "../schedule/v2/semester";
import { hariIni } from "../schedule/v2/tanggal";
import ErrorView from "../ui/ErrorView";
import PageHeader from "../v2/PageHeader";
import LoadView from "../v2/LoadView";
import StateView from "../v2/StateView";
import Tabs from "../v2/Tabs";
import { API, useWho, type Ctx, type TimData } from "./data";
import Impor from "./Impor";
import Orang from "./Orang";
import { PS } from "./papanStrings";
import Penugasan from "./Penugasan";
import { T } from "./strings";
import Tambah from "./Tambah";

type Tab = "orang" | "slot" | "bayar";
const HASH: Record<string, Tab> = { "#penugasan": "slot", "#pembayaran": "bayar" };
const bacaTab = () => HASH[location.hash] ?? (new URLSearchParams(location.search).get("tab") as Tab | null) ?? "orang";
const NIHIL: never[] = [];

export default function TeamPage({ lang }: { lang: Lang }) {
    const t = T[lang];
    const me = useMe();
    const asisten = me?.role === "asisten";
    const tim = usePoll(
        () => getJson<{ ok: boolean } & TimData>(API).then((d) => (d.ok ? d : Promise.reject(new Error("tim")))),
        120_000,
        asisten,
        ["tim", "jadwal", "bayar", "online"],
    );
    const data = tim.data;
    // Everyone gets their own units back; the Tim right gets the whole ledger.
    const bayar = useBayar(!!data);
    const w = useWho(data?.orang ?? NIHIL);
    const [mau, setMau] = useState<Tab>("orang");
    const [tambah, setTambah] = useState(false);
    const { jaga, pergi, dialog } = useTanyaPergi(lang);

    useEffect(() => {
        const on = () => (jaga.current ? undefined : setMau(bacaTab()));
        on();
        window.addEventListener("hashchange", on);
        return () => window.removeEventListener("hashchange", on);
    }, [jaga]);

    const admin = data?.saya?.hak.tim === true;
    const c = useMemo(
        (): Ctx | null => (data ? { data, t, lang, w, admin, muat: tim.refresh } : null),
        [data, t, lang, w, admin, tim.refresh],
    );

    if (me !== undefined && !asisten)
        return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} why={t.signIn} />;

    const tabs = [
        {
            id: "orang",
            label: PS[lang].tabs.orang,
            icon: <UsersThreeIcon aria-hidden="true" />,
            n: data?.orang.length,
        },
        { id: "slot", label: PS[lang].tabs.penugasan, icon: <CalendarDotsIcon aria-hidden="true" /> },
        ...(admin ? [{ id: "bayar", label: B[lang].tab, icon: <MoneyIcon aria-hidden="true" /> }] : []),
    ];
    const tab = tabs.some((x) => x.id === mau) ? mau : "orang";
    const ke = (x: string) => {
        setMau(x as Tab);
        history.replaceState(history.state, "", `${location.pathname}${x === "orang" ? "" : `?tab=${x}`}`);
    };

    const isi = (c: Ctx) => {
        if (tab === "orang") return <Orang c={c} bayar={bayar.data} />;
        if (tab === "slot") return <Penugasan c={c} aku={(me?.kode ?? "").toUpperCase()} jaga={jaga} pergi={pergi} />;
        if (bayar.data) return <PayBoard c={c} data={bayar.data} jaga={jaga} muat={bayar.load} />;
        return bayar.fail ? (
            <StateView
                kind="error"
                title={t.loadFail}
                action={
                    <button type="button" className="btn" onClick={() => void bayar.load()}>
                        {t.retry}
                    </button>
                }
            />
        ) : (
            <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />
        );
    };

    return (
        <div className="v2">
            <div className="wrap">
                {!c ? (
                    <LoadView lang={lang} poll={tim} loading={t.loading} failed={t.loadFail} />
                ) : (
                    <>
                        <PageHeader
                            title={t.title}
                            context={
                                <>
                                    {t.isi(c.data.orang.length, labelSemester(semesterDariTanggal(hariIni()), J[lang]))}
                                    {tab === "orang" && !admin && (
                                        <>
                                            <br />
                                            {t.roWhy}
                                        </>
                                    )}
                                </>
                            }
                            action={
                                tab === "bayar" ? (
                                    bayar.data && <XlsxButton c={c} data={bayar.data} />
                                ) : tab === "orang" && admin ? (
                                    <div className="acts">
                                        <Impor c={c} />
                                        <button
                                            type="button"
                                            className="btn btn--primary"
                                            onClick={() => setTambah(true)}
                                        >
                                            <PlusIcon aria-hidden="true" />
                                            {t.add}
                                        </button>
                                    </div>
                                ) : undefined
                            }
                        />
                        <Tabs
                            label={PS[lang].tabsLabel}
                            tabs={tabs}
                            value={tab}
                            onChange={(x) => pergi(() => ke(x))}
                            panels
                        />
                        <section className="gpanel" id={`p-${tab}`} role="tabpanel" aria-labelledby={`t-${tab}`}>
                            {isi(c)}
                        </section>
                        {dialog}
                        {tambah && <Tambah c={c} onClose={() => setTambah(false)} />}
                    </>
                )}
            </div>
        </div>
    );
}
