/** One table from a backup: first how it differs from now, then, after its name is typed, its rows are put back. The job on the
 *  PC does both (deploy/zsh-job.mjs); rows that are only in the table now stay. */
import { useEffect, useState } from "react";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import HoldButton from "../ui/HoldButton";
import type { Tugas } from "./Sistem";
import { bilangan, usePanel } from "./zsh";

export default function PulihkanTabel(p: {
    cadangan: string[];
    tugas: Tugas | null;
    /** The PC is busy with a request. */
    sibuk: boolean;
    onMinta(aksi: string, isi: Record<string, unknown>, ok: string): Promise<void>;
    onTutup(): void;
}) {
    const { z } = usePanel();
    const [nama, setNama] = useState(p.cadangan[0]);
    const [tabel, setTabel] = useState("");
    const [ketik, setKetik] = useState("");
    const [semua, setSemua] = useState<string[]>([]);
    useEffect(() => {
        void z<{ tabel: { nama: string }[] }>("db-tabel", { diam: true }).then(
            (r) => r.ok && setSemua(r.tabel.map((t) => t.nama)),
        );
    }, [z]);
    const t = p.tugas;
    const cocok = t?.arg === nama && t.tabel === tabel;
    const beda = cocok && t.aksi === "tabel-banding" && t.keadaan === "ok" ? t.hasil : undefined;
    const pulih = beda ? beda.hilang + beda.beda : 0;

    return (
        <Dialog
            open
            onClose={p.onTutup}
            title="Pulihkan Satu Tabel"
            sub="Bandingkan dulu. Belum ada yang berubah sampai Anda menahan tombol terakhir."
            actions={
                beda && pulih > 0 ? (
                    <HoldButton
                        label="Tahan untuk Pulihkan"
                        disabled={p.sibuk || ketik !== tabel}
                        onHeld={() =>
                            void p
                                .onMinta(
                                    "tabel-pulihkan",
                                    { nama, tabel, ketik },
                                    `Tabel ${tabel} dipulihkan. Cadangan sebelumnya tersimpan.`,
                                )
                                .then(p.onTutup)
                        }
                    />
                ) : (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={p.sibuk || !tabel}
                        aria-busy={p.sibuk || undefined}
                        onClick={() => void p.onMinta("tabel-banding", { nama, tabel }, "Selesai dibandingkan.")}
                    >
                        Bandingkan
                    </button>
                )
            }
        >
            <div className="grid gap-5">
                <Field label="Cadangan">
                    <select value={nama} onChange={(e) => setNama(e.target.value)}>
                        {p.cadangan.map((c) => (
                            <option key={c}>{c}</option>
                        ))}
                    </select>
                </Field>
                <Field label="Tabel" hint="Tabel yang sebagian isinya disembunyikan dari ZSH ditolak.">
                    <select value={tabel} onChange={(e) => setTabel(e.target.value)}>
                        <option value="">Pilih tabel</option>
                        {semua.map((x) => (
                            <option key={x}>{x}</option>
                        ))}
                    </select>
                </Field>
                {beda && (
                    <ul className="zsh__list" role="status">
                        <li>
                            <b className="mono">{bilangan(beda.hilang)}</b> baris hilang sejak itu: akan kembali
                        </li>
                        <li>
                            <b className="mono">{bilangan(beda.beda)}</b> baris berbeda: akan ditimpa isi cadangan
                        </li>
                        <li>
                            <b className="mono">{bilangan(beda.baru)}</b> baris lebih baru dari cadangan: dibiarkan
                        </li>
                    </ul>
                )}
                {beda && pulih === 0 && <p>Tidak ada yang perlu dipulihkan dari cadangan ini.</p>}
                {beda && pulih > 0 && (
                    <Field
                        label={`Ketik ${tabel} untuk memulihkan`}
                        hint="Cadangan baru dibuat dulu. Situs tetap jalan."
                    >
                        <input
                            type="text"
                            className="mono"
                            autoComplete="off"
                            value={ketik}
                            onChange={(e) => setKetik(e.target.value)}
                        />
                    </Field>
                )}
                {cocok && t.keadaan === "gagal" && (
                    <p className="zsh__err" role="alert">
                        Ditolak. Alasannya ada di tab Sistem.
                    </p>
                )}
            </div>
        </Dialog>
    );
}
