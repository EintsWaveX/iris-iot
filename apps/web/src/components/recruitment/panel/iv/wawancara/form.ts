/** The form of Wawancara or Mengajar (the setting of that name): read by the questions and the rules, changed one part at a time. */
import { canon } from "../../../../../lib/recruitment/exam/bank-rules";
import { isFail, ubahSetelan, useRecSettings } from "../../../../../lib/recruitment/client";
import { checkTemplate, IV_DEFAULT, type IvTemplate } from "../../../../../lib/recruitment/interview/interview";
import { cekMengajar } from "../../../../../lib/recruitment/interview/teaching";
import type { SettingMap } from "../../../../../lib/recruitment/settings";

export const sama = (a: unknown, b: unknown) => canon(a) === canon(b);

const CEK = { wawancara: checkTemplate, mengajar: cekMengajar };
export type Tahap = keyof typeof CEK;
export const tahapDari = (t: IvTemplate): Tahap => (t.ajar ? "mengajar" : "wawancara");
export const cekForm = (t: IvTemplate) => CEK[tahapDari(t)](t);

export function useForm(stage: Tahap) {
    const set = useRecSettings(true),
        semua = set.data?.settings,
        s = semua?.find((x) => x.key === stage);
    return {
        t: s ? (s.value as IvTemplate) : null,
        bisa: s?.canEdit === true,
        disesuaikan: s?.custom === true,
        semua,
        poll: set,
        segar: set.refresh,
    };
}
export type Form = ReturnType<typeof useForm>;

const BASI = new Error("basi");
export type Hasil = "ok" | "basi" | "gagal";
/** Applies `f` to a setting as it is now. `f` answers null when the part it changes is no longer what the person saw: nothing is written then. */
export async function ubahBagian<K extends keyof SettingMap>(
    key: K,
    bawaan: SettingMap[K],
    cek: (v: SettingMap[K]) => unknown,
    f: (kini: SettingMap[K]) => SettingMap[K] | null,
): Promise<Hasil> {
    try {
        const r = await ubahSetelan(key, (kini) => {
            const n = f({ ...bawaan, ...kini });
            if (!n || !cek(n)) throw BASI;
            return n;
        });
        return isFail(r) ? "gagal" : "ok";
    } catch (e) {
        if (e === BASI) return "basi";
        throw e;
    }
}
export const ubahForm = (stage: Tahap, f: (kini: IvTemplate) => IvTemplate | null) =>
    ubahBagian(stage, IV_DEFAULT[stage], cekForm, f);
