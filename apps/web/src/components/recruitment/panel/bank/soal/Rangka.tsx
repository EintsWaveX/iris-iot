/** What the two question editors share: the head with its steps through the list, and the bar that saves. */
import { useEffect, useState } from "react";
import {
    ArrowLeftIcon,
    CaretLeftIcon,
    CaretRightIcon,
    ListBulletsIcon,
    MagnifyingGlassIcon,
} from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { pergi } from "../../../../../lib/recruitment/panel-tab";
import { BK } from "../../tes/bank/bankStrings";
import { BW } from "../bankKata";
import Badge from "../../../../ui/Badge";
import Drawer from "../../../../ui/Drawer";
import { Paged } from "../../../../ui/Pager";

/** The part's questions in a drawer, to jump to one from the editor. Live Coding's editor uses it too. */
interface SoalPilih {
    id: number;
    judul: string;
    rinci: string;
    status: "ready" | "draft" | "void";
}
const NADA = { ready: "ok", draft: "muted", void: "danger" } as const;

function PilihSoal({
    lang,
    rows,
    kini,
    onPilih,
    onClose,
}: {
    lang: Lang;
    rows: SoalPilih[];
    kini: number | null;
    onPilih(id: number): void;
    onClose(): void;
}) {
    const t = BK[lang],
        w = BW[lang];
    const [q, setQ] = useState("");
    const cari = q.trim().toLowerCase(),
        list = rows.filter((x) => x.judul.toLowerCase().includes(cari));
    return (
        <Drawer open onClose={onClose} title={w.tulis.daftar} sub={t.count(list.length)} lang={lang}>
            <label className="field field--grow">
                <MagnifyingGlassIcon aria-hidden="true" />
                <input
                    type="search"
                    autoFocus
                    placeholder={t.search}
                    aria-label={t.search}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                />
            </label>
            {!list.length && <p className="small">{w.takCocok}</p>}
            <Paged items={list} id="soal-pilih" reset={[q]} size={10} lang={lang}>
                {(hal) => (
                    <ul className="pan-baris pan-tulis__pilih">
                        {hal.map((x) => (
                            <li key={x.id}>
                                <span>
                                    <button
                                        type="button"
                                        className="row11"
                                        aria-current={x.id === kini || undefined}
                                        onClick={() => onPilih(x.id)}
                                    >
                                        <b>{x.judul}</b>
                                        <small>{x.rinci}</small>
                                    </button>
                                </span>
                                <Badge tone={NADA[x.status]}>{x.status === "void" ? t.voided : t[x.status]}</Badge>
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
        </Drawer>
    );
}

/** A step or a save takes its own button away: the keyboard goes on from the head. */
const fokusKepala = () =>
    document.activeElement === document.body &&
    document.querySelector<HTMLElement>(".pan-tulis__kepala")?.focus({ preventScroll: true });

export function Kepala({
    lang,
    id,
    rows,
    onBack,
    onBuka,
    status,
    onStatus,
    siap = true,
}: {
    lang: Lang;
    id: number | null;
    rows: SoalPilih[];
    onBack(): void;
    onBuka(id: number): void;
    status?: "draft" | "ready";
    onStatus?(x: "draft" | "ready"): void;
    /** Whether Siap may be chosen now */ siap?: boolean;
}) {
    const t = BK[lang],
        ke = rows.findIndex((x) => x.id === id);
    const [daftar, setDaftar] = useState(false);
    useEffect(() => void fokusKepala(), []);
    const langkah = (x: SoalPilih | undefined, nama: string, Ikon: typeof CaretLeftIcon) => (
        <button
            type="button"
            className="icon-btn icon-btn--sm"
            aria-label={nama}
            disabled={!x}
            onClick={() => x && pergi(() => onBuka(x.id))}
        >
            <Ikon aria-hidden="true" />
        </button>
    );
    return (
        <div className="pan-tulis__kepala" tabIndex={-1}>
            <button type="button" className="btn btn--ghost" onClick={() => pergi(onBack)}>
                <ArrowLeftIcon aria-hidden="true" />
                {t.back}
            </button>
            {ke >= 0 && rows.length > 1 && (
                <span className="pan-tulis__pindah">
                    {langkah(rows[ke - 1], t.navPrev, CaretLeftIcon)}
                    <span className="mono">{BW[lang].tulis.dari(ke + 1, rows.length)}</span>
                    {langkah(rows[ke + 1], t.navNext, CaretRightIcon)}
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={t.navList}
                        onClick={() => setDaftar(true)}
                    >
                        <ListBulletsIcon aria-hidden="true" />
                    </button>
                </span>
            )}
            {status && (
                <div className="seg" role="group" aria-label={t.statusTabs}>
                    {(["draft", "ready"] as const).map((x) => (
                        <button
                            key={x}
                            type="button"
                            aria-pressed={status === x}
                            disabled={x === "ready" && !siap && status !== "ready"}
                            onClick={() => onStatus?.(x)}
                        >
                            {t[x]}
                        </button>
                    ))}
                </div>
            )}
            {daftar && (
                <PilihSoal
                    lang={lang}
                    kini={id}
                    rows={rows}
                    onClose={() => setDaftar(false)}
                    onPilih={(x) => {
                        setDaftar(false);
                        if (x !== id) pergi(() => onBuka(x));
                    }}
                />
            )}
        </div>
    );
}

export function Bilah({
    lang,
    lama,
    muat,
    pesan,
    salah,
    lenyap,
    mati,
    sibuk,
    onSimpan,
}: {
    lang: Lang;
    /** Who saved it meanwhile, or null */ lama: string | null;
    /** Null until their version is here */ muat: (() => void) | null;
    pesan: string;
    /** How many things keep it from being saved: the button leads to them */ salah: number;
    /** Deleted by somebody: saving makes a new one */ lenyap: boolean;
    mati: boolean;
    sibuk: boolean;
    onSimpan(): void;
}) {
    const t = BK[lang],
        w = BW[lang];
    useEffect(() => () => void setTimeout(fokusKepala), []);
    return (
        <div className="savebar">
            <span role="status">{lama !== null ? w.tulis.lama(lama) : pesan}</span>
            <span className="acts">
                {lama !== null ? (
                    <button type="button" className="btn btn--primary" disabled={!muat} onClick={() => muat?.()}>
                        {w.atur.muat}
                    </button>
                ) : (
                    <button
                        type="button"
                        className={`btn${salah ? "" : " btn--primary"}`}
                        disabled={mati || sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={onSimpan}
                    >
                        {salah && !mati ? w.tulis.lihatDaftar : lenyap ? w.tulis.simpanBaru : t.save}
                    </button>
                )}
            </span>
        </div>
    );
}
