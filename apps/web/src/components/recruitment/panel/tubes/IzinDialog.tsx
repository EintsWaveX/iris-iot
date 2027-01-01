/** Letting one group send after the closing time: why, and until when. */
import { useState } from "react";
import { jamServer } from "../../../../lib/jam";
import type { Lang } from "../../../../lib/kelas";
import type { TubesBoardTeam } from "../../../../lib/recruitment/tubes-api";
import Field from "../../../v2/Field";
import SetelanDialog from "../SetelanDialog";
import { dariIsian, keIsian, useKirim } from "./bantu";
import { TB } from "./tubesKata";

export default function IzinDialog({
    lang,
    t,
    refresh,
    tutup,
}: {
    lang: Lang;
    t: TubesBoardTeam;
    refresh(): void;
    tutup(): void;
}) {
    const w = TB[lang],
        k = w.kumpul,
        o = t.override,
        { kirim } = useKirim(lang, refresh);
    const [awal] = useState({
        note: o?.note ?? "",
        batas: !!o?.until,
        until: keIsian(o?.until ?? new Date(jamServer() + 3 * 3_600_000).toISOString()),
    });
    const [v, setV] = useState(awal),
        [periksa, setPeriksa] = useState(false);
    const until = dariIsian(v.until),
        lewat = v.batas && (!until || Date.parse(until) <= jamServer()),
        pendek = v.note.trim().length < 5;
    async function simpan() {
        setPeriksa(true);
        if (pendek || lewat) return w.isi.periksa;
        return (
            (await kirim("tubes-override", {
                teamId: t.id,
                note: v.note,
                until: v.batas ? until : null,
            })) ?? true
        );
    }
    return (
        <SetelanDialog
            lang={lang}
            title={k.izinJudul}
            sub={k.izinSub}
            simpan={k.izinkan}
            kotor={v.note !== awal.note || v.batas !== awal.batas || (v.batas && v.until !== awal.until)}
            selalu={!o}
            kirim={simpan}
            onClose={tutup}
        >
            <Field label={k.alasan} error={periksa && pendek ? k.alasanKurang : undefined}>
                <textarea
                    rows={3}
                    maxLength={300}
                    placeholder={k.alasanIsi}
                    value={v.note}
                    onChange={(e) => setV({ ...v, note: e.target.value })}
                />
            </Field>
            <div className="seg seg--wrap" role="group" aria-label={k.lamanya}>
                <button type="button" aria-pressed={!v.batas} onClick={() => setV({ ...v, batas: false })}>
                    {k.tanpaBatasWaktu}
                </button>
                <button type="button" aria-pressed={v.batas} onClick={() => setV({ ...v, batas: true })}>
                    {k.sampai}
                </button>
            </div>
            {v.batas && (
                <Field label={k.batas} error={periksa && lewat ? k.batasSalah : undefined}>
                    <input
                        type="datetime-local"
                        value={v.until}
                        onChange={(e) => setV({ ...v, until: e.target.value })}
                    />
                </Field>
            )}
        </SetelanDialog>
    );
}
