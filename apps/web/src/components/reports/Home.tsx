/**
 * Laporan's home: six tabs over the semester's sessions. Each tab stands under the filters it obeys, and "Ekspor Tampilan Ini"
 * gives the open tab's table as it stands on the screen.
 */
import { useMemo, useRef, useState } from "react";
import {
    CalendarBlankIcon,
    ChartBarIcon,
    ClockCounterClockwiseIcon,
    FileTextIcon,
    KeyIcon,
    PencilSimpleIcon,
    UsersThreeIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { href, tanggalPanjang } from "../../lib/app";
import {
    cocok,
    isiTampilan,
    jumlahSaringan,
    terapkan,
    type FilterLaporan,
    type SesiLaporan,
} from "../../lib/reports/reports";
import { TAB_LAPORAN, type TabLaporan } from "../../lib/reports/tabs";
import PageHeader from "../ui/PageHeader";
import StateView from "../ui/StateView";
import Tabs from "../ui/Tabs";
import DataSemester, { DataSemesterBanner, label, useRetensi } from "./DataSemester";
import { ekspor, type Format } from "./data";
import Asisten from "./home/Asisten";
import Audit from "./home/Audit";
import Kejadian from "./home/Kejadian";
import { EksporMenu } from "./home/Menu";
import Pembayaran from "./home/Pembayaran";
import Ringkasan from "./home/Ringkasan";
import Saringan, { SaringanAudit } from "./home/Saringan";
import Sesi from "./home/Sesi";
import { useHariIni, type Ctx, type Tabel } from "./home/umum";

const IKON = {
    sesi: FileTextIcon,
    ring: ChartBarIcon,
    as: UsersThreeIcon,
    kej: WarningIcon,
    bayar: KeyIcon,
    audit: ClockCounterClockwiseIcon,
};
/** The tabs that hold one table to export; Pembayaran has its own button beside the cash fund. */
const ADA_TABEL: readonly TabLaporan[] = ["sesi", "as", "kej"];

export default function Home(p: {
    /** Every session, or null while loading. */
    rows: SesiLaporan[] | null;
    fail: boolean;
    onRetry(): void;
    c: Ctx;
    audit: boolean;
    f: FilterLaporan;
    setF(f: FilterLaporan): void;
    tab: TabLaporan;
    setTab(t: TabLaporan): void;
    onOpen(id: number): void;
    onDocs(): void;
}) {
    const { rows, c, f, setF } = p;
    const { t, l, lang } = c;
    const hariIni = useHariIni();
    const saring = useMemo(() => terapkan(f, hariIni), [f, hariIni]);
    const shown = useMemo(() => (rows ?? []).filter(cocok(saring)), [rows, saring]);
    const retensi = useRetensi();
    const [dataSem, setDataSem] = useState(false);
    const buat = useRef<(() => Tabel) | null>(null);
    // Audit is for the audit right; an old #audit link of somebody else lands on Sesi.
    const tabs = TAB_LAPORAN.filter((v) => v !== "audit" || p.audit);
    const tab = tabs.includes(p.tab) ? p.tab : "sesi";

    const eksporTab = (fmt: Format) => {
        const x = buat.current?.();
        if (!x) return;
        const rentang =
            saring.dari && saring.sampai
                ? t.rangeTip(tanggalPanjang(saring.dari, lang), tanggalPanjang(saring.sampai, lang))
                : t.presets.all;
        ekspor(fmt, `${x.nama}-${hariIni}`, x.judul, `${rentang} · ${t.match(shown.length)}`, x.kepala, x.baris)
            .then(() => window.Toast?.show(t.exported(x.baris.length, fmt.toUpperCase()), "ok"))
            .catch(() => window.Toast?.show(l.failed, "danger"));
    };

    const r = retensi.data;
    return (
        <>
            <PageHeader
                title={t.title}
                context={r ? l.ctx(label(r.sekarang, lang), tanggalPanjang(r.berikut, lang)) : undefined}
                action={
                    <div className="acts flex-wrap">
                        <button type="button" className="btn" onClick={() => setDataSem(true)}>
                            <CalendarBlankIcon aria-hidden="true" />
                            {l.dataSem}
                        </button>
                        <a
                            className="btn"
                            href={href(lang, "/reports?dokumen")}
                            onClick={(e) => {
                                if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                                e.preventDefault();
                                p.onDocs();
                            }}
                        >
                            <PencilSimpleIcon aria-hidden="true" />
                            {t.written}
                        </a>
                        {rows && ADA_TABEL.includes(tab) && <EksporMenu label={t.exportView} onPick={eksporTab} />}
                    </div>
                }
            />
            {r && <DataSemesterBanner lang={lang} s={r} hariIni={hariIni} onOpen={() => setDataSem(true)} />}
            {!rows ? (
                <StateView
                    kind={p.fail ? "error" : "loading"}
                    title={p.fail ? l.loadFail : l.loading}
                    body={p.fail ? l.loadFailBody : undefined}
                    action={
                        p.fail ? (
                            <button type="button" className="btn" onClick={p.onRetry}>
                                {t.retry}
                            </button>
                        ) : undefined
                    }
                />
            ) : (
                <>
                    <Tabs
                        label={t.tabsLabel}
                        value={tab}
                        onChange={(v) => p.setTab(v as TabLaporan)}
                        panels
                        tabs={tabs.map((v) => {
                            const Ikon = IKON[v];
                            return {
                                id: v,
                                label: l.tabs[v],
                                icon: <Ikon aria-hidden="true" />,
                                n: v === "sesi" ? shown.length : undefined,
                            };
                        })}
                    />
                    <div className="panel11" role="tabpanel" id={`p-${tab}`} aria-labelledby={`t-${tab}`}>
                        {tab === "audit" ? (
                            <SaringanAudit f={f} setF={setF} hariIni={hariIni} c={c} />
                        ) : (
                            tab !== "bayar" && <Saringan f={f} setF={setF} hariIni={hariIni} c={c} />
                        )}
                        {tab === "sesi" && (
                            <Sesi
                                rows={shown}
                                c={c}
                                buat={buat}
                                onOpen={p.onOpen}
                                onClear={
                                    jumlahSaringan(f, f.tot) || f.preset !== "sem"
                                        ? () => setF({ ...isiTampilan("", f, c.me), preset: "sem" })
                                        : undefined
                                }
                            />
                        )}
                        {tab === "ring" && <Ringkasan rows={shown} c={c} />}
                        {tab === "as" && <Asisten rows={shown} hariIni={hariIni} c={c} buat={buat} />}
                        {tab === "kej" && <Kejadian rows={shown} c={c} buat={buat} onOpen={p.onOpen} />}
                        {tab === "bayar" && <Pembayaran c={c} />}
                        {tab === "audit" && <Audit f={saring} c={c} />}
                    </div>
                </>
            )}
            {dataSem && <DataSemester lang={lang} poll={retensi} onClose={() => setDataSem(false)} />}
        </>
    );
}
