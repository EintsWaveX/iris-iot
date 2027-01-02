/** The position and the division that follows it, and who stands in the way of a head role. Shared by one person's sheet and Tambah Asisten. */
import { HandshakeIcon } from "@phosphor-icons/react";
import { DIVISI, KATEGORI, divisiKepala, isKategori } from "../../lib/rights";
import { kategoriLabel } from "../../lib/labels";
import Field from "../ui/Field";
import { namaJabatan, tglWib, type Ctx, type Pemegang, type TimData } from "./data";

/** Who else holds this head role now; only a handover moves it. */
export const pemegangLain = (data: TimData, jabatan: string, nim: string): Pemegang | undefined =>
    data.pemegang.find((h) => h.kategori === jabatan && h.nim !== nim);

export default function PilihJabatan({
    c,
    nilai,
    divisi,
    bentrok,
    hint,
    onUbah,
}: {
    c: Ctx;
    nilai: string;
    divisi: string;
    bentrok?: Pemegang;
    hint?: string;
    onUbah: (x: { jabatan: string } | { divisi: string }) => void;
}) {
    const { data, t, lang, w } = c;
    const kepala = isKategori(nilai) ? divisiKepala(nilai) : null;
    return (
        <>
            <Field label={t.position} hint={hint}>
                <select value={nilai} onChange={(e) => onUbah({ jabatan: e.target.value })}>
                    <option value="anggota">{t.anggota}</option>
                    {KATEGORI.map((k) => {
                        const h = data.pemegang.find((x) => x.kategori === k);
                        return (
                            <option key={k} value={k}>
                                {h
                                    ? t.heldBy(kategoriLabel(k, lang), w.kode(h.nim))
                                    : t.vacantOpt(kategoriLabel(k, lang))}
                            </option>
                        );
                    })}
                </select>
            </Field>
            {bentrok && (
                <div className="gbanner gbanner--warn" role="status">
                    <HandshakeIcon aria-hidden="true" />
                    <p>
                        <b>{t.clashTitle(namaJabatan(bentrok.kategori, lang), w.who(bentrok.nim))}</b>
                        <br />
                        <span>{t.clashBody(tglWib(bentrok.mulai, lang), w.kode(bentrok.nim))}</span>
                    </p>
                </div>
            )}
            <Field label={t.division} hint={kepala ? t.divFollows : undefined}>
                <select
                    value={kepala ?? divisi}
                    disabled={!!kepala}
                    onChange={(e) => onUbah({ divisi: e.target.value })}
                >
                    <option value="">{t.core}</option>
                    {DIVISI.map((d) => (
                        <option key={d}>{d}</option>
                    ))}
                </select>
            </Field>
        </>
    );
}
