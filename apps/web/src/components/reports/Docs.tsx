/** Written reports (?dokumen): my drafts, the ones I sent, and everyone's; Laporan Baru asks for the kind and opens the editor. */
import { useCallback, useEffect, useState } from "react";
import { CaretLeftIcon, ChatCircleTextIcon, PlusIcon } from "@phosphor-icons/react";
import { getJson, tanggalPanjang } from "../../lib/app";
import { slotLabel } from "../../lib/labels";
import { JENIS_DOKUMEN, type JenisDokumen } from "../../lib/reports/reports";
import { useSiaran } from "../../lib/live/broadcast";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";
import PageHeader from "../ui/PageHeader";
import StateView from "../ui/StateView";
import Tabs from "../ui/Tabs";
import { tanggalWib } from "./data";
import { API, buatDraf, STAT_TONE, type Laporan } from "./dokumen/daftar";
import { DS } from "./dokumen/strings";
import Menu, { Baris } from "./home/Menu";
import { Kode, type Ctx } from "./home/umum";
import { Paged } from "../ui/Pager";

type Baca = Omit<Laporan, "blok" | "balasan" | "diprosesOleh"> & { komentar: number };
interface Data {
    laporan: Baca[];
    sesi: { id: number; tanggal: string; slot: number | null }[];
}
const TAB = ["draf", "kirim", "semua"] as const;
type Tab = (typeof TAB)[number];

