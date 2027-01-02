/** One Asisten's place in the lab, changed by ZSH: also for the Pencipta and for an alumnus, whom the Tim page leaves alone. */
import { useEffect, useState } from "react";
import { DIVISI, KATEGORI, STATUS_ORANG, divisiKepala, isKategori } from "../../lib/rights";
import { kategoriLabel, statusOrangLabel } from "../../lib/labels";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import { usePanel } from "./zsh";
import Switch from "../ui/Switch";

interface Tempat {
    status: string;
    /** "" is the Inti. */
    divisi: string;
    /** A head role, or "anggota". */
    jabatan: string;
    dev: boolean;
}

export default function UbahAsisten({
    a,
    onTutup,
}: {
    a: { nim: string; nama: string };
    onTutup: (tersimpan: boolean) => void;
}) {
    const { z, kabar } = usePanel();
    const [kini, setKini] = useState<Tempat | null>(null);
    const [draf, setDraf] = useState<Tempat | null>(null);
    const [sibuk, setSibuk] = useState(false);
    useEffect(() => {
        void z<{ orang: Tempat }>("akun-orang", { nim: a.nim }).then((r) => {
            if (!r.ok) return onTutup(false);
            setKini(r.orang);
            setDraf(r.orang);
        });
    }, [a.nim, z]);
    if (!kini || !draf) return null;

    const kepala = isKategori(draf.jabatan) ? divisiKepala(draf.jabatan) : null;
    const beda = (Object.keys(kini) as (keyof Tempat)[]).filter(
        // The division follows a head role, so it is not sent beside one.
        (k) => draf[k] !== kini[k] && !(k === "divisi" && kepala),
    );
    const setel = (x: Partial<Tempat>) => setDraf({ ...draf, ...x });
    async function simpan() {
        setSibuk(true);
        const isi = Object.fromEntries(beda.map((k) => [k, k === "divisi" ? draf![k] || null : draf![k]]));
        const r = await z("akun-ubah", { nim: a.nim, ...isi });
        setSibuk(false);
        if (!r.ok) return;
        kabar(`${a.nama} disimpan.`);
        onTutup(true);
    }

    return (
        <Dialog
            open
            onClose={() => onTutup(false)}
            title="Ubah Asisten"
            sub={a.nama}
            actions={
                <>
                    <button type="button" className="btn" onClick={() => onTutup(false)}>
                        Batal
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk || !beda.length}
                        aria-busy={sibuk || undefined}
                        onClick={() => void simpan()}
                    >
                        Simpan
                    </button>
                </>
            }
        >
            <div className="grid gap-5">
                <div className="seg" role="group" aria-label="Status">
                    {STATUS_ORANG.map((s) => (
                        <button
                            key={s}
                            type="button"
                            aria-pressed={draf.status === s}
                            onClick={() => setel({ status: s })}
                        >
                            {statusOrangLabel(s, "id")}
                        </button>
                    ))}
                </div>
                <Field label="Jabatan">
                    <select value={draf.jabatan} onChange={(e) => setel({ jabatan: e.target.value })}>
                        <option value="anggota">Anggota</option>
                        {KATEGORI.map((k) => (
                            <option key={k} value={k}>
                                {kategoriLabel(k, "id")}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label="Divisi" hint={kepala ? "Mengikuti jabatannya." : undefined}>
                    <select
                        value={kepala ?? draf.divisi}
                        disabled={!!kepala}
                        onChange={(e) => setel({ divisi: e.target.value })}
                    >
                        <option value="">Inti</option>
                        {DIVISI.map((d) => (
                            <option key={d}>{d}</option>
                        ))}
                    </select>
                </Field>
                <Switch checked={draf.dev} onChange={(on) => setel({ dev: on })} end>
                    <span>
                        <b>DEV</b>{" "}
                        <span className="small">
                            Jadwal, Server dan Profil, juga membuka Konsol PC Server tanpa persetujuan.
                        </span>
                    </span>
                </Switch>
            </div>
        </Dialog>
    );
}
