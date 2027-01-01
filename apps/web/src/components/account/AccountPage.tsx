/**
 * /account: who I am, then four tabs for an Asisten: Ringkasan (pay, attendance, my week, feedback), Hak Saya, Keamanan (the password)
 * and SeeLabs (my account name and the robot). A Praktikan gets their modules. Signing out is in the account menu.
 */
import { useEffect, useState } from "react";
import { ChartBarIcon, KeyIcon, LinkIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { useMe } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { divisiLabel } from "../../lib/labels";
import SeelabsRobotCard from "../console/seelabs/SeelabsRobotCard";
import { useTanyaPergi } from "../schedule/v2/BelumDisimpan";
import ErrorView from "../ui/ErrorView";
import { LencanaOrang, PeranBadge } from "../v2/Lencana";
import PageHeader from "../v2/PageHeader";
import StateView from "../v2/StateView";
import Tabs from "../v2/Tabs";
import AkunSeelabs from "./AkunSeelabs";
import { A } from "./akunStrings";
import HakSaya from "./HakSaya";
import Keamanan from "./Keamanan";
import PraktikanAccount from "./PraktikanAccount";
import Ringkasan from "./Ringkasan";
import TombolTampilan from "./TombolTampilan";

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
                    {tab === "ringkasan" && <Ringkasan lang={lang} nim={me.nim} />}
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
