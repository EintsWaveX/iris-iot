/** Atur Ruang: the room's name, its proctors and, in a practice room, who takes the test. One save, with only what was changed here. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { isFail } from "../../../../../lib/recruitment/client";
import type { ConsoleView } from "../../../../../lib/recruitment/exam/room-api";
import Field from "../../../../ui/Field";
import SetelanDialog from "../../SetelanDialog";
import { TS } from "../tesStrings";
import PilihOrang from "./PilihOrang";
import { aturRuang, type Orang } from "./bantu";

const sama = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export default function AturRuang({
    lang,
    v,
    people,
    refresh,
    onClose,
}: {
    lang: Lang;
    v: ConsoleView;
    people: Orang[];
    refresh(): void;
    onClose(): void;
}) {
    const t = TS[lang],
        a = t.atur;
    const pengawas = v.pengawas.map((p) => p.nim);
    // A proctor who is no longer an Assistant stays on the list, or nobody could take them off.
    const calon = [...people, ...v.pengawas.filter((p) => !people.some((x) => x.nim === p.nim))];
    const [awal, setAwal] = useState({
        nama: v.room.title,
        pengawas,
        ikut: v.seats.map((s) => s.nim),
    });
    const [isi, setIsi] = useState(awal);
    const [ulang, setUlang] = useState(0);
    const beda = {
        nama: isi.nama.trim() !== awal.nama,
        pengawas: !sama(isi.pengawas, awal.pengawas),
        ikut: !sama(isi.ikut, awal.ikut),
    };

    async function kirim() {
        if (!isi.nama.trim()) return a.butuhNama;
        const r = await aturRuang(lang, {
            id: v.room.id,
            slotId: v.room.slot?.id,
            rehearsal: v.room.rehearsal,
            ...(beda.nama && { title: isi.nama.trim() }),
            ...(beda.pengawas && { pengawas: isi.pengawas, dari: awal.pengawas }),
            ...(beda.ikut && {
                peserta: isi.ikut.filter((n) => !awal.ikut.includes(n)),
                lepas: awal.ikut.filter((n) => !isi.ikut.includes(n)),
            }),
        });
        refresh();
        if (!isFail(r)) {
            window.Toast?.show(a.disimpan, "ok");
            return true;
        }
        if (r.kode !== "berubah") return a.bad[r.kode] ?? false;
        // Nothing was saved. The list becomes the colleague's, so the next save is made on what is true now.
        const kini = Array.isArray(r.kini) ? (r.kini as string[]) : pengawas;
        setAwal((x) => ({ ...x, pengawas: kini }));
        setIsi((x) => ({ ...x, pengawas: kini }));
        setUlang((n) => n + 1);
        return a.berubah;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={a.judul}
            sub={v.room.title}
            size={v.room.rehearsal ? "wide" : undefined}
            kotor={beda.nama || beda.pengawas || beda.ikut}
            kirim={kirim}
            onClose={onClose}
        >
            <Field label={a.nama}>
                <input value={isi.nama} maxLength={60} onChange={(e) => setIsi({ ...isi, nama: e.target.value })} />
            </Field>
            <div className={v.room.rehearsal ? "grid grid-cols-2 gap-3 items-start" : undefined}>
                <PilihOrang
                    key={ulang}
                    lang={lang}
                    label={a.pengawas}
                    hint={a.pengawasIsi}
                    people={calon}
                    value={isi.pengawas}
                    onChange={(x) => setIsi({ ...isi, pengawas: x })}
                />
                {v.room.rehearsal && (
                    <PilihOrang
                        lang={lang}
                        label={a.peserta}
                        hint={a.pesertaIsi}
                        people={people}
                        value={isi.ikut}
                        onChange={(x) => setIsi({ ...isi, ikut: x })}
                    />
                )}
            </div>
        </SetelanDialog>
    );
}
