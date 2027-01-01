/** The stages of one upload as the upload sheet lists them (page 05). A stage that did not happen is never said to have. */
import type { UploadProgress } from "./upload-flow";

/** An upload's progress, and what the sheet must remember of it. */
export interface UploadLihat extends UploadProgress {
    /** Where it stood when it failed. */
    dari?: UploadProgress;
    /** Which board's code it writes, as chosen when it started. */
    role?: string;
    /** The chip was erased: the last way of writing an ESP32 skips that. */
    terhapus?: boolean;
}
export type Tahap = "build" | "queue" | "dl" | "erase" | "write" | "done";

export function tahap(pico: boolean, s: UploadLihat): { k: Tahap; s: "" | "done" | "now" | "fail" }[] {
    const di = s.stage === "error" ? s.dari : s;
    if (!di || di.stage === "idle" || di.stage === "error") return [];
    const kini: Tahap =
        di.stage === "done"
            ? "done"
            : pico
              ? "write"
              : di.stage === "building"
                ? di.pos && s.stage !== "error"
                    ? "queue"
                    : "build"
                : di.stage === "downloading"
                  ? "dl"
                  : di.phase === "erase"
                    ? "erase"
                    : "write";
    const semua: Tahap[] = pico ? ["write", "done"] : ["queue", "build", "dl", "erase", "write", "done"];
    const lewatHapus = !s.terhapus && (kini === "write" || kini === "done");
    const urut = semua.filter((k) => (k !== "queue" || kini === "queue") && (k !== "erase" || !lewatHapus));
    const i = urut.indexOf(kini);
    return urut.map((k, n) => ({
        k,
        s: n < i || di.stage === "done" ? "done" : n > i ? "" : s.stage === "error" ? "fail" : "now",
    }));
}
