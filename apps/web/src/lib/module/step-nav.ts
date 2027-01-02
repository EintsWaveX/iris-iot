/** The module page's steps: where Prev and Next lead, and what being further on finishes. */
import type { StepId } from "../../components/module/useLangkah";

/**
 * The steps Prev and Next open from `kini`, passing over any step `lewat`
 * names (a TP whose window is not open), so their labels name where they go.
 */
export function tetangga(
    steps: StepId[],
    kini: StepId,
    lewat: (s: StepId) => boolean,
): { prev: StepId | null; next: StepId | null } {
    const i = steps.indexOf(kini);
    return {
        prev:
            steps
                .slice(0, Math.max(0, i))
                .reverse()
                .find((s) => !lewat(s)) ?? null,
        next: steps.slice(i + 1).find((s) => !lewat(s)) ?? null,
    };
}

/** The steps to read (Modul, Ringkasan) that lie before `kini`: being further on finishes them. */
export function sudahLewat(steps: StepId[], kini: StepId): StepId[] {
    return steps.slice(0, Math.max(0, steps.indexOf(kini))).filter((s) => s === "modul" || s === "brief");
}
