/** Picking the examiners of one group, or the PJ of the evening: who is free stands first, with what the others already do. */
import { useState } from "react";
import type { Lang } from "../../../../lib/kelas";
import type { TubesBoard, TubesBoardTeam } from "../../../../lib/recruitment/tubes-api";
import PilihOrang from "../tes/malam/PilihOrang";
import SetelanDialog from "../SetelanDialog";
import { ML } from "./malamKata";

/** `t` null: the PJ. */
export default function PilihPenguji({
    lang,
    b,
    t,
    sub,
    kirim,
    tutup,
}: {
    lang: Lang;
    b: TubesBoard;
    t: TubesBoardTeam | null;
    sub: string;
    kirim(aksi: string, body: unknown): Promise<string | null>;
    tutup(): void;
}) {
    const w = ML[lang].plot;
    const [awal] = useState(t ? t.penguji : b.pj),
        [isi, setIsi] = useState(awal);
    const lain = (nim: string) => b.teams.filter((x) => x.id !== t?.id && x.penguji.includes(nim));
    const jam = t?.giliran,
        bentrok = (nim: string) =>
            jam ? lain(nim).find((x) => x.giliran && x.giliran[0] < jam[1] && jam[0] < x.giliran[1]) : undefined;
    const [urut] = useState(() =>
        [...b.asisten].sort(
            (x, y) =>
                Number(!!bentrok(x.nim)) - Number(!!bentrok(y.nim)) ||
                lain(x.nim).length - lain(y.nim).length ||
                x.kode.localeCompare(y.kode),
        ),
    );
    const ket = (nim: string) => {
        const x = bentrok(nim),
            n = lain(nim).length;
        return x ? w.sibuk(x.name) : t && b.pj.includes(nim) ? w.jagaPj : n ? w.beban(n) : null;
    };
    const simpan = async () =>
        (await (t
            ? kirim("tubes-penguji", { teamId: t.id, nims: isi, dari: awal })
            : kirim("tubes-pj", { nims: isi, dari: awal }))) ?? true;
    return (
        <SetelanDialog
            lang={lang}
            title={t ? w.penguji(t.name) : w.pj}
            sub={sub}
            kotor={isi.join() !== awal.join()}
            kirim={simpan}
            onClose={tutup}
        >
            <PilihOrang
                lang={lang}
                label={t ? w.label : w.pj}
                hint={w.tekan}
                people={urut}
                value={isi}
                onChange={setIsi}
                ket={ket}
            />
        </SetelanDialog>
    );
}
