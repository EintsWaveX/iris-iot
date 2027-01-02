/** The pieces of the interview schedule that are dragged: a person, a booth's place for them, and who is still free. */
import { useState, type MouseEventHandler, type ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { XIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import type { IvCrewResponse } from "../../../../../lib/recruitment/interview/client";
import { muatan, tugas, type JadwalSlot } from "../../../../../lib/recruitment/interview/shifts";
import { tgl } from "../../../waktu";
import { bi } from "../ivStrings";
import { MG } from "../mengajar/mengajarStrings";
import { WV } from "./wawancaraStrings";
import { wib } from "../../jadwal/bantu";
import SetelanDialog from "../../SetelanDialog";
import PilihOrang from "../../tes/malam/PilihOrang";

export const daftar = (s: JadwalSlot, p: Peran) =>
    p === "penguji" ? s.penguji : p === "pj_luar" ? s.pjOut : p === "pj_dalam" ? s.pjIn : (s.lain?.[p] ?? []);

/** Who stands by: on the room's list and examining nobody in it. */
export const siaga = (s: JadwalSlot) => s.penguji.filter((n) => !s.booths.some((b) => b.pair.includes(n)));

export const isiTim = (slots: JadwalSlot[], p: Peran) => [
    ...new Set(slots.flatMap((s) => (p === "penguji" ? siaga(s) : daftar(s, p)))),
];

export const kunci = (t: Tempat) => ("booth" in t ? `c${t.slot.id}-${t.booth.id}` : `${t.peran}${t.slots[0].id}`);

/** The words and the jobs of a stage: Mengajar's come from its template. */
export function kata(lang: Lang, tpl: IvCrewResponse["template"]) {
    const t = { ...WV[lang].jadwal, ...(tpl.ajar && MG[lang].jadwal) },
        tugas = tpl.ajar?.peran.map((p) => ({ key: p.key, n: p.n, nama: bi(p.label, lang) })) ?? [
            { key: "pj_luar", n: tpl.pjOut, nama: t.judulTim.pj_luar },
            { key: "pj_dalam", n: tpl.pjIn, nama: t.judulTim.pj_dalam },
        ];
    return {
        t,
        tugas,
        namaTim: (p: Peran) => tugas.find((x) => x.key === p)?.nama ?? t.judulTim.penguji,
    };
}

export type Booth = JadwalSlot["booths"][number];

/** penguji (standing by), pj_luar, pj_dalam, or another job of the Mengajar template */
export type Peran = string;

/** Where a list of names belongs: one CaAs, or a role over some rooms (standby is a room's, a PJ an hour's). */
export type Tempat = { slot: JadwalSlot; booth: Booth } | { slots: JadwalSlot[]; peran: Peran };

export interface Seret {
    nim: string;
    dari: Tempat | null;
}

/** One name: dragged with the mouse, taken off with its x. In the list of everybody it only counts. */
export function Keping({
    nim,
    kode,
    nama,
    dari,
    mati,
    merah,
    n,
    label,
    lepas,
}: {
    nim: string;
    kode: string;
    nama: string;
    dari: Tempat | null;
    mati: boolean;
    merah?: boolean;
    n?: number;
    label?: string;
    lepas?(): void;
}) {
    const { setNodeRef, listeners, isDragging } = useDraggable({
        id: `${dari ? kunci(dari) : "pool"}|${nim}`,
        data: { nim, dari } satisfies Seret,
        disabled: mati,
    });
    return (
        <li
            ref={setNodeRef}
            className="pan-ivk"
            title={nama}
            data-nim={nim}
            data-merah={merah || undefined}
            data-mati={mati || undefined}
            data-lift={isDragging || undefined}
            onMouseDown={mati ? undefined : (listeners?.onMouseDown as MouseEventHandler | undefined)}
        >
            <b>{kode}</b>
            <span className="sr">{nama}</span>
            {n !== undefined && <span className="num">{n}</span>}
            {!mati && lepas && (
                <button type="button" aria-label={label} onClick={lepas}>
                    <XIcon aria-hidden="true" />
                </button>
            )}
        </li>
    );
}

export function Zona({
    tempat,
    li,
    className,
    children,
}: {
    tempat: Tempat;
    li?: boolean;
    className: string;
    children: ReactNode;
}) {
    const { setNodeRef, isOver } = useDroppable({ id: kunci(tempat), data: tempat }),
        T = li ? "li" : "div";
    return (
        <T ref={setNodeRef as never} className={className} data-tempat={kunci(tempat)} data-over={isOver || undefined}>
            {children}
        </T>
    );
}

export function Kolam({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
    const { setNodeRef, isOver } = useDroppable({ id: "pool", data: { pool: true } });
    return (
        <div ref={setNodeRef} className="card pan-kol" data-kol="pool" data-over={isOver || undefined}>
            <h3>{label}</h3>
            <p className="small">{hint}</p>
            <ul className="pan-ivkolam">{children}</ul>
        </div>
    );
}

/** The list to pick from: standby first, then who is free with the least to do, then who is busy at this hour. */
export function Pilih({
    lang,
    data,
    tempat,
    jam,
    kirim,
    onClose,
}: {
    lang: Lang;
    data: IvCrewResponse;
    tempat: Tempat;
    jam(s: JadwalSlot): string;
    kirim(awal: string[], nims: string[]): Promise<boolean | string>;
    onClose(): void;
}) {
    const { t, namaTim } = kata(lang, data.template),
        saat = "booth" in tempat ? tempat.slot : tempat.slots[0],
        id = "booth" in tempat ? tempat.booth.id : undefined;
    const [awal] = useState(() => ("booth" in tempat ? tempat.booth.pair : isiTim(tempat.slots, tempat.peran)));
    const [isi, setIsi] = useState(awal);
    const beban = muatan(data.slots),
        apa = (nim: string) => tugas(data.slots, saat, nim, id);
    const giliran = (nim: string) => {
        const x = apa(nim);
        return x?.apa === "siaga" ? 0 : !x ? 1 : 2;
    };
    const [urut] = useState(() =>
        [...data.pool].sort(
            (a, b) =>
                giliran(a.nim) - giliran(b.nim) ||
                (beban.get(a.nim) ?? 0) - (beban.get(b.nim) ?? 0) ||
                a.kode.localeCompare(b.kode),
        ),
    );
    const ket = (nim: string) => {
        const x = apa(nim),
            n = beban.get(nim);
        return x
            ? x.apa === "uji"
                ? t.menguji(x.nama, x.room)
                : x.apa === "pj"
                  ? t.jadiPj(x.room)
                  : t.jadiSiaga(x.room)
            : n
              ? t.muatan(n)
              : null;
    };
    const judul = "booth" in tempat ? t.judul(tempat.booth.nama) : namaTim(tempat.peran);
    const di = "booth" in tempat || tempat.peran === "penguji" ? `${saat.room} · ` : "";
    return (
        <SetelanDialog
            lang={lang}
            title={judul}
            sub={`${di}${tgl(wib(saat.startsAt).tanggal, lang)}, ${jam(saat)}`}
            kotor={isi.join() !== awal.join()}
            kirim={() => kirim(awal, isi)}
            onClose={onClose}
        >
            <PilihOrang
                lang={lang}
                label={t.penguji}
                hint={t.tekan}
                people={urut}
                value={isi}
                onChange={setIsi}
                ket={ket}
            />
        </SetelanDialog>
    );
}