export default function Docs({ c, onBack, onOpen }: { c: Ctx; onBack(): void; onOpen(id: number): void }) {
    const { t, lang, dir, me } = c;
    const s = DS[lang];
    const [data, setData] = useState<Data | null>(null);
    const [gagal, setGagal] = useState(false);
    const [pilih, setPilih] = useState(() =>
        TAB.find((x) => x === new URLSearchParams(location.search).get("dokumen")),
    );
    const [jenis, setJenis] = useState<JenisDokumen>();
    const [penulis, setPenulis] = useState<string>();
    const [baru, setBaru] = useState(false);
    const [busy, setBusy] = useState(false);
    const load = useCallback(async () => {
        try {
            const d = await getJson<{ ok: boolean } & Data>(API);
            if (!d.ok) throw new Error("dokumen");
            setData(d);
            setGagal(false);
        } catch {
            setGagal(true);
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);
    useSiaran(["laporan"], () => void load(), true, 3_000);

    const buat = async (j: JenisDokumen, sesiId?: number) => {
        setBusy(true);
        const id = await buatDraf(j, sesiId ? { konteks: { sesiId } } : undefined);
        setBusy(false);
        if (id) onOpen(id);
        else window.Toast?.show(s.gagalAksi, "danger");
    };
    // ?baru=1 (an error page's "Laporkan") opens the kinds at once; ?baru=kerusakan&konteks=N (the hand-over's "Laporkan
    // Kerusakan") makes that draft, tied to the session, and opens it. The address drops them, so a reload makes no second one.
    useEffect(() => {
        const q = new URLSearchParams(location.search);
        const b = q.get("baru");
        if (!b) return;
        history.replaceState(history.state, "", `${location.pathname}?dokumen`);
        const j = JENIS_DOKUMEN.find((k) => k === b);
        if (j) void buat(j, Number(q.get("konteks")) || undefined);
        else setBaru(true);
    }, []);

    const semua = data?.laporan ?? [];
    const milikku = semua.filter((d) => d.penulisNim === me);
    const isi: Record<Tab, Baca[]> = {
        draf: milikku.filter((d) => d.status === "draf"),
        kirim: milikku.filter((d) => d.status !== "draf"),
        semua,
    };
    const tab = pilih ?? (isi.draf.length ? "draf" : "semua");
    const tampil = isi[tab].filter(
        (d) => (!jenis || d.jenis === jenis) && (!penulis || tab !== "semua" || d.penulisNim === penulis),
    );
    const orang = [...new Set(semua.map((d) => d.penulisNim))].sort((a, b) => dir.nama(a).localeCompare(dir.nama(b)));
    const kapan = (d: Baca) =>
        d.dikirimPada
            ? s.kapanKirim(tanggalPanjang(tanggalWib(d.dikirimPada), lang))
            : s.kapanDraf(tanggalPanjang(tanggalWib(d.diubahPada), lang));
    const sesi = (d: Baca) => {
        const x = data?.sesi.find((y) => y.id === d.konteks.sesiId);
        return x && s.tentang(`${tanggalPanjang(x.tanggal, lang)}${x.slot ? ` · ${slotLabel(x.slot)}` : ""}`);
    };
    const tombolBaru = (
        <button type="button" className="btn btn--primary" onClick={() => setBaru(true)}>
            <PlusIcon aria-hidden="true" />
            {t.newDoc}
        </button>
    );

    return (
        <>
            <button type="button" className="back10 small" onClick={onBack}>
                <CaretLeftIcon aria-hidden="true" />
                {t.docsBack}
            </button>
            <PageHeader title={t.written} context={t.docsHint} action={tombolBaru} />
            {!data ? (
                gagal ? (
                    <StateView
                        kind="error"
                        title={s.loadFail}
                        action={
                            <button type="button" className="btn" onClick={() => void load()}>
                                {s.retry}
                            </button>
                        }
                    />
                ) : (
                    <StateView kind="loading" title={s.loading} />
                )
            ) : (
                <>
                    <Tabs
                        label={t.written}
                        panels
                        tabs={TAB.map((x) => ({ id: x, label: t.docTabs[x], n: isi[x].length }))}
                        value={tab}
                        onChange={(x) => {
                            setPilih(x as Tab);
                            history.replaceState(history.state, "", `${location.pathname}?dokumen=${x}`);
                        }}
                    />
                    <div className="panel11" role="tabpanel" id={`p-${tab}`} aria-labelledby={`t-${tab}`}>
                        {isi[tab].length > 0 && (
                            <div className="fbar11">
                                <Menu label={t.jenis} value={jenis ? t.types[jenis] : t.allTypes} set={!!jenis}>
                                    {(tutup) =>
                                        [undefined, ...JENIS_DOKUMEN].map((k) => (
                                            <Baris
                                                key={k ?? ""}
                                                on={k === jenis}
                                                onClick={() => {
                                                    tutup();
                                                    setJenis(k);
                                                }}
                                            >
                                                {k ? t.types[k] : t.allTypes}
                                            </Baris>
                                        ))
                                    }
                                </Menu>
                                {tab === "semua" && (
                                    <Menu
                                        label={t.penulis}
                                        value={penulis ? dir.nama(penulis) : t.allAuthors}
                                        set={!!penulis}
                                        lebar
                                    >
                                        {(tutup) =>
                                            [undefined, ...orang].map((x) => (
                                                <Baris
                                                    key={x ?? ""}
                                                    on={x === penulis}
                                                    onClick={() => {
                                                        tutup();
                                                        setPenulis(x);
                                                    }}
                                                >
                                                    {x ? dir.nama(x) : t.allAuthors}
                                                </Baris>
                                            ))
                                        }
                                    </Menu>
                                )}
                            </div>
                        )}
                        {tampil.length === 0 ? (
                            <StateView kind="empty" title={t.noDocs} body={s.noDocsBody} action={tombolBaru} />
                        ) : (
                            <Paged items={tampil} id="dokumen" reset={[jenis, penulis]} size={10} lang={lang}>
                                {(hal) => (
                                    <ul className="docs11">
                                        {hal.map((d) => (
                                            <li key={d.id}>
                                                <a
                                                    className="card doc11"
                                                    href={`?dok=${d.id}`}
                                                    onClick={(e) => {
                                                        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                                                        e.preventDefault();
                                                        onOpen(d.id);
                                                    }}
                                                >
                                                    <span className="doc11__t">
                                                        <b>{d.judul || t.untitled}</b>
                                                        <span className="small">
                                                            <Kode nim={d.penulisNim} c={c} />
                                                            {[kapan(d), sesi(d)].filter(Boolean).join(" · ")}
                                                        </span>
                                                    </span>
                                                    <span className="text-muted max-desktop:col-start-1 max-desktop:row-start-2 small">
                                                        {t.types[d.jenis]}
                                                    </span>
                                                    <span className="flex flex-wrap items-center gap-2 desktop:justify-end">
                                                        {d.penulisNim !== me && d.konteks.sebut?.includes(me) && (
                                                            <span className="badge badge--accent">{t.mentionsYou}</span>
                                                        )}
                                                        {d.komentar > 0 && (
                                                            <span className="small doc11__k">
                                                                <ChatCircleTextIcon aria-hidden="true" />
                                                                <span aria-hidden="true">{d.komentar}</span>
                                                                <span className="sr">{t.comments(d.komentar)}</span>
                                                            </span>
                                                        )}
                                                        <Badge tone={STAT_TONE[d.status]}>{t.stat[d.status]}</Badge>
                                                    </span>
                                                </a>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </Paged>
                        )}
                    </div>
                </>
            )}
            <Dialog open={baru} onClose={() => setBaru(false)} title={t.newDoc} sub={t.newDocDesc} lang={lang}>
                <ul className="pilih11">
                    {JENIS_DOKUMEN.map((k) => (
                        <li key={k}>
                            <button type="button" className="menu11__i" disabled={busy} onClick={() => void buat(k)}>
                                <span>
                                    <b>{t.types[k]}</b>
                                    <span className="small">{t.typeHint[k]}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            </Dialog>
        </>
    );
}
