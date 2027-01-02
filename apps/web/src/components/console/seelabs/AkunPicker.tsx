/** The lender picker for one group (a second group, or any group of a third
 *  session that day), shared by the running session's score tab and the
 *  SeeLabs page an ended session opens from "Pilih Akun SeeLabs". */
import { useState } from "react";
import { kelompokLabel } from "../../../lib/labels";
import { useDirektori } from "../../../lib/team/people";
import type { Lang } from "../../../lib/language";
import { kirimSeelabs, type SeelabsData } from "./data";
import { SL, pesanSl } from "./strings";

/** What a group needs, from where `meNim` stands in this session. */
export function keperluanAkun(seelabs: SeelabsData | null, meNim: string, nomor: number) {
    const sg = seelabs?.kelompok.find((x) => x.nomor === nomor) ?? null;
    const punyaku = seelabs ? seelabs.kelompok.filter((x) => x.penilai === meNim).map((x) => x.nomor) : [];
    const mine = !!sg && sg.penilai === meNim;
    // My account already carries two earlier sessions today: every group of
    // this one needs a lender, the lowest numbered included.
    const penuh = mine && !!seelabs?.penuh.includes(meNim);
    const kedua = mine && punyaku.indexOf(nomor) > 0;
    return { sg, punyaku, penuh, kedua, perlu: penuh || kedua };
}

/** One group's lender choices and the save, for v1's dropdown and the Konsol's group page. */
export function useAkunPinjaman({
    lang,
    seelabs,
    nomor,
    meNim,
    onChanged,
}: {
    lang: Lang;
    seelabs: SeelabsData | null;
    nomor: number;
    meNim: string;
    onChanged: () => void;
}) {
    const t = SL[lang];
    const dir = useDirektori();
    const [busy, setBusy] = useState(false);
    const { sg } = keperluanAkun(seelabs, meNim, nomor);
    if (!sg || !seelabs) return null;
    const label = kelompokLabel(nomor, lang);
    // Whoever this group's holder covers is offered first; the rest in the
    // usual order.
    const saran = seelabs.saran?.[nomor];
    const pemberi = saran ? [saran, ...seelabs.pemberi.filter((nim) => nim !== saran)] : seelabs.pemberi;

    async function pilih(v: string) {
        const akun = v === "none" ? null : v;
        if (akun === (sg!.pinjam ? sg!.akun : null)) return;
        setBusy(true);
        try {
            const r = await kirimSeelabs({
                aksi: "akun",
                sesiId: seelabs!.sesi.id,
                kelompok: nomor,
                akun,
            });
            if (!r.ok) {
                window.Toast?.show(pesanSl(t, r.kode), "danger");
                return;
            }
            window.Toast?.show(
                akun ? t.lenderLogged(dir.nama(meNim), dir.nama(akun), label) : t.lenderCleared(label),
                "ok",
            );
            onChanged();
        } catch {
            window.Toast?.show(t.codeFallback, "danger");
        } finally {
            setBusy(false);
        }
    }

    const options = [
        { value: "none", label: t.pickLender },
        ...(sg.pinjam && sg.akun && !seelabs.pemberi.includes(sg.akun)
            ? [{ value: sg.akun, label: dir.nama(sg.akun) }]
            : []),
        ...pemberi.map((nim) => ({
            value: nim,
            label: dir.nama(nim),
            ...(nim === saran ? { note: t.lenderSuggested } : {}),
        })),
        ...seelabs.pemberiTolak
            .filter((x) => !(x.alasan === "dipinjam" && x.kelompok === nomor))
            .map((x) => ({
                value: x.nim,
                label: dir.nama(x.nim),
                disabled: true,
                note:
                    x.alasan === "pegang"
                        ? t.lenderWhyHold
                        : x.alasan === "dua_sesi"
                          ? t.lenderWhyCap
                          : t.lenderWhyLent(kelompokLabel(x.kelompok ?? 0, lang)),
            })),
    ];
    return { label, busy, value: sg.pinjam && sg.akun ? sg.akun : "none", pilih, options };
}

/** The groups `meNim` holds that SeeLabs has not been seen holding, for the
 *  "Sudah Kuinput Sendiri" mark (a group a robot save or read-back saved is
 *  left alone; one already marked stays listed so the mark can be taken back). */
export function kelompokBisaDitandai(seelabs: SeelabsData | null, meNim: string): number[] {
    return (seelabs?.kelompok ?? [])
        .filter((g) => g.penilai === meNim && (g.status !== "terkirim" || !!g.manual))
        .map((g) => g.nomor);
}

const jamWib = (iso: string | null) =>
    iso
        ? new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
          }).format(new Date(iso))
        : "";

/** One group's "Sudah Kuinput Sendiri" mark: what the row says, and the write that sets it or takes it back. */
export function useTandaManual({
    lang,
    seelabs,
    nomor,
    meNim,
    onChanged,
}: {
    lang: Lang;
    seelabs: SeelabsData;
    nomor: number;
    meNim: string;
    onChanged: () => void;
}) {
    const t = SL[lang];
    const dir = useDirektori();
    const { sg, perlu } = keperluanAkun(seelabs, meNim, nomor);
    if (!sg) return null;
    const label = kelompokLabel(nomor, lang);
    // The account it went through: the lender picked, else the scorer's own.
    const akun = perlu && sg.pinjam ? sg.akun : null;
    const tanpaPemberi = perlu && !akun;

    async function kirim(manual: boolean): Promise<boolean> {
        try {
            const r = await kirimSeelabs({
                aksi: "manual",
                sesiId: seelabs.sesi.id,
                kelompok: nomor,
                manual,
                akun,
            });
            if (!r.ok) {
                window.Toast?.show(pesanSl(t, r.kode), "danger");
                return false;
            }
            window.Toast?.show(manual ? t.manualMarked(label) : t.manualUnmarked(label), "ok");
            onChanged();
            return true;
        } catch {
            window.Toast?.show(t.codeFallback, "danger");
            return false;
        }
    }

    return {
        label,
        ada: !!sg.manual,
        tanpaPemberi,
        ket: sg.manual ? t.manualOn(jamWib(sg.manual.pada)) : tanpaPemberi ? t.manualNeedsLender : "",
        tanya: t.manualConfirmBody(akun ? dir.nama(akun) : ""),
        kirim,
    };
}
