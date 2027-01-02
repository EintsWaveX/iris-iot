/** Persiapan (page 06): what is ready for one slot, and a tab to fix each part. `?pilih=4-3` or `?pilih=d12` opens a roster, the hash a tab. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    CaretRightIcon,
    CodeIcon,
    CpuIcon,
    FileTextIcon,
    HardDrivesIcon,
    KeyIcon,
    LockSimpleIcon,
    PresentationIcon,
    UsersThreeIcon,
} from "@phosphor-icons/react";
import { getJson, tanggalPanjang, type Me } from "../../../lib/app";
import { seninDari } from "../../../lib/schedule/per-module";
import { LihatDiabaikan, TombolAbaikan, useAbaikan } from "../../ui/Abaikan";
import { useTahanPergi } from "../../../lib/unsaved";
import { usePoll } from "../../../lib/hooks";
import { hariIniWib, SESI_CAP_MENIT, SLOT_MULAI } from "../../../lib/schedule/timetable";
import { hariDariTanggal, semesterDariTanggal } from "../../../lib/schedule/parser";
import { menitWib, jamServer } from "../../../lib/clock";
import type { Kelas, Lang } from "../../../lib/language";
import type { Beranda } from "../../../lib/console/home";
import { hariLabel, slotLabel } from "../../../lib/labels";
import { mengajarDi, type MingguSlot } from "../../../lib/schedule/week";
import { hakRoster, PREP_TABS, pilihAwal, type PrepTab } from "../../../lib/session/preparation";
import { menitDariJam } from "../../../lib/session/start-rules";
import Dialog from "../../ui/Dialog";
import PageHeader from "../../ui/PageHeader";
import StateView from "../../ui/StateView";
import Tabs from "../../ui/Tabs";
import { useCurrent } from "../data";
import { cekSiap } from "../home/siap";
import { H } from "../homeStrings";
import { P } from "../prepStrings";
import { OfflineBand } from "../SessionBar";
import AksesTab from "./AksesTab";
import BerkasTab from "./BerkasTab";
import BriefTab from "./BriefTab";
import { kapan } from "./kapan";
import KodeTab from "./kode/KodeTab";
import { PS } from "./persiapanStrings";
import Roster from "./Roster";
import PinTab from "./PinTab";
import ServerTab, { berdenyut } from "./ServerTab";
import SlotDialog, { type Pilihan } from "./SlotDialog";
import { tanpaHakTeks } from "./TanpaHak";
import { useRoster, type Target } from "./useRoster";

interface JadwalRow {
    id: number;
    hari: number;
    slot: number;
    kelas: Kelas;
    status: string;
    asisten: string[];
    pengganti?: { kode: string }[];
}
interface Draf {
    id: number;
    tanggal: string;
    mulai: string;
}
type Nada = "ok" | "warn" | "bad";
const IKON: Record<PrepTab, ReactNode> = {
    roster: <UsersThreeIcon aria-hidden="true" />,
    akses: <KeyIcon aria-hidden="true" />,
    brief: <FileTextIcon aria-hidden="true" />,
    kode: <CodeIcon aria-hidden="true" />,
    slides: <PresentationIcon aria-hidden="true" />,
    skema: <CpuIcon aria-hidden="true" />,
    server: <HardDrivesIcon aria-hidden="true" />,
};
/** What only the Jadwal right changes. */
const JADWAL = new Set<PrepTab>(["akses", "brief", "slides", "skema"]);
interface Bagian {
    id: PrepTab;
    nada: Nada;
    kata: string;
}

const urut = (x: { hari: number; slot: number }) => x.hari * 10 + x.slot;
const pecah = (id: string) => id.split("-").map(Number) as [number, number];
const ambil = <T extends { ok: boolean }>(url: string) =>
    getJson<T>(url).then((d) => (d.ok ? d : Promise.reject(new Error(url))));

