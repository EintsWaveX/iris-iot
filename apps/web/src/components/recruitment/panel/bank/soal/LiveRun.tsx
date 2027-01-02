/** Trying a Live Coding problem out in the bank: its test pairs, and what the judge answered. */
import { useEffect, useState } from "react";
import { CheckCircleIcon, PlusIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { C_LIMITS, type CSample } from "../../../../../lib/recruitment/livecode/c-problem";
import type { ProblemCheck } from "../../../../../lib/recruitment/livecode/problem-api";
import Badge from "../../../../ui/Badge";
import Field from "../../../../ui/Field";
import { PR } from "../../tes/bank/problemStrings";
import { BW } from "../bankKata";
import { Hapus } from "./bagian";

/** The samples a CaAs sees, or the hidden tests: input beside output, one block each. */
export function Pasangan({
    lang,
    k,
    rows,
    kunci,
    onUbah,
}: {
    lang: Lang;
    k: "samples" | "tests";
    rows: readonly CSample[];
    kunci: boolean;
    onUbah(f: (xs: CSample[]) => CSample[]): void;
}) {
    const t = PR[lang],
        batas = C_LIMITS[k],
        contoh = k === "samples",
        nama = contoh ? t.sampleN : t.testN;
    const [baru, setBaru] = useState(-1);
    return (
        <section className="card" data-bidang={k}>
            <h3>{contoh ? t.fSamples : t.fTests}</h3>
            <p className="small">{contoh ? t.samplesHint : t.testsHint}</p>
            {rows.map((x, i) => (
                <section className="pan-jawab__kotak" key={i} data-bidang={`${k}.${i}`} aria-label={nama(i + 1)}>
                    <div className="pan-jawab__kepala">
                        <b>{nama(i + 1)}</b>
                        {!kunci && (
                            <Hapus
                                label={`${t.remove}: ${nama(i + 1)}`}
                                boleh={rows.length > batas.min}
                                onHapus={() => onUbah((xs) => xs.filter((_, j) => j !== i))}
                            />
                        )}
                    </div>
                    <div className="grid gap-3 tablet:grid-cols-2">
                        {(["input", "output"] as const).map((s) => (
                            <Field key={s} label={s === "input" ? t.inLabel : t.outLabel}>
                                <textarea
                                    className="mono"
                                    rows={Math.min(8, Math.max(2, x[s].split("\n").length))}
                                    maxLength={C_LIMITS.io}
                                    spellCheck={false}
                                    readOnly={kunci}
                                    autoFocus={s === "input" && i === baru}
                                    value={x[s]}
                                    onChange={(e) =>
                                        onUbah((xs) => xs.map((y, j) => (j === i ? { ...y, [s]: e.target.value } : y)))
                                    }
                                />
                            </Field>
                        ))}
                    </div>
                </section>
            ))}
            {!kunci && (
                <button
                    type="button"
                    className="btn"
                    disabled={rows.length >= batas.max}
                    onClick={() => {
                        setBaru(rows.length);
                        onUbah((xs) => [...xs, { input: "", output: "" }]);
                    }}
                >
                    <PlusIcon aria-hidden="true" />
                    {contoh ? t.addSample : t.addTest}
                </button>
            )}
        </section>
    );
}

/** Where the key stands: waiting, broken, or how each hidden test came out. */
export function Hasil({
    lang,
    ok,
    berubah,
    cek,
}: {
    lang: Lang;
    ok: boolean | null;
    /** Judged content changed since: the last result says nothing */ berubah: boolean;
    cek: ProblemCheck | null;
}) {
    const t = PR[lang],
        l = BW[lang].live,
        menunggu = cek?.status === "antre" || cek?.status === "diambil";
    const [lama, setLama] = useState(false);
    useEffect(() => {
        setLama(false);
        if (!menunggu) return;
        const id = setTimeout(() => setLama(true), 20_000);
        return () => clearTimeout(id);
    }, [menunggu, cek?.id]);
    if (menunggu)
        return (
            <p className="gbanner" role="status">
                <span>{lama ? l.menungguLama : cek?.status === "diambil" ? t.checking : l.menunggu}</span>
            </p>
        );
    const baik = ok === true && !berubah,
        gagal = ok === false && !berubah,
        Ikon = baik ? CheckCircleIcon : WarningCircleIcon;
    return (
        <div className="pan-tulis__hasil" role="status">
            <p>
                <Badge tone={baik ? "ok" : gagal ? "danger" : "warn"}>
                    <Ikon aria-hidden="true" />
                    {baik ? t.keyOk : gagal ? t.keyBad : t.keyNo}
                </Badge>
                <span className="small">
                    {berubah
                        ? l.kunciBerubah
                        : cek?.status === "gagal"
                          ? t.checkAgent
                          : cek?.compileLog != null
                            ? t.checkCompile
                            : baik
                              ? t.keyOkHint
                              : gagal
                                ? t.keyBadHint
                                : t.keyNoHint}
                </span>
            </p>
            {cek?.compileLog != null && <pre>{cek.compileLog}</pre>}
            {!!cek?.verdicts.length && (
                <ul aria-label={t.checkTests}>
                    {cek.verdicts.map((v, i) => (
                        <li key={i}>
                            <Badge tone={v === "ac" ? "ok" : "danger"}>
                                {i + 1} · {t.verdict[v] ?? v}
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
