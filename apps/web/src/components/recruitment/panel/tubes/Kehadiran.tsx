/** Whether one member came: three buttons for whoever may note it, a word for the rest. */
import type { Lang } from "../../../../lib/language";
import type { TubesGiliran, TubesGiliranJawab } from "../../../../lib/recruitment/tubes/api";
import { HADIR, type Hadir } from "../../../../lib/recruitment/tubes/scores";
import Badge from "../../../ui/Badge";
import { useKirim } from "./bantu";
import { ML } from "./malamKata";

export const NADA_HADIR = { hadir: "ok", izin: "warn", alpa: "danger" } as const satisfies Record<Hadir, string>;

interface Hal {
    lang: Lang;
    g: TubesGiliran;
    a: TubesGiliran["anggota"][number];
    /** Nothing may change any more */
    tetap: boolean;
    refresh(): void;
    ubah(f: (d: TubesGiliranJawab) => TubesGiliranJawab): void;
}

export default function Kehadiran({ lang, g, a, tetap, refresh, ubah }: Hal) {
    const t = ML[lang].giliran,
        { sibuk, tekan } = useKirim(lang, refresh),
        id = a.candidateId;
    async function catat(hadir: Hadir | null) {
        if (await tekan("tubes-hadir", { teamId: g.id, id, hadir, dari: a.hadir }))
            ubah((x) => ({
                ...x,
                groups: x.groups.map((y) =>
                    y.id === g.id
                        ? { ...y, anggota: y.anggota.map((z) => (z.candidateId === id ? { ...z, hadir } : z)) }
                        : y,
                ),
            }));
    }
    if (tetap || !g.catat) return a.hadir && <Badge tone={NADA_HADIR[a.hadir]}>{t.hadir[a.hadir]}</Badge>;
    return (
        <span className="seg" role="group" aria-label={t.kehadiran(a.nama)}>
            {HADIR.map((h) => (
                <button
                    key={h}
                    type="button"
                    aria-pressed={a.hadir === h}
                    disabled={sibuk}
                    onClick={() => void catat(a.hadir === h ? null : h)}
                >
                    {t.hadir[h]}
                </button>
            ))}
        </span>
    );
}
