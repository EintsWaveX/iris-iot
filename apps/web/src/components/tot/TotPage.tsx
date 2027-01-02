/**
 * Mode TOT (page 17), one island for /tot and /en/tot: the assistants practise a module with dummy Praktikan accounts. Sesi holds the
 * switch and the session, Peserta the divisions and the accounts, Riwayat what was practised. Every asisten reads it; changing needs the Jadwal
 * right, which the server checks (api/_lib/session/tot.ts). The address keeps the tab: ?tab=peserta|riwayat.
 */
import { useEffect, useState } from "react";
import {
    ClockCounterClockwiseIcon,
    LockSimpleIcon,
    PresentationChartIcon,
    UsersThreeIcon,
} from "@phosphor-icons/react";
import { useMe } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { useTanyaPergi } from "../schedule/BelumDisimpan";
import ErrorView from "../ui/ErrorView";
import Badge from "../ui/Badge";
import PageHeader from "../ui/PageHeader";
import LoadView from "../ui/LoadView";
import Tabs from "../ui/Tabs";
import { useTot, type CTot } from "./data";
import Peserta from "./Peserta";
import Riwayat from "./Riwayat";
import Sesi from "./Sesi";
import { T } from "./totStrings";

const TABS = [
    { id: "sesi", Ikon: PresentationChartIcon },
    { id: "peserta", Ikon: UsersThreeIcon },
    { id: "riwayat", Ikon: ClockCounterClockwiseIcon },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function TotPage({ lang }: { lang: Lang }) {
    const k = T[lang];
    const me = useMe();
    const asisten = me?.role === "asisten";
    const { tot, kirim } = useTot(asisten, k);
    const [tab, setTab] = useState<Tab>("sesi");
    const { jaga, pergi, dialog } = useTanyaPergi(lang);
    useEffect(
        () => setTab(TABS.find((x) => x.id === new URLSearchParams(location.search).get("tab"))?.id ?? "sesi"),
        [],
    );
    const ke = (x: Tab) => {
        setTab(x);
        history.replaceState(history.state, "", `${location.pathname}${x === "sesi" ? "" : `?tab=${x}`}`);
    };
    const d = tot.data;
    const c: CTot | null = d && {
        d,
        k,
        boleh: me?.hak?.jadwal === true,
        kirim,
        ubah: (f) => tot.ubah((x) => x && { ...x, ...f(x) }),
        muat: tot.refresh,
    };

    return (
        <div className="v2">
            <div className="wrap tot17">
                {me !== undefined && !asisten ? (
                    <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />
                ) : !c ? (
                    <LoadView lang={lang} poll={tot} loading={k.memuat} failed={k.gagalMuat} />
                ) : (
                    <>
                        <PageHeader
                            title={k.title}
                            context={
                                <span className="mchips">
                                    <Badge tone={c.d.aktif ? "warn" : "muted"}>{c.d.aktif ? k.on : k.off}</Badge>
                                    <span>{k.lede}</span>
                                </span>
                            }
                        />
                        {!c.boleh && (
                            <p className="gbanner mb-5">
                                <LockSimpleIcon aria-hidden="true" />
                                <span>{k.readOnly}</span>
                            </p>
                        )}
                        <Tabs
                            label={k.title}
                            tabs={TABS.map((x) => ({
                                id: x.id,
                                label: k.tab[x.id],
                                icon: <x.Ikon aria-hidden="true" />,
                            }))}
                            value={tab}
                            onChange={(x) => pergi(() => ke(x as Tab))}
                            panels
                        />
                        <section
                            className="gpanel tot17-panel"
                            id={`p-${tab}`}
                            role="tabpanel"
                            aria-labelledby={`t-${tab}`}
                        >
                            {tab === "sesi" && <Sesi c={c} lang={lang} />}
                            {tab === "peserta" && <Peserta c={c} lang={lang} jaga={jaga} />}
                            {tab === "riwayat" && <Riwayat c={c} lang={lang} />}
                        </section>
                        {dialog}
                    </>
                )}
            </div>
        </div>
    );
}
