/**
 * Adding blocks to a written report: the insert menu (search, text blocks, data blocks) and, for each data block, a picker
 * that takes the snapshot the block keeps.
 */
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { IconProps } from "@phosphor-icons/react";
import {
    CalendarBlankIcon,
    CalendarDotsIcon,
    CameraIcon,
    ChartLineUpIcon,
    CheckSquareIcon,
    HandCoinsIcon,
    InfoIcon,
    ListDashesIcon,
    MinusIcon,
    ParagraphIcon,
    StudentIcon,
    TableIcon,
    TerminalWindowIcon,
    TextHIcon,
    UsersThreeIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { BLOK_DATA, BLOK_TEKS, type JenisBlok } from "../../lib/reports/reports";
import Dialog from "../ui/Dialog";
import { type Riwayat } from "./data";
import { DS } from "./dokumen/strings";
import type { Ctx } from "./home/umum";
import { DARI_SESI, TungguSesi, DariSesi, PilihFoto, PilihSesi } from "./SessionData";
import { PilihGrafik, PilihSlot, PilihBayar } from "./OtherData";

const IKON: Record<JenisBlok, ComponentType<IconProps>> = {
    p: ParagraphIcon,
    h: TextHIcon,
    list: ListDashesIcon,
    check: CheckSquareIcon,
    callout: InfoIcon,
    div: MinusIcon,
    sesi: CalendarBlankIcon,
    kelompok: UsersThreeIcon,
    praktikan: StudentIcon,
    nilai: TableIcon,
    chart: ChartLineUpIcon,
    kejadian: WarningIcon,
    foto: CameraIcon,
    serial: TerminalWindowIcon,
    slot: CalendarDotsIcon,
    bayar: HandCoinsIcon,
};

/** Every kind of block by name; Enter takes the first match. Mounted while open. */
export function InsertMenu({ onClose, onPick, c }: { onClose(): void; onPick(k: JenisBlok): void; c: Ctx }) {
    const { t, lang } = c;
    const [q, setQ] = useState("");
    const cari = useRef<HTMLInputElement>(null);
    useEffect(() => cari.current?.focus(), []);
    const cocok = (list: readonly JenisBlok[]) =>
        list.filter((k) => t.blk[k]!.join(" ").toLowerCase().includes(q.trim().toLowerCase()));
    const grup = [[t.insText, cocok(BLOK_TEKS)] as const, [t.insData, cocok(BLOK_DATA)] as const].filter(
        ([, x]) => x.length,
    );
    return (
        <Dialog open onClose={onClose} title={t.addBlock} sub={t.addBlockDesc} size="wide" lang={lang}>
            <form
                className="fld"
                onSubmit={(e) => {
                    e.preventDefault();
                    const k = grup[0]?.[1][0];
                    if (k) onPick(k);
                }}
            >
                <input
                    ref={cari}
                    type="search"
                    value={q}
                    placeholder={t.findBlock}
                    aria-label={t.findBlock}
                    onChange={(e) => setQ(e.target.value)}
                />
            </form>
            {!grup.length && <p className="small">{DS[lang].tidakAdaBlok}</p>}
            {grup.map(([judul, list]) => (
                <section key={judul} className="isi11" aria-label={judul}>
                    <h3 className="lbl">{judul}</h3>
                    <div>
                        {list.map((k) => {
                            const Ic = IKON[k];
                            const [nama, guna] = t.blk[k]!;
                            return (
                                <button key={k} type="button" className="menu11__i" onClick={() => onPick(k)}>
                                    <Ic aria-hidden="true" />
                                    <span>
                                        <b>{nama}</b>
                                        {guna && <span className="small">{guna}</span>}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>
            ))}
        </Dialog>
    );
}

/* ------------------------------------------------------------ pickers */

/** The dialog behind each data block: it hands back the block's frozen value. Mounted while open. */
export function DataPicker({
    kind,
    sesiAwal,
    laporanId,
    riwayat,
    c,
    onClose,
    onInsert,
}: {
    kind: JenisBlok;
    sesiAwal?: number;
    laporanId: number;
    riwayat: Riwayat;
    c: Ctx;
    onClose(): void;
    onInsert(v: unknown): void;
}) {
    const [sibuk, setSibuk] = useState(false);
    const [judul, sub] = c.t.blk[kind]!;
    const { rows } = riwayat;
    const p = { c, rows: rows ?? [], onInsert, sibuk, setSibuk };
    return (
        <Dialog open onClose={onClose} tahan={() => sibuk} title={judul} sub={sub} size="wide" lang={c.lang}>
            {!rows && (DARI_SESI.includes(kind) || kind === "bayar") ? (
                <TungguSesi riwayat={riwayat} c={c} />
            ) : DARI_SESI.includes(kind) ? (
                <DariSesi {...p} kind={kind} sesiAwal={sesiAwal} />
            ) : kind === "foto" ? (
                <PilihFoto {...p} laporanId={laporanId} />
            ) : kind === "chart" ? (
                <PilihGrafik {...p} />
            ) : kind === "slot" ? (
                <PilihSlot {...p} />
            ) : (
                <PilihBayar {...p} />
            )}
        </Dialog>
    );
}

/** The session a report is about. Mounted while open. */
export function PilihKonteks({
    riwayat,
    c,
    onClose,
    onPick,
}: {
    riwayat: Riwayat;
    c: Ctx;
    onClose(): void;
    onPick(id: number): void;
}) {
    const s = DS[c.lang];
    const { rows } = riwayat;
    const [pilih, setPilih] = useState<number>();
    const id = pilih ?? rows?.[0]?.id ?? 0;
    return (
        <Dialog
            open
            onClose={onClose}
            title={s.konteksTitle}
            lang={c.lang}
            actions={
                <button type="button" className="btn btn--primary" disabled={!id} onClick={() => onPick(id)}>
                    {s.kaitkan}
                </button>
            }
        >
            {!rows ? (
                <TungguSesi riwayat={riwayat} c={c} />
            ) : rows.length ? (
                <PilihSesi rows={rows} id={id} onPick={setPilih} c={c} />
            ) : (
                <p className="small">{s.tidakAdaSesi}</p>
            )}
        </Dialog>
    );
}
