/**
 * Bank Soal (mockup 14): the three written parts, Live Coding, and the exam's settings. The open tab and question are in the
 * address (?bank=fitb&soal=12, or soal=baru), so Back and a shared link both work.
 */
import { useEffect, useState } from "react";
import { DotsThreeIcon, ExamIcon, GearIcon, LightningIcon, PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/kelas";
import { useBankConfig, useBankQuestions, useProblems } from "../../../../lib/recruitment/bank-client";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { PHASE1_PARTS, type Phase1Part } from "../../../../lib/recruitment/exam-types";
import { PANEL_TAB_EVENT, pergi } from "../../../../lib/recruitment/panel-tab";
import Menu, { Baris } from "../../../reports/home/Menu";
import LoadView from "../../../v2/LoadView";
import Tabs from "../../../v2/Tabs";
import { BK } from "../tes/bank/bankStrings";
import Atur from "./Atur";
import { BW } from "./bankKata";
import Daftar from "./Daftar";
import Impor, { unduhContoh } from "./Impor";
import Editor from "./soal/Editor";
import Live from "./soal/Live";

const TAMPILAN = [...PHASE1_PARTS, "livecode", "config"] as const;
type Tampilan = (typeof TAMPILAN)[number];
interface Tempat {
    bank: Tampilan;
    /** A question's id, "baru" for a new one, or none: the list */
    soal: number | "baru" | null;
}

function baca(): Tempat {
    const q = new URLSearchParams(location.search),
        s = q.get("soal"),
        n = Number(s);
    return {
        bank: TAMPILAN.find((x) => x === q.get("bank")) ?? "logika",
        soal: s === "baru" ? "baru" : Number.isInteger(n) && n > 0 ? n : null,
    };
}

/** The state is null on purpose: Astro's router then leaves Back to us. */
function useTempat(): [Tempat, (ke: Partial<Tempat>, ganti?: boolean) => void] {
    const [kini, setKini] = useState(baca);
    useEffect(() => {
        const on = () => setKini(baca());
        window.addEventListener(PANEL_TAB_EVENT, on);
        window.addEventListener("popstate", on);
        return () => {
            window.removeEventListener(PANEL_TAB_EVENT, on);
            window.removeEventListener("popstate", on);
        };
    }, []);
    const buka = (ke: Partial<Tempat>, ganti = false) => {
        const dari = baca(),
            x = { ...dari, ...ke },
            u = new URL(location.href);
        // Another list starts without the last one's search.
        if (x.bank !== dari.bank) for (const k of ["bq", "bf", "atur"]) u.searchParams.delete(k);
        if (x.bank === "logika") u.searchParams.delete("bank");
        else u.searchParams.set("bank", x.bank);
        if (x.soal === null) u.searchParams.delete("soal");
        else u.searchParams.set("soal", String(x.soal));
        if (u.href !== location.href) history[ganti ? "replaceState" : "pushState"](null, "", u);
        window.dispatchEvent(new Event(PANEL_TAB_EVENT));
    };
    return [kini, buka];
}

interface Pasang {
    ok: true;
    created: number;
    /** Live Coding: new ones, and untouched defaults brought up to date */
    problems: number;
    refreshed?: number;
    skipped: number;
    updated?: number;
    removed?: number;
    mended?: number;
    failed: string[];
}

export default function Bank({
    lang,
    latihan,
}: {
    lang: Lang;
    /** The practice edition: its keys are open to every Asisten anyway */ latihan: boolean;
}) {
    const t = BK[lang],
        w = BW[lang];
    const config = useBankConfig(true),
        soal = useBankQuestions(true);
    const live = useProblems();
    const [{ bank, soal: buka }, ke] = useTempat();
    const [impor, setImpor] = useState(false);
    const [memasang, setMemasang] = useState(false);
    /** The question that was "baru" when its editor opened: getting its id must not start that editor again */
    const [lahir, setLahir] = useState<number | null>(null);
    const segar = () => {
        config.refresh();
        soal.refresh();
        live.refresh();
    };

    async function pasang() {
        setMemasang(true);
        const r = await recPost<Pasang>("bank-seed", {});
        setMemasang(false);
        if (isFail(r)) return window.Toast?.show(t.seedFail, "danger");
        window.Toast?.show(
            r.failed.length
                ? t.seedFail
                : t.seeded(r.created + r.problems, r.skipped, (r.updated ?? 0) + (r.refreshed ?? 0), r.removed),
            r.failed.length ? "warn" : "ok",
        );
        if (r.mended) window.Toast?.show(t.mended(r.mended), "ok");
        segar();
    }

    const c = config.data,
        rows = soal.data?.questions,
        problems = live.data?.problems;
    if (!c || !rows || !problems) {
        const waiting = [config, soal, live].filter((x) => !x.data),
            poll = waiting.find((x) => x.errors > 0) ?? waiting[0]!;
        return (
            <div className="v2">
                <LoadView lang={lang} poll={{ ...poll, refresh: segar }} loading={t.loading} failed={w.gagal} />
            </div>
        );
    }

    // A link may name only the question, or the list it has left since: its own part counts.
    const dibuka = typeof buka === "number" && bank !== "livecode" ? rows.find((r) => r.id === buka) : undefined;
    const bagian = dibuka?.part ?? PHASE1_PARTS.find((p) => p === bank) ?? null;
    if (bagian && buka !== null)
        return (
            <div className="v2">
                <Editor
                    key={buka === lahir ? "baru" : String(buka)}
                    lang={lang}
                    id={buka === "baru" ? null : buka}
                    part={bagian}
                    config={c}
                    rows={rows.filter((r) => r.part === bagian)}
                    onBack={() => ke({ bank: bagian, soal: null })}
                    onBuka={(id) => ke({ bank: bagian, soal: id }, true)}
                    onSaved={(q) => {
                        if (buka === "baru") setLahir(q.id);
                        if (buka !== q.id || bagian !== q.part) ke({ bank: q.part, soal: q.id }, true);
                        soal.refresh();
                    }}
                />
            </div>
        );
    if (bank === "livecode" && buka !== null)
        return (
            <div className="v2">
                <Live
                    key={buka === lahir ? "baru" : String(buka)}
                    lang={lang}
                    id={buka === "baru" ? null : buka}
                    config={c}
                    rows={problems}
                    onBack={() => ke({ soal: null })}
                    onBuka={(id) => ke({ soal: id }, true)}
                    onSaved={(id) => {
                        if (buka === "baru") setLahir(id);
                        if (buka !== id) ke({ soal: id }, true);
                        live.refresh();
                    }}
                />
            </div>
        );

    const n = (p: Phase1Part) => rows.filter((r) => r.part === p && !r.voided).length;
    const tabs = [
        ...PHASE1_PARTS.map((p) => ({
            id: p as Tampilan,
            label: t.parts[p],
            n: n(p),
            icon: <ExamIcon aria-hidden="true" />,
        })),
        {
            id: "livecode" as Tampilan,
            label: t.tabLive,
            n: problems.length,
            icon: <LightningIcon aria-hidden="true" />,
        },
        { id: "config" as Tampilan, label: t.tabConfig, icon: <GearIcon aria-hidden="true" /> },
    ];
    const tulis = () => ke({ soal: "baru" });
    return (
        <div className="v2">
            <div className="pan-bank">
                <div className="pan-bank__atas">
                    <Tabs
                        label={t.tabsLabel}
                        tabs={tabs}
                        value={bank}
                        onChange={(id) => pergi(() => ke({ bank: id as Tampilan, soal: null }))}
                    />
                    {bank !== "config" && (
                        <span className="acts">
                            <Menu
                                label={w.dariBerkas}
                                kecil
                                icon={<DotsThreeIcon weight="bold" aria-hidden="true" />}
                                align="end"
                            >
                                {(tutup) => (
                                    <>
                                        <Baris
                                            onClick={() => {
                                                tutup();
                                                setImpor(true);
                                            }}
                                        >
                                            {t.importTitle}
                                        </Baris>
                                        <a
                                            className="menu11__i"
                                            href={
                                                bagian
                                                    ? `/api/recruitment/bank-export?part=${bagian}`
                                                    : "/api/recruitment/problem-export"
                                            }
                                            download
                                            onClick={tutup}
                                        >
                                            <span>{t.export}</span>
                                        </a>
                                        <Baris
                                            onClick={() => {
                                                tutup();
                                                unduhContoh(lang, !bagian);
                                            }}
                                        >
                                            {w.contoh}
                                        </Baris>
                                        <Baris
                                            mati={memasang}
                                            onClick={() => {
                                                tutup();
                                                void pasang();
                                            }}
                                        >
                                            {t.seed}
                                        </Baris>
                                    </>
                                )}
                            </Menu>
                            <button type="button" className="btn btn--primary" onClick={tulis}>
                                <PlusIcon aria-hidden="true" />
                                {t.add}
                            </button>
                        </span>
                    )}
                </div>
                {bank === "config" ? (
                    <Atur lang={lang} data={c} segar={config.refresh} />
                ) : (
                    <Daftar
                        key={bank}
                        lang={lang}
                        bank={bank}
                        rows={rows}
                        problems={problems}
                        config={c}
                        latihan={latihan}
                        onBuka={(id) => ke({ soal: id })}
                        kosong={
                            <>
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    disabled={memasang}
                                    aria-busy={memasang || undefined}
                                    onClick={() => void pasang()}
                                >
                                    {t.seed}
                                </button>
                                <button type="button" className="btn" onClick={() => setImpor(true)}>
                                    {t.importTitle}
                                </button>
                            </>
                        }
                    />
                )}
            </div>
            {impor && <Impor lang={lang} live={!bagian} onClose={() => setImpor(false)} onDone={segar} />}
        </div>
    );
}
