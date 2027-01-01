/** The groups the questions stand in: their names, their order, new ones, and the empty ones deleted. */
import { useState } from "react";
import type { Lang } from "../../../../../../lib/kelas";
import { idBaru, MAX_GROUPS, sortByGroups, type IvTemplate } from "../../../../../../lib/recruitment/interview";
import { bilang } from "../../../jadwal/bantu";
import SetelanDialog from "../../../SetelanDialog";
import DwiBahasa from "../DwiBahasa";
import { sama, tahapDari, ubahForm } from "../form";
import { FK } from "../formKata";

export default function KelompokDialog({
    lang,
    t: f,
    segar,
    tutup,
}: {
    lang: Lang;
    t: IvTemplate;
    segar(): void;
    tutup(): void;
}) {
    const t = FK[lang],
        a = t.tanya,
        [awal] = useState(f.groups),
        [isi, setIsi] = useState(awal);
    async function kirim() {
        if (isi.some((g) => !g.label.id.trim() || !g.label.en.trim())) return t.dua;
        const r = await ubahForm(tahapDari(f), (k) =>
            sama(k.groups, awal) && k.questions.every((q) => isi.some((g) => g.key === q.g))
                ? sortByGroups({ ...k, groups: isi })
                : null,
        );
        if (r === "ok") {
            segar();
            bilang(t.disimpan);
        }
        return r === "ok" || (r === "basi" ? t.basi : false);
    }
    return (
        <SetelanDialog
            lang={lang}
            title={a.kel}
            sub={a.kelSub}
            size="wide"
            kotor={!sama(isi, awal)}
            kirim={kirim}
            onClose={tutup}
        >
            <DwiBahasa
                lang={lang}
                nama={a.kel}
                nilai={isi}
                ubah={setIsi}
                baru={() => ({
                    key: idBaru(
                        "g",
                        isi.map((g) => g.key),
                    ),
                    label: { id: "", en: "" },
                    ...(f.ajar && { aturan: 2 }),
                })}
                tambah={a.kelTambah}
                panjang={60}
                maks={MAX_GROUPS}
                tahan={(g) => {
                    const n = f.questions.filter((q) => q.g === g.key).length;
                    return n ? a.kelIsi(n) : undefined;
                }}
            />
        </SetelanDialog>
    );
}
