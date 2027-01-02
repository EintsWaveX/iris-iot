/** A CaAs called for an Asisten: a banner on every console until somebody says they are going. */
import { HandWavingIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { panggilanTerbuka } from "../../../../../lib/recruitment/exam/console";
import type { ConsoleView, RoomLogLine } from "../../../../../lib/recruitment/exam/room-api";
import { kirim, lama } from "./bantu";
import { KO } from "./konsolStrings";

export default function Panggilan({
    lang,
    v,
    log,
    now,
    refresh,
    onPilih,
}: {
    lang: Lang;
    v: ConsoleView;
    log: RoomLogLine[];
    now: number;
    refresh(): void;
    onPilih(candidateId: number): void;
}) {
    const t = KO[lang].panggil;
    return panggilanTerbuka(log).map((p) => {
        const s = v.seats.find((x) => x.candidateId === p.candidateId);
        if (!s) return null;
        return (
            <div key={p.candidateId} className="gbanner gbanner--warn" role="status">
                <HandWavingIcon aria-hidden="true" />
                <p>
                    <b>{t.judul(s.nama)}</b> <span aria-live="off">{t.isi(s.no, lama(now - p.at))}</span>
                </p>
                <button type="button" className="btn btn--small" onClick={() => onPilih(s.candidateId)}>
                    {t.lihat}
                </button>
                <button
                    type="button"
                    className="btn btn--small btn--primary"
                    onClick={async () => {
                        await kirim(lang, "room-help", { id: v.room.id, candidateId: s.candidateId });
                        refresh();
                    }}
                >
                    {t.datang}
                </button>
            </div>
        );
    });
}
