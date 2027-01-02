/** The questions of a stage's form as a Word file. */
import type { Lang } from "../../../../lib/language";
import { unduhDocx, type DocxLine } from "../../../../lib/docx";
import type { IvStage, IvTemplate } from "../../../../lib/recruitment/interview/interview";
import { bi, IV } from "./ivStrings";
import { TP } from "./templateStrings";

export function unduhTemplate(d: IvTemplate, stage: IvStage, lang: Lang) {
    const p = TP[lang];
    const out: DocxLine[] = [
        { kind: "title", text: p.docTitle(IV(lang).title[stage]) },
        { kind: "heading", text: p.docParams },
        ...d.params.flatMap((x, i): DocxLine[] => [
            { kind: "text", text: `${i + 1}. ${bi(x.label, lang)}` },
            ...x.ind.map((y): DocxLine => ({ kind: "note", text: `- ${bi(y, lang)}` })),
        ]),
        { kind: "heading", text: p.docQuestions },
    ];
    let last: string | null = null;
    d.questions.forEach((q, i) => {
        if (q.g !== last) {
            last = q.g;
            const g = d.groups.find((x) => x.key === q.g);
            out.push({ kind: "heading", text: g ? bi(g.label, lang) : p.other });
        }
        // The rows of Mengajar are not scored by question.
        const par = d.ajar ? undefined : d.params.find((x) => x.key === q.p);
        out.push({
            kind: "text",
            text: `${i + 1}. ${bi(q.t, lang)}${q.m ? ` (${p.docMinutes(q.m)})` : ""}${
                par ? ` [${bi(par.label, lang)}]` : ""
            }${q.only ? ` (${p.q.special})` : ""}`,
        });
        if (q.h) out.push({ kind: "note", text: bi(q.h, lang) });
    });
    for (const m of d.ajar?.modul ?? []) {
        out.push({ kind: "heading", text: bi(m.judul, lang) });
        let no = 0;
        for (const x of m.isi)
            if ("tanya" in x) out.push({ kind: "text", text: `${++no}. ${bi(x.tanya, lang)}` });
            else
                for (const baris of ("kode" in x ? x.kode : bi(x.teks, lang)).split("\n"))
                    out.push({ kind: "note", text: baris });
    }
    unduhDocx(`template-${stage}`, out);
}
