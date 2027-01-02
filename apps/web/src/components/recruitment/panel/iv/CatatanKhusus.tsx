/**
 * Catatan Khusus (the interview workbook, 22 Nov 2026): the red notes and plus points a committee member ticks
 * about one CaAs, the label that follows from the ticks, a note of their own and (control seats) the label by
 * hand and the committee's conclusion. Every change is saved on its own, so two people writing about the same
 * CaAs never overwrite each other. A note and the conclusion are saved while they are typed (as the sheet's
 * answers are), so the other examiner reads them as they are written; leaving the box still saves at once.
 * Used in the interview sheet, in the PJ's room list and in Penilaian.
 * Its look is v2's: whoever shows it stands inside `.v2`.
 */
import { useEffect, useRef, useState } from "react";
import Badge from "../../../ui/Badge";
import Field from "../../../ui/Field";
import type { Lang } from "../../../../lib/language";
import { useTahanPergi } from "../../../../lib/unsaved";
import { isFail, isFinal, recPost } from "../../../../lib/recruitment/client";
import { endsWord, saveDelay } from "../../../../lib/recruitment/interview/sheet-sync";
import { useCatatan, type CatatanResponse } from "../../../../lib/recruitment/interview/client";
import { labelOf, type IvStage, type IvTag } from "../../../../lib/recruitment/interview/interview";
import { bi } from "./ivStrings";
import { CK } from "./catatanStrings";

const LABEL_TONE = { jago: "ok", perhatian: "warn", banyak: "danger", standar: undefined } as const;

interface Ketikan {
    note: string | null;
    fin: string | null;
}
/** What is typed about a CaAs and not stored yet. It outlives the card: a step further or a closed drawer loses nothing. */
const BELUM = new Map<string, Ketikan>();
export const adaCatatanBelum = (stage: IvStage, id: number) => BELUM.has(`${stage}:${id}`);

