/** The code variant a CaAs teaches with: a letter that opens the list of letters, each with who has it in this session. */
import type { Lang } from "../../../../../lib/language";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import type { JadwalSlot } from "../../../../../lib/recruitment/interview/shifts";
import Menu, { Baris } from "../../../../reports/home/Menu";
import { bilang } from "../../jadwal/bantu";
import { WV } from "../wawancara/wawancaraStrings";
import { MG } from "./mengajarStrings";

export default function Varian({
    lang,
    slot,
    c,
    huruf,
    ganda,
    can,
    refresh,
}: {
    lang: Lang;
    slot: JadwalSlot;
    c: JadwalSlot["booths"][number];
    huruf: string;
    ganda: boolean;
    can: boolean;
    refresh(): void;
}) {
    const t = MG[lang].varian,
        kini = c.varian ?? null;
    async function ganti(ke: string | null, dari: string | null, balik = false) {
        const r = await recPost<{ ok: true }>("mg-varian", {
            id: c.id,
            slotId: slot.id,
            huruf: ke,
            dari,
        });
        refresh();
        if (isFail(r)) return bilang(r.kode === "berubah" ? t.berubah : WV[lang].gagal, "danger");
        if (!balik) bilang(t.diganti(c.nama, ke), "ok", () => void ganti(dari, ke, true));
    }
    if (!can)
        return (
            <b className="pan-mghuruf" data-merah={ganda || undefined}>
                {kini ?? "–"}
            </b>
        );
    return (
        <Menu
            label={t.nama}
            align="end"
            pemicu={
                <button
                    type="button"
                    className="pan-mghuruf"
                    data-merah={ganda || undefined}
                    aria-label={t.dari(c.nama, kini)}
                >
                    {kini ?? "–"}
                </button>
            }
        >
            {(tutup) => (
                <>
                    {[...huruf].map((h) => (
                        <Baris
                            key={h}
                            on={h === kini}
                            sub={
                                slot.booths
                                    .filter((b) => b.varian === h && b.id !== c.id)
                                    .map((b) => b.nama)
                                    .join(", ") || undefined
                            }
                            onClick={() => {
                                tutup();
                                if (h !== kini) void ganti(h, kini);
                            }}
                        >
                            {h}
                        </Baris>
                    ))}
                    {kini && (
                        <Baris
                            onClick={() => {
                                tutup();
                                void ganti(null, kini);
                            }}
                        >
                            {t.kosongkan}
                        </Baris>
                    )}
                </>
            )}
        </Menu>
    );
}
