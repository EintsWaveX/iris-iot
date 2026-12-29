/** One part of Tubes' rules in a dialog: saved by itself, and refused when somebody else changed the same part meanwhile. */
import { useState, type ReactNode } from "react";
import type { Lang } from "../../../../../lib/kelas";
import { useRecSettings } from "../../../../../lib/recruitment/client";
import type { SettingMap } from "../../../../../lib/recruitment/settings";
import { checkTubes, TUBES_DEFAULT } from "../../../../../lib/recruitment/tubes";
import { TUBES_NILAI } from "../../../../../lib/recruitment/tubes-bawaan";
import { cekTubesNilai } from "../../../../../lib/recruitment/tubes-nilai";
import Stepper from "../../../../v2/Stepper";
import { sama, ubahBagian, type Hasil } from "../../iv/wawancara/form";
import { FK } from "../../iv/wawancara/formKata";
import { bilang } from "../../jadwal/bantu";
import SetelanDialog from "../../SetelanDialog";

type Kunci = "tubesNilai" | "tim";
type Cek = { [K in Kunci]: { bawaan: SettingMap[K]; cek(v: SettingMap[K]): unknown } };
const ATUR: Cek = {
  tubesNilai: { bawaan: TUBES_NILAI, cek: cekTubesNilai },
  tim: { bawaan: TUBES_DEFAULT, cek: checkTubes },
};

/** Changes one of the two settings as it is now; null from `f` means somebody else was first. */
export const ubahTubes = <K extends Kunci>(
  k: K,
  f: (kini: SettingMap[K]) => SettingMap[K] | null,
): Promise<Hasil> => ubahBagian(k, ATUR[k].bawaan, ATUR[k].cek, f);

/** Both settings behind Tubes' rules, or null while they are not there. */
export function useAtur() {
  const q = useRecSettings(true),
    cari = (k: Kunci) => q.data?.settings.find((x) => x.key === k),
    n = cari("tubesNilai"),
    tim = cari("tim");
  const d =
    n && tim
      ? {
          nilai: { ...TUBES_NILAI, ...(n.value as SettingMap["tubesNilai"]) },
          tim: tim.value as SettingMap["tim"],
          bisa: n.canEdit,
          bisaTim: tim.canEdit,
          disesuaikan: n.custom,
        }
      : null;
  return { d, q };
}
export type Atur = NonNullable<ReturnType<typeof useAtur>["d"]>;

export default function BagianDialog<K extends Kunci, I>({
  lang,
  judul,
  sub,
  lebar,
  kunci,
  kini,
  ambil,
  awal: mula,
  pasang,
  salah,
  selalu,
  segar,
  tutup,
  children,
}: {
  lang: Lang;
  judul: string;
  sub?: string;
  lebar?: boolean;
  kunci: K;
  kini: SettingMap[K];
  /** The part this dialog changes: when it is no longer what it was, nothing is saved */
  ambil(v: SettingMap[K]): unknown;
  /** What the form starts with */
  awal: I;
  pasang(v: SettingMap[K], isi: I): SettingMap[K];
  /** Why this cannot be saved, before it is tried */
  salah?(isi: I): string | undefined;
  /** Something new: Save sends it although nothing was changed */
  selalu?: boolean;
  segar(): void;
  tutup(): void;
  children(isi: I, ubah: (x: Partial<I>) => void): ReactNode;
}) {
  const t = FK[lang],
    [awal] = useState(mula),
    [dulu] = useState(() => ambil(kini)),
    [isi, setIsi] = useState(awal);
  async function kirim() {
    const galat = salah?.(isi) ?? (ATUR[kunci].cek(pasang(kini, isi)) ? undefined : t.dua);
    if (galat) return galat;
    const r = await ubahTubes(kunci, (k) => (sama(ambil(k), dulu) ? pasang(k, isi) : null));
    if (r === "ok") {
      segar();
      bilang(t.disimpan);
    }
    return r === "ok" || (r === "basi" ? t.basi : false);
  }
  return (
    <SetelanDialog
      lang={lang}
      title={judul}
      sub={sub}
      size={lebar ? "wide" : undefined}
      kotor={!sama(isi, awal)}
      selalu={selalu}
      kirim={kirim}
      onClose={tutup}
    >
      {children(isi, (x) => setIsi((y) => ({ ...y, ...x })))}
    </SetelanDialog>
  );
}

/** A named number with its stepper. */
export function Angka({
  lang,
  nama,
  hint,
  nilai,
  min,
  max,
  step,
  fmt,
  ubah,
}: {
  lang: Lang;
  nama: string;
  hint: string;
  nilai: number;
  min: number;
  max: number;
  step?: number;
  fmt?(n: number): string;
  ubah(n: number): void;
}) {
  return (
    <div className="ed__row" role="group" aria-label={nama}>
      <span>
        <b>{nama}</b>
        <span className="small">{hint}</span>
      </span>
      <Stepper
        lang={lang}
        value={nilai}
        min={min}
        max={max}
        step={step}
        fmt={fmt}
        onChange={(v) => ubah(Math.min(max, Math.max(min, v)))}
      />
    </div>
  );
}
