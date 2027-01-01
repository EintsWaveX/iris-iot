/**
 * The running board's pieces (Phase 10, mockup c12-run), all from live data:
 *
 * - useMatriks: every group against every blank (GET /api/modul/matriks).
 * - SessionTrack: start to end with the now line, the extension zone and a
 *   mark for each moment (start, first right blank, the announcement).
 */
import { getJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { useAliran } from "../../lib/aliran-ruang";
import { useSiaran } from "../../lib/siaran";
import { kelompokLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";
import type { Part } from "../../lib/konsol-tugas";
import { jamLab } from "../shared/Instruments";
import { timeline, type Mark } from "../../lib/konsol-band";
import { SESI_CAP_MENIT } from "../../lib/jadwal";
import { BAND } from "./bandStrings";
import { selisihJam } from "../../lib/jam";
import { R } from "./runStrings";
import type { GroupRow, SesiRunning } from "./types";

/* ------------------------------------------------------------ the data */

export interface SelMatriks {
    isi: string;
    benar: boolean;
    percobaan: number;
    salah: number;
    oleh: string | null;
    olehNim?: string | null;
    pada: string | null;
    kunci: string;
}

export interface Matriks {
    modul: number;
    berkas: {
        slug: string;
        path: string;
        blank: { nomor: number; soal: string; baris: number; kode: string }[];
    }[];
    sel: Record<string, Record<string, SelMatriks>>;
}

/** `ended`: the answers of an ended session, by its id, with no live feed. */
export function useMatriks(on: boolean, lang: Lang, sesiId: number | null = null, ended = false) {
    const poll = usePoll(
        () =>
            getJson<{ ok: boolean } & Matriks>(
                `/api/modul/matriks?lang=${lang}${ended ? `&sesiId=${sesiId}` : ""}`,
            ).then((d) => (d.ok ? d : null)),
        60_000,
        on,
        ["sesi"],
        0,
        `${lang}:${sesiId}`,
    );
    // Phase 12: a checked blank lands in its cell straight from the session
    // room; a first try (no cell yet, so no key on screen) asks again.
    const status = useAliran(
        { ruang: "sesi", sesiId, aktif: on && sesiId !== null && !ended },
        ["jawaban"],
        (m) => {
            const d = m.d as Partial<JawabanAliran> | null;
            const cur = poll.data;
            const lama = d?.kelompokId && d.soal ? cur?.sel[d.kelompokId]?.[d.soal] : undefined;
            if (m.j !== "jawaban" || !d || !lama || lama.olehNim !== d.oleh) return poll.refresh();
            poll.ubah((x) =>
                x
                    ? {
                          ...x,
                          sel: {
                              ...x.sel,
                              [d.kelompokId!]: {
                                  ...x.sel[d.kelompokId!],
                                  [d.soal!]: {
                                      ...lama,
                                      isi: d.isi ?? lama.isi,
                                      benar: !!d.benar,
                                      salah: d.salah ?? lama.salah,
                                      percobaan: d.percobaan ?? lama.percobaan,
                                      pada: d.pada ?? lama.pada,
                                  },
                              },
                          },
                      }
                    : x,
            );
        },
        () => poll.refresh(),
    );
    useSiaran(["jawaban"], poll.refresh, on && !ended && status !== "live");
    return poll;
}

/** A blank result from the session room (api/modul cek) */
interface JawabanAliran {
    kelompokId: number;
    soal: string;
    isi: string;
    benar: boolean;
    salah: number;
    percobaan: number;
    oleh: string;
    pada: string;
}

/** One blank as a column: its question code and a short label, "P3" for
 *  the third blank of a publisher file when a module has several files. */
export interface Kolom {
    soal: string;
    label: string;
    slug: string;
    kode: string;
}

export function kolomDari(m: Matriks | null): Kolom[] {
    if (!m) return [];
    const many = m.berkas.length > 1;
    const huruf = m.berkas.map((b) => (b.slug.split("_").pop() ?? b.slug).charAt(0).toUpperCase());
    const unik = new Set(huruf).size === huruf.length;
    return m.berkas.flatMap((b, i) =>
        b.blank.map((x) => ({
            soal: x.soal,
            slug: b.slug,
            kode: x.kode,
            label: many ? `${unik ? huruf[i] : i + 1}${unik ? "" : "."}${x.nomor}` : String(x.nomor),
        })),
    );
}

type CellState = "b" | "w" | "e";
export const cellOf = (s: SelMatriks | undefined): CellState =>
    !s ? "e" : s.benar ? "b" : s.isi.trim() || s.percobaan > 0 ? "w" : "e";

/** Where a click goes: a view, a group, its tab, one blank. */
export interface GoTo {
    view?: "board" | "matrix" | "table";
    g?: number;
    tab?: Part;
    b?: string;
}

/* ---------------------------------------------------- the session track */

export function SessionTrack({
    sesi,
    durasi,
    groups,
    mtx,
    now,
    lang,
}: {
    sesi: SesiRunning;
    durasi: number;
    groups: GroupRow[];
    mtx: Matriks | null;
    now: number;
    lang: Lang;
}) {
    const r = R[lang];
    const kini = now + selisihJam(); // the server's clock
    const a = sesi.mulaiPada ? Date.parse(sesi.mulaiPada) : kini;
    const nomor = (id: number | string) =>
        kelompokLabel(groups.find((g) => String(g.id) === String(id))?.nomor ?? 0, lang);
    const marks: Mark[] = [];
    if (sesi.mulaiPada) marks.push({ t: a, label: r.mark.sesi });
    if (mtx) {
        let first: { t: number; g: string } | null = null;
        for (const [g, cells] of Object.entries(mtx.sel))
            for (const c of Object.values(cells))
                if (c.benar && c.pada && (!first || Date.parse(c.pada) < first.t)) first = { t: Date.parse(c.pada), g };
        if (first) marks.push({ t: first.t, label: r.mark.blank(nomor(first.g)) });
    }
    if (sesi.pengumumanPada) marks.push({ t: Date.parse(sesi.pengumumanPada), label: r.mark.info });
    const tl = timeline(a, durasi, marks, kini);
    const ext = SESI_CAP_MENIT - durasi;
    const hhmm = (t: number) => jamLab(new Date(t).toISOString());
    return (
        <div className="tl" role="group" aria-label={r.trackAria}>
            <div className="relative h-2.5 rounded-pill bg-surface-2">
                <span className="absolute inset-y-0 left-0 rounded-pill bg-accent" style={{ width: `${tl.nowPct}%` }} />
                {ext > 0 && <span className="tl__ext" style={{ left: `${tl.end}%`, width: `${100 - tl.end}%` }} />}
                {tl.marks.map((m, i) => (
                    <span
                        key={i}
                        className={m.warn ? "tl__mk tl__mk--warn" : "tl__mk"}
                        style={{ left: `${m.pct}%` }}
                        tabIndex={0}
                    >
                        <i />
                        <span>
                            {m.label} <b className="mono">{hhmm(m.t)}</b>
                        </span>
                    </span>
                ))}
                <span className="tl__now" style={{ left: `clamp(8px, ${tl.nowPct}%, 100% - 8px)` }}>
                    <b className="mono">{hhmm(kini)}</b>
                </span>
            </div>
            <div className="tl__axis">
                <span className="mono">{hhmm(a)}</span>
                {ext > 0 ? (
                    <>
                        <span className="tl__end mono" style={{ left: `${tl.end}%` }}>
                            {hhmm(a + durasi * 60_000)}
                        </span>
                        <span className="tl__extl" style={{ left: `${(tl.end + 100) / 2}%` }}>
                            {BAND[lang].extLabel(ext)}
                        </span>
                        <span className="mono">{hhmm(a + SESI_CAP_MENIT * 60_000)}</span>
                    </>
                ) : (
                    <span className="mono">{hhmm(a + durasi * 60_000)}</span>
                )}
            </div>
        </div>
    );
}
