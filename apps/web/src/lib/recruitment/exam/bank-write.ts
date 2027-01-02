/**
 * Writing the bank's Markdown + YAML file, in the form bank-read.ts reads back.
 */
// ===== Imports =====

import type { QuestionDraft } from "./bank-read.js";
import type { Blank, BlankKey, CodeLang, FixSlot, Image, Item } from "./types.js";

// ===== Types =====

/** What the export is given: a draft with its database id. */
export type ExportItem = QuestionDraft;

// ===== Constants =====

const FENCE_LANG: Record<CodeLang, string> = { c: "c", text: "text" };

// ===== Functions =====

/** A scalar as YAML wants it. */
function scalar(v: string | number | boolean): string {
    if (typeof v !== "string") return String(v);
    return /^[A-Za-z0-9_./][A-Za-z0-9 _./()+-]*$/.test(v) &&
        !/^(true|false|null|yes|no|on|off|~|-?\d[\d.e+-]*)$/i.test(v) &&
        !/\s$/.test(v)
        ? v
        : JSON.stringify(v);
}

const flow = (v: unknown): string => JSON.stringify(v).replace(/,/g, ", ");

/** JSON with the comma spacing only between items, never inside a string. */
function flowList(xs: unknown[]): string {
    return `[${xs.map((x) => JSON.stringify(x)).join(", ")}]`;
}

/** A fence long enough to hold the text. */
function fenced(info: string, src: string): string[] {
    let n = 3;
    for (const m of src.matchAll(/`{3,}/g)) n = Math.max(n, m[0].length + 1);
    const f = "`".repeat(n);
    return [f + info, ...src.split("\n"), f];
}

/** Backticks around a whole line, long enough not to meet its own. */
function inlineCode(text: string): string {
    let n = 1;
    for (const m of text.matchAll(/`+/g)) n = Math.max(n, m[0].length + 1);
    const f = "`".repeat(n);
    return f + text + f;
}

const cell = (s: string) => s.replace(/\|/g, "\\|");

function writeBody(q: ExportItem): string[] {
    const out: string[] = [];
    const prompt = (p: string) => {
        if (p !== "") out.push(...p.split("\n"), "");
    };
    switch (q.format) {
        case "single": {
            const b = q.body as { prompt: string; options: Item[] };
            prompt(b.prompt);
            const a = q.answer as { correct: string };
            for (const o of b.options) out.push(`- [${o.id === a.correct ? "x" : " "}] ${o.text}`);
            break;
        }
        case "multi": {
            const b = q.body as { prompt: string; options: Item[] };
            prompt(b.prompt);
            const a = q.answer as { correct: string[] };
            for (const o of b.options) out.push(`- [${a.correct.includes(o.id) ? "x" : " "}] ${o.text}`);
            break;
        }
        case "lines": {
            const b = q.body as { prompt: string; code: { lang: CodeLang; src: string } };
            prompt(b.prompt);
            out.push(...fenced(FENCE_LANG[b.code.lang], b.code.src));
            break;
        }
        case "fix": {
            const b = q.body as {
                prompt: string;
                code: { lang: CodeLang; src: string };
                slots: FixSlot[];
            };
            const a = q.answer as { picks: Record<number, string> };
            prompt(b.prompt);
            out.push(...fenced(FENCE_LANG[b.code.lang], b.code.src));
            for (const s of b.slots) {
                out.push("", `### Baris ${s.line}`);
                for (const o of s.options)
                    out.push(`- [${a.picks[s.line] === o.id ? "x" : " "}] ${inlineCode(o.text)}`);
            }
            break;
        }
        case "order": {
            const b = q.body as { prompt: string; lang: CodeLang; lines: Item[] };
            const a = q.answer as { order: string[] };
            prompt(b.prompt);
            const text = new Map(b.lines.map((l) => [l.id, l.text]));
            out.push(...fenced(FENCE_LANG[b.lang], a.order.map((id) => text.get(id) ?? "").join("\n")));
            break;
        }
        case "match": {
            const b = q.body as { prompt: string; left: Item[]; right: Item[] };
            const a = q.answer as { pairs: Record<string, string> };
            prompt(b.prompt);
            const right = new Map(b.right.map((r) => [r.id, r.text]));
            const paired = new Set(Object.values(a.pairs));
            out.push("| Kiri | Kanan |", "|---|---|");
            for (const l of b.left) out.push(`| ${cell(l.text)} | ${cell(right.get(a.pairs[l.id]) ?? "")} |`);
            for (const r of b.right) if (!paired.has(r.id)) out.push(`|  | ${cell(r.text)} |`);
            break;
        }
        case "fitb": {
            const b = q.body as { prompt: string; code?: { lang: CodeLang; src: string } };
            prompt(b.prompt);
            if (b.code) out.push(...fenced(FENCE_LANG[b.code.lang], b.code.src));
            break;
        }
    }
    while (out.length && out[out.length - 1] === "") out.pop();
    return out;
}

function writeFront(q: ExportItem): string[] {
    const y: string[] = [];
    if (q.id !== undefined) y.push(`id: ${q.id}`);
    y.push(`part: ${q.part}`, `lang: ${q.lang}`, `format: ${q.format}`, `status: ${q.status}`);
    y.push(`title: ${scalar(q.title)}`);
    if (q.sample) y.push("sample: true");
    if ((q.body as { points?: number }).points) y.push(`points: ${(q.body as { points: number }).points}`);
    if ((q.format === "single" || q.format === "multi") && (q.body as { shuffle: boolean }).shuffle === false)
        y.push("shuffle: false");
    if (q.format === "lines") y.push(`bugs: ${flow((q.answer as { lines: number[] }).lines)}`);
    if (q.format === "order") {
        const a = q.answer as { order: string[]; also: string[][] };
        if (a.also.length)
            y.push(`also: [${a.also.map((o) => flow(o.map((id) => a.order.indexOf(id) + 1))).join(", ")}]`);
    }
    if (q.format === "fitb") {
        const b = q.body as { blanks: Blank[] };
        const a = q.answer as { blanks: Record<number, BlankKey> };
        y.push("blanks:");
        for (const bl of b.blanks) {
            const k = a.blanks[bl.n];
            const parts = [`accept: ${flowList(k?.accept ?? [])}`];
            if (k?.case) parts.push(`case: ${k.case}`);
            if (k?.space) parts.push(`space: ${k.space}`);
            if (bl.width !== undefined) parts.push(`width: ${bl.width}`);
            if (bl.hint !== undefined) parts.push(`hint: ${JSON.stringify(bl.hint)}`);
            y.push(`  ${bl.n}: { ${parts.join(", ")} }`);
        }
    }
    const imgs = (q.body as { images?: Image[] }).images;
    if (imgs?.length) {
        y.push("images:");
        for (const i of imgs)
            y.push(
                `  - { id: ${scalar(i.id)}, key: ${scalar(i.key)}, alt: ${JSON.stringify(i.alt)}, w: ${i.w}, h: ${i.h} }`,
            );
    }
    return y;
}

/** The file for these questions; `parseBank` reads back what this writes. */
export function writeBank(items: ExportItem[]): string {
    const out: string[] = [];
    for (const q of items) {
        if (out.length) out.push("");
        out.push("---", ...writeFront(q), "---", ...writeBody(q));
    }
    return out.join("\n") + "\n";
}
