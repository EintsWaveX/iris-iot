import { useEffect, useRef, useState } from "react";
import { usePanel, pesanZsh, type Jawaban } from "./zsh";

interface Baris {
    isi: string;
    nada?: "err" | "muted";
}
/** A command of the fixed list becomes one of the panel's own actions on the server, with that action's locks. */
export default function Terminal() {
    const { z } = usePanel();
    const [baris, setBaris] = useState<Baris[]>([
        {
            isi: "IRIS ZSH · ketik help untuk daftar perintah. Perintah tulis tercatat di Audit.",
            nada: "muted",
        },
    ]);
    const [sibuk, setSibuk] = useState(false);
    const lalu = useRef<{ isi: string[]; di: number }>({ isi: [], di: 0 });
    const kotak = useRef<HTMLDivElement>(null);
    const masuk = useRef<HTMLInputElement>(null);
    useEffect(() => {
        kotak.current?.scrollTo({ top: kotak.current.scrollHeight });
        if (!sibuk) masuk.current?.focus({ preventScroll: true });
    }, [baris, sibuk]);

    async function jalankan(teks: string) {
        lalu.current = {
            isi: [...lalu.current.isi, teks].slice(-50),
            di: Math.min(lalu.current.isi.length + 1, 50),
        };
        if (teks === "clear") return setBaris([]);
        const tulis = (b: Baris) => setBaris((d) => [...d, b].slice(-500));
        tulis({ isi: `zsh@iris:~$ ${teks}` });
        setSibuk(true);
        const r: Jawaban<{ teks?: string; tautan?: string; id?: string }> = await z("terminal", { teks, diam: true });
        setSibuk(false);
        if (!r.ok) tulis({ isi: pesanZsh(r), nada: "err" });
        else
            tulis({
                isi:
                    r.teks ??
                    (r.tautan
                        ? `${r.tautan}\n(berlaku 30 menit, sekali pakai)`
                        : r.id
                          ? "diminta ke PC Server, hasilnya di Sistem"
                          : "selesai"),
            });
    }

    return (
        <div className="zsh__term" ref={kotak} onClick={() => getSelection()?.isCollapsed && masuk.current?.focus()}>
            <ol className="mono small" aria-live="polite">
                {baris.map((b, i) => (
                    <li key={i} className={b.nada}>
                        {b.isi}
                    </li>
                ))}
            </ol>
            <label className="zsh__termin mono">
                <span>zsh@iris:~$</span>
                <input
                    ref={masuk}
                    aria-label="Perintah"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    disabled={sibuk}
                    onKeyDown={(e) => {
                        const el = e.currentTarget;
                        if (e.key === "Enter" && el.value.trim()) {
                            void jalankan(el.value.trim());
                            el.value = "";
                        } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                            e.preventDefault();
                            const l = lalu.current;
                            l.di = Math.min(Math.max(l.di + (e.key === "ArrowUp" ? -1 : 1), 0), l.isi.length);
                            el.value = l.isi[l.di] ?? "";
                        }
                    }}
                />
            </label>
        </div>
    );
}