/** The slot the clock is in: today's first one that hasn't ended, else the next day's first (Sunday has none). */
function slotJam(): string {
    const hari = hariDariTanggal(hariIniWib(jamServer()));
    const s = [1, 2, 3, 4].find((n) => menitWib() < menitDariJam(SLOT_MULAI[n]!) + SESI_CAP_MENIT);
    if (hari >= 1 && hari <= 6 && s) return `${hari}-${s}`;
    return `${hari >= 1 && hari < 6 ? hari + 1 : 1}-1`;
}

export default function Persiapan({ lang, me }: { lang: Lang; me: Me }) {
    const p = P[lang];
    const v = PS[lang];
    const aku = (me.kode ?? "").toUpperCase();
    const tabs = PREP_TABS.filter((id) => id !== "kode" || me.hak?.kode === true);
    const [tab, setTab] = useState<PrepTab>(() => tabs.find((id) => id === location.hash.slice(1)) ?? "roster");
    const [dibuka, setDibuka] = useState<PrepTab[]>([tab]);
    const [sel, setSel] = useState<string | null>(null);
    const abai = useAbaikan(lang);
    const [lihatAbai, setLihatAbai] = useState(false);
    const [dialog, setDialog] = useState(false);
    /** The roster asked for while this one has unsaved changes. */
    const [tanya, setTanya] = useState<string | null>(null);

    const current = useCurrent();
    const jadwal = usePoll(
        () =>
            ambil<{ ok: boolean; jadwal: JadwalRow[]; minggu?: Record<string, MingguSlot> }>(
                `/api/session/schedule?semester=${semesterDariTanggal(hariIniWib(jamServer()))}`,
            ),
        120_000,
        true,
        ["jadwal", "tim"],
    );
    const draf = usePoll(() => ambil<{ ok: boolean; draf: Draf[] }>("/api/session/susulan"), 120_000, true, [
        "roster",
        "sesi",
    ]);
    const beranda = usePoll(() => ambil<{ ok: boolean } & Beranda>("/api/session/beranda"), 120_000, true, [
        "akses",
        "server",
        "presentasi",
        "roster",
        "jadwal",
        "sesi",
    ]);
    const b = beranda.data;
    const drafs = draf.data?.draf ?? [];
    const minggu = jadwal.data?.minggu ?? {};
    const slots = (jadwal.data?.jadwal ?? [])
        .filter((j) => j.status === "aktif" && j.asisten.length > 0)
        .sort((x, y) => urut(x) - urut(y));

    // The roster to open first, once: the address, else the rule in lib/session/preparation.ts.
    if (sel === null && jadwal.data && (draf.data || draf.errors) && (current.data || current.errors)) {
        const minta = new URLSearchParams(location.search).get("pilih") ?? "";
        const sah = /^[1-6]-[1-4]$/.test(minta) || drafs.some((d) => `d${d.id}` === minta);
        const sesi = current.data?.sesi;
        setSel(
            sah
                ? minta
                : pilihAwal({
                      sesi: sesi ? { hari: hariDariTanggal(sesi.tanggal), slot: sesi.slot ?? null } : null,
                      jadwal: slots,
                      minggu,
                      draf: drafs,
                      kode: aku,
                      kini: slotJam(),
                  }),
        );
    }

    const [hari, slot] = sel && !sel.startsWith("d") ? pecah(sel) : [0, 0];
    const row = slots.find((j) => j.hari === hari && j.slot === slot);
    // A makeup that was on the list and no longer is: started or cancelled somewhere else.
    const pernah = useRef(new Set<string>());
    drafs.forEach((d) => pernah.current.add(`d${d.id}`));
    const hilang = !!sel && !!draf.data && pernah.current.has(sel) && !drafs.some((d) => `d${d.id}` === sel);
    const target: Target | null =
        !sel || hilang
            ? null
            : sel.startsWith("d")
              ? { jenis: "susulan", sesiId: Number(sel.slice(1)) }
              : row
                ? { jenis: "slot", hari, slot, kelas: row.kelas }
                : null;
    const r = useRoster(target);
    useTahanPergi(r.perubahan > 0);

    const nama = (id: string) => {
        if (!id.startsWith("d")) return `${hariLabel(pecah(id)[0], lang)} ${slotLabel(pecah(id)[1])}`;
        const d = drafs.find((x) => `d${x.id}` === id);
        return d ? p.draftOpt(tanggalPanjang(d.tanggal, lang), d.mulai) : p.tabs.roster;
    };
    const jamnya = (id: string) =>
        id.startsWith("d")
            ? nama(id)
            : p.slotOpt(hariLabel(pecah(id)[0], lang), pecah(id)[1], SLOT_MULAI[pecah(id)[1]]!);

    // The address keeps the roster and the tab, so a reload or a language switch opens the same view.
    useEffect(() => {
        if (!sel) return;
        const q = new URLSearchParams(location.search);
        q.set("pilih", sel);
        history.replaceState(history.state, "", `${location.pathname}?${q}${tab === "roster" ? "" : `#${tab}`}`);
    }, [sel, tab]);

    const bukaTab = (id: string) => {
        setTab(id as PrepTab);
        setDibuka((x) => (x.includes(id as PrepTab) ? x : [...x, id as PrepTab]));
    };
    /** From the readiness list: the keyboard goes on from the tab it opened. */
    const keTab = (id: PrepTab) => {
        bukaTab(id);
        document.getElementById(`t-${id}`)?.focus();
    };
    const pindah = (id: string) => {
        r.buang();
        setSel(id);
        bukaTab("roster");
    };
    function pilih(id: string) {
        setDialog(false);
        if (id === sel) return;
        if (r.perubahan > 0) setTanya(id);
        else pindah(id);
    }

    // How each part stands: the roster from here, the rest from the server's own checks. Ringkasan and Kode have none.
    const orang = (r.grup ?? []).reduce((a, g) => a + g.members.length, 0);
    const kosong = !!sel && !!jadwal.data && !target;
    const rosternya: Bagian | null =
        (r.gagal && !hilang) || (jadwal.errors > 0 && !jadwal.data)
            ? { id: "roster", nada: "bad", kata: v.failTitle }
            : kosong
              ? { id: "roster", nada: "warn", kata: v.chkNone }
              : r.grup
                ? {
                      id: "roster",
                      nada: orang ? "ok" : "warn",
                      kata: orang ? v.chkRoster(orang, r.grup.filter((g) => g.members.length).length) : v.chkEmpty,
                  }
                : null;
    const hariIni = !!b && hari === b.hari;
    const cek = b ? cekSiap(b, slot, !hariIni, H[lang], lang).filter((c) => c.key !== "roster") : [];
    const c = cek.find((x) => x.key === "server");
    const cekServer: { nada: Nada; kata: string | null } =
        !c || c.text === H[lang].chkServerNone
            ? { nada: "warn", kata: null }
            : { nada: c.ok ? "ok" : "bad", kata: c.text };
    const denyut = b?.server?.denyutPada;
    const lain: Bagian[] = cek.map((x) => {
        if (x.key !== "server") return { id: x.key, nada: x.ok ? "ok" : "warn", kata: x.text };
        if (b?.server && !berdenyut(denyut))
            return { id: x.key, nada: "bad", kata: denyut ? v.pcQuiet(kapan(denyut, lang)) : v.pcNever };
        return { id: x.key, nada: cekServer.nada, kata: cekServer.kata ?? v.chkServer };
    });
    // Put aside for this slot and this week, it counts as ready for me; next week it asks again.
    const kunciSiap = (x: Bagian) => `siap:${sel}:${b ? seninDari(b.tanggal) : "0"}:${x.id}:${x.nada}`;
    const kurang = [...(rosternya ? [rosternya] : []), ...lain].filter((x) => x.nada !== "ok");
    const diabaikan = kurang.filter((x) => abai.punya(kunciSiap(x)));
    const bagian = [...(rosternya ? [rosternya] : []), ...lain].map((x) =>
        diabaikan.includes(x) ? { ...x, nada: "ok" as const } : x,
    );
    const lihat = lihatAbai && diabaikan.length > 0;
    const sisa = lihat ? diabaikan : kurang.filter((x) => !diabaikan.includes(x));
    const nSiap = bagian.filter((x) => x.nada === "ok").length;
    const judul = (id: PrepTab) => (id === "server" ? v.server : p.tabs[id]);
    const draftKini = drafs.find((d) => `d${d.id}` === sel);
    const mulai = draftKini
        ? v.startsOn(`${tanggalPanjang(draftKini.tanggal, lang)}, ${draftKini.mulai}`)
        : v.starts(SLOT_MULAI[slot] ?? "");

    const milikku = (j: JadwalRow) => mengajarDi(j, minggu[String(j.id)], aku);
    const pilihan: Pilihan[] = [
        ...(kosong ? [{ id: sel, label: jamnya(sel), tag: p.kosongTag }] : []),
        ...[...slots.filter(milikku), ...slots.filter((j) => !milikku(j))].map((j) => ({
            id: `${j.hari}-${j.slot}`,
            label: `${jamnya(`${j.hari}-${j.slot}`)}${j.kelas === "internasional" ? ` · ${p.intl}` : ""}`,
            tag: milikku(j) ? v.mine : undefined,
        })),
        ...drafs.map((d) => ({
            id: `d${d.id}`,
            label: `${tanggalPanjang(d.tanggal, lang)} · ${d.mulai}`,
            tag: v.makeup,
            kapan: `${tanggalPanjang(d.tanggal, lang)}, ${d.mulai}`,
        })),
    ];

    const hak = target
        ? hakRoster({
              jenis: target.jenis,
              hak: me.hak,
              row,
              minggu: row && minggu[String(row.id)],
              kode: aku,
          })
        : "ok";
    const lanjut = kosong ? (slots.find((j) => urut(j) > urut({ hari, slot })) ?? slots[0]) : undefined;
    const isiRoster = (): ReactNode => {
        if (rosternya?.nada === "bad")
            return (
                <StateView
                    kind="error"
                    title={v.failTitle}
                    body={v.failBody}
                    action={
                        <button
                            type="button"
                            className="btn btn--primary"
                            onClick={() => (jadwal.refresh(), r.muatUlang())}
                        >
                            {v.retry}
                        </button>
                    }
                />
            );
        if (kosong) {
            const status = jadwal.data?.jadwal.find((j) => j.hari === hari && j.slot === slot)?.status;
            const segera = status === "segera" || status === "aktif";
            const ke = lanjut && `${lanjut.hari}-${lanjut.slot}`;
            return (
                <StateView
                    kind="empty"
                    title={hilang ? v.goneTitle : segera ? v.soonTitle(nama(sel)) : v.noneTitle(nama(sel))}
                    body={segera ? p.segeraBody : v.pickOther}
                    action={
                        ke && (
                            <button type="button" className="btn btn--primary" onClick={() => pilih(ke)}>
                                {p.bukaSlot(nama(ke))}
                            </button>
                        )
                    }
                />
            );
        }
        if (!target || !r.grup)
            return <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />;
        return (
            <Roster
                key={sel}
                lang={lang}
                r={r}
                target={target}
                label={nama(sel!)}
                alasan={hak === "ok" ? null : hak === "draf" ? p.rosterRoDraft : p.rosterRoSlot}
                berjalan={hariIni && target.jenis === "slot" && b.jalan?.[slot]?.status === "berjalan"}
            />
        );
    };
    const isi: Record<PrepTab, () => ReactNode> = {
        roster: isiRoster,
        akses: () => <AksesTab lang={lang} />,
        brief: () => <BriefTab lang={lang} me={me} />,
        kode: () => <KodeTab lang={lang} />,
        slides: () => <BerkasTab key="slides" jenis="slides" lang={lang} />,
        skema: () => (
            <>
                <BerkasTab key="skema" jenis="skema" lang={lang} />
                <PinTab lang={lang} />
            </>
        ),
        server: () => (
            <ServerTab
                lang={lang}
                b={b ?? null}
                cek={cekServer}
                slot={sel ? nama(sel) : ""}
                segarkan={beranda.refresh}
            />
        ),
    };

    return (
        <>
            <OfflineBand lang={lang} errors={beranda.errors} terakhir={beranda.updatedAt} retry={beranda.refresh} />
            <div className="wrap prep">
                <PageHeader
                    title={p.title}
                    context={v.sub}
                    action={
                        <button type="button" className="btn slotbtn" onClick={() => setDialog(true)}>
                            <span className="small">{p.rosterFor}</span>
                            <b>{sel ? jamnya(sel) : "…"}</b>
                            <CaretRightIcon weight="bold" aria-hidden="true" />
                        </button>
                    }
                />
                {b && rosternya && !kosong && (
                    <section className="ready" aria-labelledby="ready-h">
                        <div>
                            <h2 id="ready-h">
                                {nSiap}/{bagian.length} {v.ready(nama(sel ?? ""))}
                            </h2>
                            <p className="small">
                                {mulai} {nSiap < bagian.length ? v.readyGo : v.readyAll}
                            </p>
                            <ul className="ready__bar" aria-hidden="true">
                                {bagian.map((x) => (
                                    <li key={x.id} data-tone={x.nada} />
                                ))}
                            </ul>
                            <LihatDiabaikan abai={abai} n={diabaikan.length} buka={lihat} setBuka={setLihatAbai} />
                        </div>
                        {sisa.length > 0 && (
                            <ul className="ready__todo">
                                {sisa.map((x) => (
                                    <li key={x.id} data-tone={x.nada}>
                                        <button type="button" className="linkbtn" onClick={() => keTab(x.id)}>
                                            {judul(x.id)}
                                        </button>{" "}
                                        <span>{x.kata}</span>
                                        <TombolAbaikan abai={abai} kunci={kunciSiap(x)} />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                )}
                <div className="ptabs6">
                    <Tabs
                        label={p.title}
                        panels
                        value={tab}
                        onChange={bukaTab}
                        tabs={tabs.map((id) => {
                            const x = bagian.find((y) => y.id === id);
                            return {
                                id,
                                label: judul(id),
                                icon: IKON[id],
                                dot: x && { tone: x.nada, label: v.dot[x.nada] },
                            };
                        })}
                    />
                </div>
                {/* An opened tab stays mounted: what is typed in it is still there after a look at another one. */}
                {tabs.map((id) => (
                    <div
                        key={id}
                        id={`p-${id}`}
                        role="tabpanel"
                        aria-labelledby={`t-${id}`}
                        className="prep__panel"
                        hidden={id !== tab}
                    >
                        {JADWAL.has(id) && me.hak?.jadwal !== true && (
                            <p className="gbanner">
                                <LockSimpleIcon aria-hidden="true" />
                                <span>{tanpaHakTeks(lang)}</span>
                            </p>
                        )}
                        {dibuka.includes(id) && isi[id]()}
                    </div>
                ))}
            </div>
            {dialog && (
                <SlotDialog
                    lang={lang}
                    pilihan={pilihan}
                    sel={sel}
                    penuh={me.hak?.pair === true}
                    baru={b ? { hariIni: b.tanggal, terbuka: b.terbuka, modulKini: b.modulKini ?? null } : null}
                    onPilih={pilih}
                    onDraf={draf.refresh}
                    onBatal={(id) => {
                        if (id !== sel) return;
                        history.replaceState(history.state, "", location.pathname + location.hash);
                        r.buang();
                        setSel(null); // back to the first pick
                    }}
                    onTutup={() => setDialog(false)}
                />
            )}
            {tanya && (
                <Dialog
                    open
                    onClose={() => setTanya(null)}
                    title={p.unsavedTitle}
                    sub={p.unsavedBody(nama(sel ?? ""))}
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn dlg__left" onClick={() => setTanya(null)}>
                                {p.stay}
                            </button>
                            <button type="button" className="btn" onClick={() => (pindah(tanya), setTanya(null))}>
                                {p.discard}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={r.sibuk || hak !== "ok"}
                                onClick={() =>
                                    void r.simpan().then((kode) => {
                                        setTanya(null);
                                        if (!kode) pindah(tanya);
                                        else if (kode !== "versi_berubah")
                                            window.Toast?.show(p.errors[kode] ?? p.errors.gagal, "danger");
                                    })
                                }
                            >
                                {p.saveAndMove}
                            </button>
                        </>
                    }
                >
                    {null}
                </Dialog>
            )}
        </>
    );
}
