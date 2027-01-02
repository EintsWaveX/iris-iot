/** The picked blank's card, and the notes under a blank's line: its state, who filled it and the help it has earned. */
import { jamMenit } from "../../lib/app";
import { SALAH_UNTUK_BANTUAN, SALAH_UNTUK_BANTUAN1, SALAH_UNTUK_JAWABAN } from "../../lib/module/journal-code";
import { C } from "./codeStrings";
import type { BlankState, CodeMode } from "./useBlankAnswers";
import { useMemo } from "react";
import { pecahKode } from "../../lib/module/inline-code";

/**
 * A sentence with its code in the code editor's font (lib/module/inline-code.ts):
 * "getService() mencari layanan ... GROUP_ID ...".
 */

function KodeTeks({ teks }: { teks: string }) {
    const potongan = useMemo(() => pecahKode(teks), [teks]);
    return (
        <>
            {potongan.map((p, i) =>
                p.kode ? (
                    <code key={i} className="kode-inline">
                        {p.teks}
                    </code>
                ) : (
                    p.teks
                ),
            )}
        </>
    );
}

/** What an Asisten sees around a blank (kunci's `bantu`). */
export interface Bantu {
    kenapa: string;
    bantuan1: string;
    bantuan: string;
    bantuan3: string;
    juga: string[];
}

export type St = "empty" | "ok" | "bad" | "peer" | "key";

type T = (typeof C)["id"];

/** A hint or the explanation, under the blank's line and in its detail. */
export function Note({
    tone,
    label,
    text,
    jawaban,
    t,
}: {
    tone: "hint" | "ok";
    label: string;
    text: string;
    /** From the third wrong try: the answer. */ jawaban?: string;
    t?: T;
}) {
    return (
        <p className="knote" data-tone={tone}>
            <b>{label}</b> <KodeTeks teks={text} />
            {jawaban && t && (
                <>
                    {text ? " " : ""}
                    {t.answerIs}
                    <b className="font-mono font-bold wrap-anywhere">{jawaban}</b>
                </>
            )}
        </p>
    );
}

/** The picked blank: its state, who filled it, and the help it has earned. */
export default function BlankCard(p: {
    t: T;
    mode: CodeMode;
    n: number;
    st: St;
    kata: string;
    line: number;
    tip: string;
    e: BlankState | undefined;
    kunci: string | null;
    bantu: Bantu | undefined;
}) {
    const { t, n, st, e } = p;
    return (
        <section className="bdet" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
                <h3>{t.blankTitle(n)}</h3>
                <span className="kst" data-st={st}>
                    {p.kata}
                </span>
            </div>
            <p className="small">{t.lineTip(p.line, p.tip)}</p>

            {p.mode === "asisten" ? (
                <>
                    {p.kunci !== null ? (
                        <p>
                            <b>{t.keyLabel}</b> <code className="mono">{p.kunci}</code>
                            {(p.bantu?.juga.length ?? 0) > 0 && (
                                <span className="small">
                                    {" "}
                                    {t.accepted}: <code className="mono">{p.bantu!.juga.join(", ")}</code>
                                </span>
                            )}
                        </p>
                    ) : (
                        <p className="small">{t.keysOff}</p>
                    )}
                    {p.kunci !== null && p.bantu?.kenapa && <Note tone="ok" label={t.explain} text={p.bantu.kenapa} />}
                    {([1, 2, 3] as const).map((k) => {
                        const teks = p.bantu?.[k === 1 ? "bantuan1" : k === 2 ? "bantuan" : "bantuan3"];
                        return teks ? <Note key={k} tone="hint" label={t.hintStudents(k)} text={teks} /> : null;
                    })}
                    {p.bantu && <p className="small">{t.hintStudentsAnswer}</p>}
                </>
            ) : (
                <>
                    {st === "bad" && e?.isi && (
                        <p className="small">
                            {t.lastAnswer}: <code className="mono">{e.isi}</code>
                        </p>
                    )}
                    {e?.oleh && e.pada && st !== "empty" && (
                        <p className="small">{t.filledBy(e.oleh, jamMenit(e.pada))}</p>
                    )}
                    {e?.benar ? (
                        e.kenapa && <Note tone="ok" label={t.explain} text={e.kenapa} />
                    ) : (
                        <>
                            {e?.bantuanKe ? (
                                <Note
                                    tone="hint"
                                    label={t.hintTier(e.bantuanKe)}
                                    text={e.bantuan ?? ""}
                                    jawaban={e.bantuanJawaban}
                                    t={t}
                                />
                            ) : (
                                p.mode === "now" && (
                                    <p className="small">
                                        {t.hintLocked(Math.max(1, SALAH_UNTUK_BANTUAN1 - (e?.salah ?? 0)))}
                                    </p>
                                )
                            )}
                            {p.mode === "now" && !!e?.bantuanKe && e.bantuanKe < 3 && (
                                <p className="small">
                                    {t.hintNext(
                                        Math.max(
                                            1,
                                            (e.bantuanKe === 1 ? SALAH_UNTUK_BANTUAN : SALAH_UNTUK_JAWABAN) -
                                                (e.salah ?? 0),
                                        ),
                                    )}
                                </p>
                            )}
                        </>
                    )}
                </>
            )}
        </section>
    );
}
