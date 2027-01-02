/** A written report as PDF parts, block by block (lib/pdf.ts draws them). */
import { tanggalPanjang } from "../../../lib/app";
import { rupiah } from "../../../lib/team/payments";
import { hariLabel, kelompokLabel, modulLabel, slotLabel } from "../../../lib/labels";
import { hariIniWib } from "../../../lib/schedule/timetable";
import { jamServer } from "../../../lib/clock";
import { blokValid, type Blok, type SesiLaporan } from "../../../lib/reports/reports";
import { NILAI_KOMPONEN } from "../../../lib/scores/components";
import { unduhPdf, type BagianPdf } from "../../../lib/pdf";
import type { VBayar, VChart, VFoto, VKejadian, VKelompok, VNilai, VPraktikan, VSerial, VSesi, VSlot } from "../blocks";
import { jamSlot, labelSesi } from "../data";
import type { Ctx } from "../home/umum";
import type { Komentar, Laporan } from "./daftar";
import { DS } from "./strings";

/** One block as PDF parts. */
function blokKePdf(b: Blok, { t, lang, dir }: Ctx): BagianPdf[] {
    const v = b.v as never;
    switch (b.k) {
        case "p":
            return String(b.v ?? "").trim() ? [{ k: "p", teks: String(b.v) }] : [];
        case "h":
            return [{ k: "sub", teks: String(b.v ?? "") }];
        case "list":
            return ((b.v as string[]) ?? []).filter(Boolean).map((x) => ({ k: "p", teks: `•  ${x}` }));
        case "check":
            return ((b.v as [boolean, string][]) ?? []).map(([on, x]) => ({
                k: "p",
                teks: `${on ? "[x]" : "[ ]"}  ${x}`,
            }));
        case "callout":
            return [{ k: "p", teks: `»  ${String(b.v ?? "")}` }];
        case "div":
            return [{ k: "garis" }];
        case "sesi": {
            const s = v as VSesi;
            return [
                {
                    k: "kv",
                    baris: [
                        [t.blk.sesi[0], `${labelSesi(s, lang)} · ${modulLabel(s.modul, lang)}`],
                        [t.col.asisten, s.asisten.map((n) => dir.nama(n)).join(", ")],
                        [t.col.hadir, `${s.hadir[0]}/${s.hadir[1]}`],
                        [t.col.nilai, `${s.dinilai[0]}/${s.dinilai[1]}`],
                    ],
                },
            ];
        }
        case "kelompok": {
            const g = v as VKelompok;
            return [
                {
                    k: "kv",
                    baris: [
                        [kelompokLabel(g.nomor, lang, 0), g.sesi],
                        [t.members, g.anggota.join(", ")],
                        [t.holder, g.pemegang ? dir.nama(g.pemegang) : t.noHolder],
                        [t.progress, `${g.blank[0]}/${g.blank[1]}`],
                    ],
                },
            ];
        }
        case "praktikan": {
            const p = v as VPraktikan;
            return [
                {
                    k: "kv",
                    baris: [
                        [p.nama, `${p.nim} · ${kelompokLabel(p.nomor, lang, 0)} · ${p.sesi}`],
                        [
                            t.sTabs.nilai,
                            NILAI_KOMPONEN.filter((k) => p.skor[k] != null)
                                .map((k) => `${k} ${p.skor[k]}`)
                                .join(" · "),
                        ],
                    ],
                },
            ];
        }
        case "nilai": {
            const n = v as VNilai;
            return [
                { k: "p", teks: `${kelompokLabel(n.nomor, lang, 0)} · ${n.sesi}`, abu: true },
                {
                    k: "tabel",
                    kepala: [t.nama, ...NILAI_KOMPONEN],
                    baris: n.baris.map((r) => [r.nama, ...NILAI_KOMPONEN.map((k) => r.skor[k] ?? null)]),
                },
            ];
        }
        case "chart": {
            const c = v as VChart;
            const ys = c.pts.map((p) => p[1]);
            return [
                {
                    k: "kv",
                    baris: [
                        [t.blk.chart[0], `${t.metric[c.ukuran]} · ${c.server} · ${c.rentang}`],
                        ["Min / Max", `${Math.min(...ys)} / ${Math.max(...ys)}`],
                    ],
                },
            ];
        }
        case "kejadian": {
            const k = v as VKejadian;
            return [{ k: "p", teks: `${k.jam} · ${k.tag} · ${k.teks} (${k.sesi})` }];
        }
        case "foto": {
            const f = v as VFoto;
            return [{ k: "p", teks: `${f.nama}${f.cap ? ` · ${f.cap}` : ""}\n${f.url}`, abu: true }];
        }
        case "serial": {
            const s = v as VSerial;
            return [
                { k: "p", teks: `${kelompokLabel(s.nomor, lang, 0)} · ${s.sesi}`, abu: true },
                {
                    k: "tabel",
                    kepala: ["#", "TX", "RX", "ms"],
                    baris: s.baris.map((r) => [r.seq, r.tx ?? "", r.rx ?? "", r.delayMs]),
                },
            ];
        }
        case "slot": {
            const s = v as VSlot;
            return [
                {
                    k: "p",
                    teks: `${hariLabel(s.hari, lang)} · ${slotLabel(s.slot)} · ${jamSlot(s.slot)}: ${t.swap(dir.nama(s.dari), dir.nama(s.ke))}`,
                },
            ];
        }
        case "bayar": {
            const p = v as VBayar;
            return [{ k: "p", teks: `${p.teks} · ${rupiah(p.jumlah)}` }];
        }
    }
    return [];
}

/** Downloads a report as it stands on the screen. */
export async function unduhLaporan(
    d: Pick<Laporan, "id" | "judul" | "jenis" | "status" | "penulisNim" | "blok">,
    komentar: Komentar[],
    sesi: SesiLaporan | undefined,
    c: Ctx,
) {
    const { t, lang, dir } = c;
    const meta = [
        t.types[d.jenis],
        t.stat[d.status],
        dir.nama(d.penulisNim),
        sesi ? labelSesi(sesi, lang) : "",
        t.pdfMeta(tanggalPanjang(hariIniWib(jamServer()), lang)),
    ];
    const bagian: BagianPdf[] = [
        { k: "judul", teks: d.judul || t.untitled },
        { k: "meta", teks: meta.filter(Boolean).join(" · ") },
        { k: "garis" },
        ...d.blok.filter(blokValid).flatMap((b) => blokKePdf(b, c)),
    ];
    if (komentar.length)
        bagian.push(
            { k: "sub", teks: t.comments(komentar.length) },
            ...komentar.map((k) => ({ k: "p" as const, teks: `${dir.nama(k.nim)}: ${k.isi}` })),
        );
    await unduhPdf(`laporan-${d.id}`, bagian).then(
        () => window.Toast?.show(t.pdfDone, "ok"),
        () => window.Toast?.show(DS[lang].gagalAksi, "danger"),
    );
}
