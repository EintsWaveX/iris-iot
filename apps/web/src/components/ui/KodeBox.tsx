import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

/** A row of one-character boxes (the session code, an asisten's code, a Kode CaAs). The value keeps a space for an empty box, so clearing
 *  the middle one keeps the last. Typing moves on, Backspace on an empty box goes back, the arrows move, a paste fills the row. */
type Jenis = "angka" | "huruf";
/** One kind for the whole row, or the first box's and the others'. */
type JenisBaris = Jenis | readonly [Jenis, Jenis];
const jenisDi = (j: JenisBaris, i: number): Jenis => (typeof j === "string" ? j : j[i ? 1 : 0]);
const cocok = (c: string, j: Jenis) => (j === "angka" ? /\d/ : /[a-z]/i).test(c);
/** The characters that fit, one per box from box `i` on. */
const saring = (x: string, jenis: JenisBaris, i: number) =>
    [...x].reduce((v, c) => (cocok(c, jenisDi(jenis, i + v.length)) ? v + c.toUpperCase() : v), "");

/** `ketik` lands in box `i` and runs on; `ke` is the box the cursor goes to. */
export function isiKotak(
    value: string,
    n: number,
    i: number,
    ketik: string,
    jenis: JenisBaris,
): { value: string; ke: number } {
    if (!ketik) return { value: hapusKotak(value, i), ke: i };
    const masuk = saring(ketik, jenis, i).slice(0, n - i);
    if (!masuk) return { value, ke: i };
    const lama = value.padEnd(n);
    return {
        value: (lama.slice(0, i) + masuk + lama.slice(i + masuk.length)).trimEnd(),
        ke: Math.min(i + masuk.length, n - 1),
    };
}
export const hapusKotak = (value: string, i: number): string =>
    (value.slice(0, i) + " " + value.slice(i + 1)).trimEnd();

export default function KodeBox(p: {
    /** Box `i` gets the id `${id}-${i}`. */
    id: string;
    value: string;
    onChange(v: string): void;
    onEnter(): void;
    jenis: JenisBaris;
    n: number;
    /** The row's own name, or the id of the text that names it. */
    label?: string;
    labelledBy?: string;
    /** The name of box `i`, counted from 1. */
    tiap(i: number): string;
    describedBy?: string;
    invalid?: boolean;
    disabled?: boolean;
    autoFocus?: boolean;
    autoComplete?: "one-time-code" | "username";
}) {
    const kotak = useRef<(HTMLInputElement | null)[]>([]);
    const pindah = (i: number) => kotak.current[i]?.focus();
    const isi = (i: number, ketik: string) => {
        const r = isiKotak(p.value, p.n, i, ketik, p.jenis);
        p.onChange(r.value);
        if (r.ke !== i) pindah(r.ke);
    };
    const tombol = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
        const ada = !!p.value[i]?.trim();
        if (e.key === "Backspace" && !ada && i > 0) {
            p.onChange(hapusKotak(p.value, i - 1));
            pindah(i - 1);
        } else if (e.key === "ArrowLeft" && i > 0) pindah(i - 1);
        else if (e.key === "ArrowRight" && i < p.n - 1) pindah(i + 1);
        else if (e.key === "Enter") p.onEnter();
        else return;
        e.preventDefault();
    };
    // A paste is the whole code, wherever the cursor is.
    const tempel = (e: ClipboardEvent<HTMLInputElement>) => {
        const r = isiKotak("", p.n, 0, e.clipboardData.getData("text"), p.jenis);
        if (!r.value) return;
        e.preventDefault();
        p.onChange(r.value);
        pindah(r.ke);
    };
    return (
        <div className={`kd4 kd4--${p.n}`} role="group" aria-label={p.label} aria-labelledby={p.labelledBy}>
            {Array.from({ length: p.n }, (_, i) => (
                <input
                    key={i}
                    ref={(el) => {
                        kotak.current[i] = el;
                    }}
                    id={`${p.id}-${i}`}
                    className="cell mono"
                    value={(p.value[i] ?? "").trim()}
                    onChange={(e) => isi(i, e.target.value)}
                    onKeyDown={(e) => tombol(i, e)}
                    onPaste={tempel}
                    onFocus={(e) => e.target.select()}
                    inputMode={jenisDi(p.jenis, i) === "angka" ? "numeric" : undefined}
                    autoCapitalize={jenisDi(p.jenis, i) === "huruf" ? "characters" : undefined}
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete={i === 0 ? p.autoComplete : "off"}
                    autoFocus={i === 0 && p.autoFocus}
                    maxLength={p.n} // a phone keyboard may drop the whole code into one box
                    disabled={p.disabled}
                    aria-label={p.tiap(i + 1)}
                    aria-invalid={p.invalid || undefined}
                    aria-describedby={p.describedBy}
                />
            ))}
        </div>
    );
}
