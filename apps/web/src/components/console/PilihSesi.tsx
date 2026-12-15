/**
 * Parallel sessions (2026-12-15): which running session this Konsol shows, and a way to start another one
 * while sessions run. One chip per running session when two or more run; the pick rides along on every
 * request as X-Sesi (lib/app.ts aturSesiPilihan), so the whole Konsol follows it.
 */
import SegmentedControl from "../ui/SegmentedControl";
import { dict } from "../../lib/app";
import { modulLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";

export interface SesiBerjalan {
  id: number;
  modul: number;
  mulai: string;
  jenis: "reguler" | "susulan" | "tot";
  jumlahKelompok: number;
  kelompokDari: number;
}

export const PS = dict({
  id: {
    judul: "Sesi berjalan",
    chip: (m: string, jam: string, k: number) => `${m} · ${jam} · ${k} kelompok`,
    lain: "Sesi lain",
    kembali: "Kembali ke sesi berjalan",
  },
  en: {
    judul: "Running sessions",
    chip: (m: string, jam: string, k: number) => `${m} · ${jam} · ${k} groups`,
    lain: "Another session",
    kembali: "Back to the running session",
  },
  zh: {
    judul: "进行中的课",
    chip: (m: string, jam: string, k: number) => `${m} · ${jam} · ${k} 组`,
    lain: "另一节课",
    kembali: "回到进行中的课",
  },
});

export default function PilihSesi({
  lang,
  berjalan,
  aktif,
  onPilih,
  onLain,
}: {
  lang: Lang;
  berjalan: SesiBerjalan[];
  aktif: number;
  onPilih: (id: number) => void;
  onLain: () => void;
}) {
  const p = PS[lang];
  return (
    <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      {berjalan.length > 1 && (
        <SegmentedControl
          aria-label={p.judul}
          value={String(aktif)}
          onValueChange={(v) => Number(v) !== aktif && onPilih(Number(v))}
          options={berjalan.map((s) => ({
            value: String(s.id),
            label: p.chip(modulLabel(s.modul, lang), s.mulai, s.jumlahKelompok),
          }))}
        />
      )}
      <button type="button" className="btn btn--sm" onClick={onLain}>
        {p.lain}
      </button>
    </div>
  );
}
