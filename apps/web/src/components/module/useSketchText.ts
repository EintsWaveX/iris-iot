/** One sketch as its group reads it: the group's own lines, the Hunt's network and board key, coloured and cut into lines. */
import { useMemo } from "react";
import { getJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { jaringanValid, type Jaringan } from "../../lib/hunt/network";
import type { BlankSegment } from "../../lib/module/blanks";
import {
    isiKunciPapanSegments,
    needsPersonalization,
    personalizeJaringanSegments,
    personalizeSegments,
} from "../../lib/module/group-identity";
import { BLANK_MARK, detectLang, tokenize, type Token } from "../../lib/module/highlight";
import type { BerkasEntry } from "./BlankFile";
import { usePerburuan } from "./HuntStep";
import type { CodeMode } from "./useBlankAnswers";

type Item = { t: "tok"; tok: Token; text: string } | { t: "blank"; seg: BlankSegment };

export function useSketchText({
    file,
    mode,
    modul,
    grup,
    wakil,
    jaringanDraft,
}: {
    file: BerkasEntry;
    mode: CodeMode;
    modul: number;
    /** Whose lines; null = not known yet */
    grup: number | null;
    wakil?: { nomor: number };
    /** The Hunt's network, from the group's saved answers */
    jaringanDraft: Jaringan | null;
}) {
    const berkas = file.slug;
    // A group's own lines: the Praktikan's group, or the one an Asisten reads.
    const segments = useMemo(() => {
        if (grup === null || !needsPersonalization(file.slug)) return file.segments;
        try {
            return personalizeSegments(file.slug, file.segments, grup);
        } catch (err) {
            console.error(err);
            return file.segments;
        }
    }, [file.slug, file.segments, grup]);

    // Module 4: the group's board key fills HUNT_KEY as soon as the Asisten
    // has opened the hunt (the step's own data, so it follows Mulai at once).
    const perburuan = usePerburuan(mode === "now" && modul === 4, wakil?.nomor);
    const kunciPapan = perburuan.data?.kunciPapan ?? null;
    // An Asisten has no hunt of their own to read it from: the lab's setting.
    const jaringanAsisten = usePoll(
        () => getJson<{ jaringan?: unknown }>("/api/session/jaringan"),
        60_000,
        mode === "asisten" && modul === 4,
        ["server", "sesi"],
        0,
        "jaringan-blankfile",
    );
    const jaringan: Jaringan | null =
        [perburuan.data?.jaringan, jaringanDraft, jaringanAsisten.data?.jaringan].find(jaringanValid) ?? null;
    const tampil = useMemo(() => {
        try {
            const untukJaringan = jaringan ? personalizeJaringanSegments(berkas, segments, jaringan) : segments;
            return isiKunciPapanSegments(berkas, untukJaringan, kunciPapan);
        } catch (err) {
            console.error(err);
            return segments;
        }
    }, [berkas, segments, jaringan, kunciPapan]);

    // Colour the sketch once per template, then cut it into lines, each
    // knowing which blanks it holds.
    const lines = useMemo(() => {
        const full = tampil.map((s) => (s.kind === "text" ? s.text : BLANK_MARK)).join("");
        const tokens = tokenize(full, detectLang(full));
        const bl = tampil.filter((s): s is BlankSegment => s.kind === "blank");
        const out: Item[][] = [[]];
        let b = 0;
        for (const tok of tokens) {
            tok.text.split(BLANK_MARK).forEach((part, pc) => {
                if (pc > 0 && bl[b]) out[out.length - 1].push({ t: "blank", seg: bl[b++] });
                part.split("\n").forEach((piece, li) => {
                    if (li > 0) out.push([]);
                    if (piece) out[out.length - 1].push({ t: "tok", tok, text: piece });
                });
            });
        }
        return out;
    }, [tampil]);

    const lineOf = useMemo(() => {
        const m = new Map<number, number>();
        lines.forEach((items, i) => {
            for (const it of items) if (it.t === "blank") m.set(it.seg.nomor, i);
        });
        return m;
    }, [lines]);

    return { lines, lineOf, jaringan, kunciPapan };
}
