import { useState } from "react";
import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { jamDetik } from "../../lib/app";
import Audit from "./Audit";
import { useBerkala, usePanel } from "./zsh";

interface BarisLog {
    pada: number;
    tingkat: "info" | "warn" | "error";
    isi: string;
}

const TINGKAT = { semua: "Semua", warn: "Peringatan", error: "Galat" };

export default function LogZsh() {
    const { z } = usePanel();
    const [log, setLog] = useState<BarisLog[] | null>(null);
    const [tingkat, setTingkat] = useState("semua");
    const [jeda, setJeda] = useState(false);
    useBerkala(
        () => void (jeda || z<{ log: BarisLog[] }>("log", { diam: true }).then((r) => r.ok && setLog(r.log))),
        5_000,
    );
    const tampil = log?.filter((b) => tingkat === "semua" || b.tingkat === tingkat);
    return (
        <>
            <section className="card">
                <div className="card__head">
                    <h2>Log Server</h2>
                    <div className="acts">
                        <div className="seg" role="group" aria-label="Tingkat">
                            {Object.entries(TINGKAT).map(([id, nama]) => (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={tingkat === id}
                                    onClick={() => setTingkat(id)}
                                >
                                    {nama}
                                </button>
                            ))}
                        </div>
                        <button type="button" className="btn" aria-pressed={jeda} onClick={() => setJeda(!jeda)}>
                            {jeda ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
                            {jeda ? "Lanjut" : "Jeda"}
                        </button>
                    </div>
                </div>
                {tampil?.length ? (
                    <ol className="zsh__log mono small">
                        {tampil.map((b, i) => (
                            <li key={`${b.pada}-${i}`} data-tingkat={b.tingkat}>
                                <span>{jamDetik(new Date(b.pada).toISOString())}</span>
                                <span>{b.isi}</span>
                            </li>
                        ))}
                    </ol>
                ) : (
                    <p className="small">
                        {!log
                            ? "Memuat…"
                            : log.length
                              ? "Tidak ada baris dengan tingkat ini."
                              : "Belum ada baris sejak web dinyalakan."}
                    </p>
                )}
            </section>
            <section className="card">
                <div className="card__head">
                    <div>
                        <h2>Audit ZSH</h2>
                        <p className="small">
                            Setiap perubahan dari panel ini: kapan, di mana, nilai sebelum dan sesudah. Tidak bisa
                            dihapus dari panel.
                        </p>
                    </div>
                </div>
                <Audit banyak={50} lanjut />
            </section>
        </>
    );
}
