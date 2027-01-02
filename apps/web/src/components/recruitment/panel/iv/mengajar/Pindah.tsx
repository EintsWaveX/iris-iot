/** Moves a CaAs to another session that is not over; a full one says so before it takes one more. */
import { useState } from "react";
import { ArrowsLeftRightIcon } from "@phosphor-icons/react";
import { jamServer } from "../../../../../lib/clock";
import type { Lang } from "../../../../../lib/language";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import type { JadwalSlot } from "../../../../../lib/recruitment/interview/shifts";
import { bilang, hariSingkat, wib } from "../../jadwal/bantu";
import SetelanDialog from "../../SetelanDialog";
import { MG } from "./mengajarStrings";

export default function Pindah(p: {
    lang: Lang;
    slots: JadwalSlot[];
    slot: JadwalSlot;
    c: JadwalSlot["booths"][number];
    refresh(): void;
}) {
    const [buka, setBuka] = useState(false);
    return (
        <>
            <button
                type="button"
                className="icon-btn icon-btn--sm pan-mgpindah"
                aria-label={MG[p.lang].pindah.tombol(p.c.nama)}
                onClick={() => setBuka(true)}
            >
                <ArrowsLeftRightIcon aria-hidden="true" />
            </button>
            {buka && <Pilih {...p} onClose={() => setBuka(false)} />}
        </>
    );
}

function Pilih({
    lang,
    slots,
    slot,
    c,
    refresh,
    onClose,
}: {
    lang: Lang;
    slots: JadwalSlot[];
    slot: JadwalSlot;
    c: JadwalSlot["booths"][number];
    refresh(): void;
    onClose(): void;
}) {
    const t = MG[lang].pindah,
        kapan = (s: JadwalSlot) => `${hariSingkat(s.startsAt, lang)}, ${wib(s.startsAt).jam}`;
    // Where they were when this opened: elsewhere by the time of the press means a colleague was first.
    const [dari] = useState(slot.id),
        [ke, setKe] = useState(0);
    const bisa = slots.filter((s) => s.id !== dari && Date.parse(s.endsAt) > jamServer()),
        tuju = bisa.find((s) => s.id === ke),
        penuh = !!tuju && tuju.booths.length >= tuju.capacity;
    async function kirim() {
        if (!tuju) return t.pilihDulu;
        const r = await recPost<{ ok: true }>("slot-set", {
            op: "move",
            stage: "mengajar",
            candidateId: c.id,
            toSlot: tuju.id,
            from: dari,
            over: penuh,
        });
        refresh();
        // Their row is somewhere else already, and this dialog goes with it.
        if (isFail(r) && r.kode === "berubah") return (bilang(t.galat.berubah, "danger"), true);
        if (isFail(r)) return t.galat[r.kode] ?? false;
        bilang(t.selesai(c.nama, kapan(tuju)));
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.tombol(c.nama)}
            sub={t.sub(kapan(slot))}
            kotor={!!tuju}
            selalu
            simpan={penuh ? t.lebih : t.ya}
            kirim={kirim}
            onClose={onClose}
        >
            {bisa.length ? (
                <div className="pan-pilih pan-pilih--sesi" role="group" aria-label={t.ke}>
                    {bisa.map((s) => (
                        <button key={s.id} type="button" aria-pressed={ke === s.id} onClick={() => setKe(s.id)}>
                            <span>
                                {kapan(s)}
                                <small>
                                    {s.room} · {MG[lang].isi(s.booths.length, s.capacity)}
                                </small>
                            </span>
                        </button>
                    ))}
                </div>
            ) : (
                <p>{t.kosong}</p>
            )}
            {penuh && <p className="pan-catat">{t.penuh(tuju.booths.length, tuju.capacity)}</p>}
        </SetelanDialog>
    );
}
