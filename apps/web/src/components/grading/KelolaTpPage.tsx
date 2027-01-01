/**
 * Kelola TP (page 18, /tp): Buat Soal TP (each module's question bank, its final set and the paper; the jadwal and kode rights), Pengaturan TP (who counts, extensions,
 * the default window, the cross-check) and Pengumuman (notices to Praktikan). The address keeps the tab (?tab=) and the module (?modul=); #soal, #pengaturan and
 * #pengumuman from older links still open theirs, and ?tpl= picks a notice's template.
 */
import { useState } from "react";
import { ArrowLeftIcon, GameControllerIcon, GearSixIcon, MegaphoneIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { href, useMe } from "../../lib/app";
import { useTahanPergi } from "../../lib/belum-simpan";
import type { Lang } from "../../lib/kelas";
import { useTanyaPergi } from "../schedule/v2/BelumDisimpan";
import { TPS } from "../tp/tpStrings";
import ErrorView from "../ui/ErrorView";
import PageHeader from "../v2/PageHeader";
import StateView from "../v2/StateView";
import Tabs from "../v2/Tabs";
import { modulDariUrl, semesterKini } from "./halaman";
import KabarTab, { type IsianKabar } from "./KabarTab";
import { KS } from "./kabarStrings";
import { KT } from "./kelolaStrings";
import KuisSoalTab from "./KuisSoalTab";
import PengaturanTab from "./PengaturanTab";
import SoalTab from "./SoalTab";

const TAB = ["soal", "kuis", "pengaturan", "pengumuman"] as const;
type Tab = (typeof TAB)[number];

function tabDariAlamat(): Tab | null {
    if (typeof location === "undefined") return null;
    const mau = new URLSearchParams(location.search).get("tab") ?? location.hash.slice(1);
    return TAB.find((x) => x === mau) ?? null;
}

export default function KelolaTpPage({ lang }: { lang: Lang }) {
    const t = TPS[lang];
    const me = useMe();
    const [tab, setTab] = useState(tabDariAlamat);
    const [modul, setModul] = useState(() => modulDariUrl() ?? 1);
    /** A notice being written, kept while another tab is open. */
    const [kabar, setKabar] = useState<IsianKabar | null>(null);
    const { jaga, pergi, dialog } = useTanyaPergi(lang);
    useTahanPergi(kabar?.diketik === true);

    const alamat = (k: string, v: string) => {
        const u = new URL(location.href);
        u.hash = "";
        u.searchParams.set(k, v);
        history.replaceState(history.state, "", u);
    };

    if (me === undefined)
        return (
            <div className="v2">
                <div className="wrap">
                    <StateView kind="loading" title={KT[lang].memuat} />
                </div>
            </div>
        );
    if (me?.role !== "asisten") return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />;

    const bolehSoal = me.hak?.jadwal === true || me.hak?.kode === true;
    const tabs = [
        ...(bolehSoal
            ? [
                  { id: "soal", label: t.tabSoal, icon: <PencilSimpleIcon aria-hidden="true" /> },
                  { id: "kuis", label: KT[lang].kuis.tab, icon: <GameControllerIcon aria-hidden="true" /> },
              ]
            : []),
        { id: "pengaturan", label: t.tabPengaturan, icon: <GearSixIcon aria-hidden="true" /> },
        { id: "pengumuman", label: KS[lang].tab, icon: <MegaphoneIcon aria-hidden="true" /> },
    ];
    const kini = tabs.some((x) => x.id === tab) ? tab : tabs[0]!.id;

    return (
        <div className="v2">
            <div className="wrap ktp18-hal">
                <PageHeader
                    title={t.kelolaTp}
                    eyebrow={t.semesterLabel(semesterKini())}
                    context={t.kelolaLede}
                    action={
                        <a className="btn btn--ghost" href={href(lang, `/grading?modul=${modul}`)}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {t.penilaian}
                        </a>
                    }
                />
                <Tabs
                    label={t.kelolaTp}
                    tabs={tabs}
                    value={kini!}
                    onChange={(x) =>
                        pergi(() => {
                            setTab(x as Tab);
                            alamat("tab", x);
                        })
                    }
                    panels
                />
                <section className="gpanel ktp18-panel" id={`p-${kini}`} role="tabpanel" aria-labelledby={`t-${kini}`}>
                    {kini === "soal" && (
                        <SoalTab
                            key={modul}
                            lang={lang}
                            modul={modul}
                            jaga={jaga}
                            onModul={(m) =>
                                m !== modul &&
                                pergi(() => {
                                    setModul(m);
                                    alamat("modul", String(m));
                                })
                            }
                        />
                    )}
                    {kini === "kuis" && <KuisSoalTab lang={lang} jaga={jaga} />}
                    {kini === "pengaturan" && <PengaturanTab lang={lang} />}
                    {kini === "pengumuman" && <KabarTab lang={lang} modul={modul} isian={kabar} setIsian={setKabar} />}
                </section>
                {dialog}
            </div>
        </div>
    );
}
