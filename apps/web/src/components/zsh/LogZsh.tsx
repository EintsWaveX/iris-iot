import { useState } from "react";
import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { jamDetik } from "../../lib/app";
import Audit from "./Audit";
import { Tingkat } from "./Inspeksi";
import { useBerkala, usePanel } from "./zsh";

interface BarisLog {
    pada: number;
    tingkat: "info" | "warn" | "error";
    isi: string;
}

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
                        <Tingkat nilai={tingkat} onUbah={setTingkat} />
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
