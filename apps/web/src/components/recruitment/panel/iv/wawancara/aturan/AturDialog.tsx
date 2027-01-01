/** A few fields of the form in one dialog, saved together and refused when somebody else changed the same fields meanwhile. */
import { useState, type ReactNode } from "react";
import type { Lang } from "../../../../../../lib/kelas";
import { IV_DEFAULT, type IvTemplate } from "../../../../../../lib/recruitment/interview";
import type { Ajar } from "../../../../../../lib/recruitment/mengajar";
import { bilang } from "../../../jadwal/bantu";
import SetelanDialog from "../../../SetelanDialog";
import { cekForm, sama, tahapDari, ubahForm } from "../form";
import { FK } from "../formKata";

/** A form with what only Mengajar has lying beside the rest, so that two people changing different rules never meet. */
type Rata = Omit<IvTemplate, "ajar"> & Ajar;
const rata = ({ ajar, ...t }: IvTemplate) => ({ ...t, ...ajar }) as Rata;
function pasang(t: IvTemplate, isi: Partial<Rata>): IvTemplate {
    const { ajar } = t;
    if (!ajar) return { ...t, ...isi };
    const punyaAjar = Object.entries(isi).filter(([k]) => k in ajar),
        lain = Object.entries(isi).filter(([k]) => !(k in ajar));
    return { ...t, ...Object.fromEntries(lain), ajar: { ...ajar, ...Object.fromEntries(punyaAjar) } };
}

export default function AturDialog<K extends keyof Rata>({
    lang,
    judul,
    sub,
    lebar,
    t: f,
    kunci,
    salah,
    segar,
    tutup,
    children,
}: {
    lang: Lang;
    judul: string;
    sub?: string;
    lebar?: boolean;
    t: IvTemplate;
    kunci: readonly K[];
    /** What to say when these fields cannot be used */ salah?: string | ((isi: Pick<Rata, K>) => string | undefined);
    segar(): void;
    tutup(): void;
    children(isi: Pick<Rata, K>, ubah: (x: Partial<Pick<Rata, K>>) => void): ReactNode;
}) {
    const t = FK[lang];
    const ambil = (x: IvTemplate) => Object.fromEntries(kunci.map((k) => [k, rata(x)[k]])) as Pick<Rata, K>;
    const [awal] = useState(() => ambil(f)),
        [isi, setIsi] = useState(awal);
    // The built-in red flag may name a parameter this form no longer has.
    const d = IV_DEFAULT[tahapDari(f)],
        keys = d.flag?.keys.filter((k) => f.params.some((x) => x.key === k)) ?? [],
        bawaan = ambil({ ...d, flag: keys.length ? { ...d.flag!, keys } : null });
    async function kirim() {
        if (!cekForm(pasang(f, isi))) return (typeof salah === "function" ? salah(isi) : salah) ?? t.dua;
        const r = await ubahForm(tahapDari(f), (k) => (sama(ambil(k), awal) ? pasang(k, isi) : null));
        if (r === "ok") {
            segar();
            bilang(t.disimpan);
        }
        return r === "ok" || (r === "basi" ? t.basi : false);
    }
    return (
        <SetelanDialog
            lang={lang}
            title={judul}
            sub={sub}
            size={lebar ? "wide" : undefined}
            kotor={!sama(isi, awal)}
            bawaan={sama(isi, bawaan)}
            onBawaan={() => setIsi(bawaan)}
            kirim={kirim}
            onClose={tutup}
        >
            {children(isi, (x) => setIsi((y) => ({ ...y, ...x })))}
        </SetelanDialog>
    );
}