export default function CatatanKhusus({
    stage,
    id,
    lang,
    locked = false,
    readOnly = false,
}: {
    stage: IvStage;
    id: number;
    lang: Lang;
    /** The sheet is closed for writing (a control seat may still write) */
    locked?: boolean;
    /** Only reading (another CaAs's sheet opened from Penilaian): nothing can be ticked or typed, even by a control seat */
    readOnly?: boolean;
}) {
    const t = CK[lang];
    const q = useCatatan(stage, id);
    const d = q.data;
    const kunci = `${stage}:${id}`;
    const [sisa] = useState(() => (readOnly ? undefined : BELUM.get(kunci)));
    // What is typed and not yet saved; null means "show what the server holds".
    const [note, setNote] = useState<string | null>(sisa?.note ?? null);
    const [fin, setFin] = useState<string | null>(sisa?.fin ?? null);
    const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">(sisa ? "failed" : "idle");
    const latest = useRef({ note, fin });
    latest.current = { note, fin };
    const busy = useRef(false);
    const lagi = useRef(false);
    /** The last refusal was final: trying again changes nothing */
    const tolak = useRef(false);
    const flushRef = useRef<() => void>(() => {});
    // Closed right after typing: the last words still go out, once more if a save was on its way.
    const gone = useRef(false);
    useEffect(() => {
        gone.current = false;
        return () => {
            gone.current = true;
            flushRef.current();
        };
    }, []);
    const mineNow = d?.catatan.notes.find((n) => n.mine)?.text ?? "";
    const finNow = d?.catatan.final ?? "";
    const dirty = (note !== null && note.trim() !== mineNow) || (fin !== null && fin.trim() !== finNow);
    const ketikan = useRef<Ketikan | undefined>(undefined);
    useEffect(() => {
        if (readOnly) return;
        ketikan.current = dirty ? { note, fin } : undefined;
        if (ketikan.current) BELUM.set(kunci, ketikan.current);
        else BELUM.delete(kunci);
    }, [kunci, dirty, note, fin, readOnly]);
    useTahanPergi(dirty && state === "failed");

    // Typed text goes out soon after a word, or after a short pause, while it is typed. The local copy stays
    // until the box loses focus: the server keeps the text trimmed, and swapping it in mid-typing would eat a space.
    useEffect(() => {
        if (!dirty || state === "saving") return;
        const word = endsWord(fin !== null && fin.trim() !== finNow ? fin : (note ?? ""));
        const tm = setTimeout(() => flushRef.current(), saveDelay(word, 0, state === "failed"));
        return () => clearTimeout(tm);
    }, [dirty, note, fin, state, finNow]);

    if (!d)
        return (
            <section className="card pan-ck" aria-live="polite">
                <div className="card__head">
                    <h3>{t.title}</h3>
                </div>
                <p className="small">{q.ditolak ? t.refused : t.loading}</p>
            </section>
        );

    const closed = readOnly || (locked && !d.semua);
    const c = d.catatan;
    const mine = c.notes.find((n) => n.mine)?.text ?? "";
    const others = c.notes.filter((n) => !n.mine);
    const auto = labelOf({ ...c, label: null }, d.tags);
    const eff = labelOf(c, d.tags);

    const patch = (f: (o: CatatanResponse) => CatatanResponse) => q.ubah((o) => (o ? f(o) : o));
    flushRef.current = () => {
        if (busy.current) return void (lagi.current = gone.current);
        lagi.current = false;
        const { note: n, fin: f } = latest.current;
        const body: Record<string, unknown> = {};
        if (n !== null && n.trim() !== mine) body.note = n;
        if (f !== null && f.trim() !== c.final) body.final = f;
        if (!Object.keys(body).length) return;
        busy.current = true;
        void send(body).then((ok) => {
            busy.current = false;
            if (lagi.current) return flushRef.current();
            // The card is gone, and no newer one took the text over: it is this one's to clear, or to try again.
            if (!gone.current || BELUM.get(kunci) !== ketikan.current) return;
            if (ok) BELUM.delete(kunci);
            else if (!tolak.current) setTimeout(() => flushRef.current(), 5000);
        });
    };

    const send = async (body: Record<string, unknown>): Promise<boolean> => {
        setState("saving");
        const r = await recPost<CatatanResponse>("iv-catatan-save", { stage, id, ...body });
        tolak.current = isFail(r) && isFinal(r);
        if (isFail(r)) {
            setState("failed");
            q.refresh();
            return false;
        }
        patch((o) => ({ ...o, catatan: r.catatan, auto: r.auto, label: r.label }));
        setState("saved");
        return true;
    };

    const tick = (list: "red" | "plus", key: string, on: boolean) => {
        // Shown at once; the answer of the server replaces it.
        patch((o) => ({
            ...o,
            catatan: {
                ...o.catatan,
                [list]: on
                    ? [...o.catatan[list].filter((k) => k !== key), key]
                    : o.catatan[list].filter((k) => k !== key),
            },
        }));
        void send({ tick: { list, key, on } });
    };

    const column = (list: "red" | "plus", tags: IvTag[]) => (
        <fieldset className="pan-ck__kol">
            <legend>{list === "red" ? t.red : t.plus}</legend>
            {tags.map((g) => (
                <label key={g.key}>
                    <input
                        type="checkbox"
                        checked={c[list].includes(g.key)}
                        disabled={closed}
                        onChange={(e) => tick(list, g.key, e.target.checked)}
                    />
                    {bi(g.label, lang)}
                </label>
            ))}
        </fieldset>
    );

    return (
        <section className="card pan-ck">
            <div className="card__head">
                <h3>{t.title}</h3>
                <span className="flex flex-wrap items-center gap-2.5">
                    <span className="small">{t.counts(c.red.length, c.plus.length)}</span>
                    <Badge tone={LABEL_TONE[eff] ?? "muted"}>{t.labels[eff]}</Badge>
                </span>
            </div>
            <div className="grid tablet:grid-cols-2 gap-x-6 gap-y-4">
                {column("red", d.tags.red)}
                {column("plus", d.tags.plus)}
            </div>
            {!readOnly && (
                <Field label={t.myNote}>
                    <textarea
                        maxLength={800}
                        value={note ?? mine}
                        readOnly={closed}
                        placeholder={t.myNotePh}
                        onChange={(e) => setNote(e.target.value)}
                        onBlur={() => {
                            if (note === null || note.trim() === mine) return setNote(null);
                            void send({ note }).then((ok) => ok && setNote((x) => (x === note ? null : x)));
                        }}
                    />
                </Field>
            )}
            {(readOnly || others.length > 0) && (
                <div className="pan-ck__lain">
                    <h4>{readOnly ? t.allNotes : t.otherNotes}</h4>
                    {readOnly && c.notes.length === 0 && <p className="small">{t.noNotes}</p>}
                    {(readOnly ? c.notes : others).map((n) => (
                        <p key={n.key}>
                            <b>{t.roles[n.who] ?? n.who}</b> {n.text}
                        </p>
                    ))}
                </div>
            )}
            {readOnly && c.final && (
                <div className="pan-ck__lain">
                    <h4>{t.final}</h4>
                    <p>{c.final}</p>
                </div>
            )}
            {d.semua && !readOnly && (
                <>
                    <Field label={t.labelPick}>
                        <select value={c.label ?? ""} onChange={(e) => void send({ label: e.target.value || null })}>
                            <option value="">{`${t.labelAuto}: ${t.labels[auto]}`}</option>
                            {(["jago", "perhatian", "banyak", "standar"] as const).map((l) => (
                                <option key={l} value={l}>
                                    {t.labels[l]}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label={t.final}>
                        <textarea
                            maxLength={1500}
                            value={fin ?? c.final}
                            placeholder={t.finalPh}
                            onChange={(e) => setFin(e.target.value)}
                            onBlur={() => {
                                if (fin === null || fin.trim() === c.final) return setFin(null);
                                void send({ final: fin }).then((ok) => ok && setFin((x) => (x === fin ? null : x)));
                            }}
                        />
                    </Field>
                </>
            )}
            <p className="small empty:hidden" aria-live="polite">
                {state === "saving" ? t.saving : state === "saved" ? t.saved : state === "failed" ? t.failed : ""}
            </p>
        </section>
    );
}
