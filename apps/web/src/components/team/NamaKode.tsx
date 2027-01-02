/** The full name and the three-letter code, checked while it is typed. Shared by one person's sheet and Tambah Asisten. */
import { kodeLepas, sudahPergi } from "../../lib/team/assistant-code";
import { KODE_RE } from "../../lib/recruitment/admission/admission";
import Field from "../ui/Field";
import type { Ctx, TimData } from "./data";

const holders = (data: TimData, kode: string, nim: string) =>
    data.orang.filter((o) => o.nim !== nim && o.kode?.toUpperCase() === kode);

/** Whether this name and code may be saved for `nim`. */
export const namaKodeSah = (data: TimData, { nama, kode }: { nama: string; kode: string }, nim: string) =>
    nama.trim().length >= 3 && KODE_RE.test(kode) && holders(data, kode, nim).every((o) => sudahPergi(o.status));

export default function NamaKode({
    c: { data, t },
    nama,
    kode,
    nim,
    onUbah,
}: {
    c: Ctx;
    nama: string;
    kode: string;
    /** Whose they are; "" for somebody new. */ nim: string;
    onUbah: (x: { nama: string } | { kode: string }) => void;
}) {
    const held = holders(data, kode, nim);
    const taken = held.some((o) => !sudahPergi(o.status));
    const codes = data.orang.map((o) => o.kode ?? "");
    return (
        <>
            <Field label={t.fullName}>
                <input
                    value={nama}
                    maxLength={120}
                    autoComplete="off"
                    onChange={(e) => onUbah({ nama: e.target.value })}
                />
            </Field>
            <Field
                label={t.code}
                error={taken ? t.codeTaken : undefined}
                hint={held.length && !taken ? t.codeLeft(held[0].nama, kodeLepas(kode, codes)) : undefined}
            >
                <input
                    className="mono"
                    value={kode}
                    maxLength={3}
                    autoComplete="off"
                    onChange={(e) => onUbah({ kode: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })}
                />
            </Field>
        </>
    );
}
