/** The question cards of one interview: the template's that apply to this CaAs, by group, and the reader's own. */
import { useEffect, useState } from "react";
import type { Lang } from "../../../../../../lib/language";
import type { IvSheetResponse } from "../../../../../../lib/recruitment/interview/client";
import type { IvQuestion } from "../../../../../../lib/recruitment/interview/interview";
import type { SheetBase } from "../../../../../../lib/recruitment/interview/sheet-sync";
import { bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";

export const SAYA = "saya";
/** Kept in this browser only, under v1's key: never in the template or on the server. */
interface Simpanan {
    extra: { id: string; t: string }[];
    ans: Record<string, string>;
    skip: string[];
}

export function useKartuku(id: number) {
    const kunci = `iris:rec:own:wawancara:${id}`;
    const [k, setK] = useState<Simpanan>(() => {
        try {
            const v = JSON.parse(localStorage.getItem(kunci) ?? "null");
            if (v && Array.isArray(v.extra) && v.ans && typeof v.ans === "object")
                return { extra: v.extra, ans: v.ans, skip: Array.isArray(v.skip) ? v.skip : [] };
        } catch {
            /* no storage: start with none */
        }
        return { extra: [], ans: {}, skip: [] };
    });
    useEffect(() => {
        try {
            if (k.extra.length) localStorage.setItem(kunci, JSON.stringify(k));
        } catch {
            /* the cards still show */
        }
    }, [k]);
    return {
        ...k,
        tambah: (t: string) =>
            setK((x) => ({
                ...x,
                extra: [
                    ...x.extra,
                    { id: `x${Math.max(0, ...x.extra.map((e) => Number(e.id.slice(1)) || 0)) + 1}`, t },
                ],
            })),
        jawab: (q: string, v: string) => setK((x) => ({ ...x, ans: { ...x.ans, [q]: v } })),
        lewati: (q: string) => setK((x) => ({ ...x, skip: tukar(x.skip, q) })),
    };
}
export type Kartuku = ReturnType<typeof useKartuku>;
export const tukar = (a: string[], x: string) => (a.includes(x) ? a.filter((y) => y !== x) : [...a, x]);

export interface Grup {
    key: string;
    nama: string;
    soal: IvQuestion[];
    selesai: number;
    menit: number;
}

/** The groups with a card for this CaAs, in the template's order, then one's own. A form that did not say (null) shows the card, with a note to ask. */
export function grupKartu(d: IvSheetResponse, isi: SheetBase, k: Kartuku, tulis: boolean, lang: Lang): Grup[] {
    const berlaku = d.template.questions.filter(
        (q) =>
            !q.only ||
            (q.only === "lab" ? isi.answers._lab === "1" : q.only === "fm" ? d.cond.fm : d.cond[q.only] !== false),
    );
    const beres = (q: string) => !!isi.answers[q]?.trim() || isi.skipped.includes(q);
    const grup = [...new Set(berlaku.map((q) => q.g))].map((key) => {
        const soal = berlaku.filter((q) => q.g === key),
            g = d.template.groups.find((x) => x.key === key);
        return {
            key,
            nama: g ? bi(g.label, lang) : key,
            soal,
            selesai: soal.filter((q) => beres(q.id)).length,
            menit: soal.reduce((n, q) => n + q.m, 0),
        };
    });
    const soal = k.extra.map((e): IvQuestion => ({
        id: e.id,
        g: SAYA,
        m: 0,
        p: "",
        t: { id: e.t, en: e.t },
        h: null,
        only: null,
    }));
    return tulis
        ? [
              ...grup,
              {
                  key: SAYA,
                  nama: LM[lang].mine,
                  soal,
                  selesai: soal.filter((q) => k.ans[q.id]?.trim() || k.skip.includes(q.id)).length,
                  menit: 0,
              },
          ]
        : grup;
}
