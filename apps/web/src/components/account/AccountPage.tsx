/**
 * /account: who I am, then four tabs for an Asisten: Ringkasan (pay, attendance, my week, feedback), Hak Saya, Keamanan (the password)
 * and SeeLabs (my account name and the robot). A Praktikan gets their modules. Signing out is in the account menu.
 */
import { useEffect, useState } from "react";
import { ChartBarIcon, KeyIcon, LinkIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { useMe, getJson } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { divisiLabel } from "../../lib/labels";
import SeelabsRobotCard from "../console/seelabs/SeelabsRobotCard";
import { useTanyaPergi } from "../schedule/BelumDisimpan";
import ErrorView from "../ui/ErrorView";
import { LencanaOrang, PeranBadge } from "../ui/Lencana";
import PageHeader from "../ui/PageHeader";
import StateView from "../ui/StateView";
import Tabs from "../ui/Tabs";
import AkunSeelabs from "./AkunSeelabs";
import { A } from "./akunStrings";
import HakSaya from "./HakSaya";
import Keamanan from "./Keamanan";
import MyCode from "./MyCode";
import PraktikanAccount from "./PraktikanAccount";
import TombolTampilan from "./TombolTampilan";
import { usePoll } from "../../lib/hooks";
import type { Beranda } from "../../lib/console/home";
import { useDirektori } from "../../lib/team/people";
import { useBayar } from "../bayar/data";
import Pendapatan from "../bayar/Pendapatan";
import { B } from "../bayar/strings";
import { MingguKu, UmpanKu } from "../console/home/Bulanku";
import { HV } from "../console/home/homeV2Strings";
import { useHadirOrang } from "../reports/hadir-orang";
import { H } from "../reports/hadirStrings";
import Kehadiran from "../reports/Kehadiran";

/** Akun, Ringkasan: my pay, my attendance, my week and what the students said. Each card says it when its own load failed. */
function Ringkasan({ lang, nim }: { lang: Lang; nim: string }) {
    const v = HV[lang];
    const h = H[lang];
    const dir = useDirektori();
    const bayar = useBayar();
    const hadir = useHadirOrang("saya=1");
    const beranda = usePoll(
        () =>
            getJson<{ ok: boolean } & Beranda>("/api/session/beranda").then((x) =>
                x.ok ? x : Promise.reject(new Error("beranda")),
            ),
        300_000,
        true,
        ["jadwal", "tim"],
    );
    return (
        <div className="akun-ring">
            {bayar.data ? (
                <Pendapatan data={bayar.data} nim={nim} judul={B[lang].earnings} lang={lang} dir={dir} />
            ) : (
                <section className="card" aria-busy={!bayar.fail || undefined}>
                    <h2 className="h3">{B[lang].earnings}</h2>
                    {bayar.fail ? (
                        <p className="ed__row" role="alert">
                            {v.earnFail}
                            <button type="button" className="btn btn--small" onClick={() => void bayar.load()}>
                                {v.retry}
                            </button>
                        </p>
                    ) : (
                        <span
                            className="block h-40 rounded-ctl bg-surface-2 motion-safe:animate-pulse"
                            aria-hidden="true"
                        />
                    )}
                </section>
            )}
            <section className="card" aria-labelledby="akun-hadir">
                <div className="card__head">
                    <div>
                        <h2 id="akun-hadir">{h.mineTitle}</h2>
                        <p className="small">{h.mineHint}</p>
                    </div>
                </div>
                <Kehadiran {...hadir} lang={lang} />
            </section>
            <MingguKu
                minggu={beranda.data?.mingguSaya ?? null}
                hari={beranda.data?.hari}
                lagi={beranda.errors > 0 ? beranda.refresh : undefined}
                lang={lang}
            />
            <UmpanKu lang={lang} lengkap />
        </div>
    );
}

const TABS = [
    { id: "ringkasan", Ikon: ChartBarIcon },
    { id: "hak", Ikon: KeyIcon },
    { id: "sandi", Ikon: LockSimpleIcon },
    { id: "seelabs", Ikon: LinkIcon },
] as const;
type Tab = (typeof TABS)[number]["id"];
/** `#sandi` is the address the Konsol's "Setel Sekarang" uses. */
const bacaTab = (): Tab => {
    const mau = location.hash === "#sandi" ? "sandi" : new URLSearchParams(location.search).get("tab");
    return TABS.find((x) => x.id === mau)?.id ?? "ringkasan";
};

export default function AccountPage({ lang }: { lang: Lang }) {
    const t = A[lang];
    const me = useMe();
    const [tab, setTab] = useState<Tab>("ringkasan");
    /** Came for the password (#sandi): the cursor goes into its first field. */
    const [langsung, setLangsung] = useState(false);
    const { jaga, pergi, dialog } = useTanyaPergi(lang);
    useEffect(() => {
        const baca = () => {
            setTab(bacaTab());
            setLangsung(location.hash === "#sandi");
        };
        baca();
        window.addEventListener("hashchange", baca);
        return () => window.removeEventListener("hashchange", baca);
    }, []);
    const ke = (x: Tab) => {
        setTab(x);
        setLangsung(false);
        history.replaceState(history.state, "", `${location.pathname}${x === "ringkasan" ? "" : `?tab=${x}`}`);
    };

    if (!me)
        return (
            <div className="v2">
                <div className="wrap">
                    {me === undefined ? (
                        <StateView kind="loading" title={t.memuat} />
                    ) : (
                        <ErrorView code={401} lang={lang} />
                    )}
                </div>
            </div>
        );
    if (me.role !== "asisten") return <PraktikanAccount lang={lang} me={me} />;

    return (
        <div className="v2">
            <div className="wrap akun">
                <div className="akun-kepala">
                    <span className="akun-av mono" aria-hidden="true">
                        {me.kode || "?"}
                    </span>
                    <PageHeader
                        title={me.nama}
                        context={
                            <span className="mchips">
                                {me.tier && <PeranBadge tier={me.tier} lang={lang} />}
                                <LencanaOrang badges={me.badges ?? []} lang={lang} />
                                <span>
                                    {[me.divisi && divisiLabel(me.divisi, lang), `NIM ${me.nim}`]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </span>
                        }
                        action={<TombolTampilan lang={lang} />}
                    />
                </div>
                <Tabs
                    label={t.akun}
                    tabs={TABS.map((x) => ({
                        id: x.id,
                        label: t.tab[x.id],
                        icon: <x.Ikon aria-hidden="true" />,
                    }))}
                    value={tab}
                    onChange={(x) => pergi(() => ke(x as Tab))}
                    panels
                />
                <section className="gpanel akun-panel" id={`p-${tab}`} role="tabpanel" aria-labelledby={`t-${tab}`}>
                    {tab === "ringkasan" && (
                        <>
                            <MyCode lang={lang} kode={me.kode} />
                            <Ringkasan lang={lang} nim={me.nim} />
                        </>
                    )}
                    {tab === "hak" && <HakSaya lang={lang} me={me} />}
                    {tab === "sandi" && <Keamanan lang={lang} awal={!!me.perluAturSandi} fokus={langsung} />}
                    {tab === "seelabs" && (
                        <div className="akun-dua">
                            <AkunSeelabs lang={lang} nim={me.nim} jaga={jaga} />
                            <SeelabsRobotCard lang={lang} nim={me.nim} />
                        </div>
                    )}
                </section>
                {dialog}
            </div>
        </div>
    );
}
