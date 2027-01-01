/**
 * Riwayat Pengumpulan (mockup 02): the module's newest changes to TP files, newest first; a late file in red with its
 * delay (read from the members: the row is that Praktikan's current file). GET /api/tp/jejak?n=40; with `who`, one
 * Praktikan's whole history (v1's per-row Riwayat: the evidence when someone says "I sent it on time").
 */
import { getJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { tanggalJamPendek } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import Dialog from "../ui/Dialog";
import StateView from "../ui/StateView";
import { historyLate } from "./derive";
import { PEN } from "./penilaianStrings";
import type { AnggotaTp, DataJejak } from "./types";
import { Paged } from "../ui/Pager";

const N = 40;

export default function HistoryDialog({
    lang,
    modul,
    members,
    who,
    onClose,
}: {
    lang: Lang;
    modul: number;
    members: AnggotaTp[];
    who?: { nim: string; nama: string };
    onClose: () => void;
}) {
    const p = PEN[lang];
    const t = TPS[lang];
    const poll = usePoll(
        () =>
            getJson<DataJejak>(
                `/api/tp/jejak?modul=${modul}` + (who ? `&nim=${encodeURIComponent(who.nim)}` : `&n=${N}`),
            ),
        60_000,
        true,
        ["tp"],
        0,
        `${modul}:${who?.nim ?? ""}`,
    );
    const byNim = new Map(members.map((a) => [a.nim, a]));
    const d = poll.data;
    return (
        <Dialog
            open
            onClose={onClose}
            title={TPS[lang].riwayatKumpul}
            lang={lang}
            actions={
                <button type="button" className="btn btn--primary" onClick={onClose}>
                    {t.tutup}
                </button>
            }
        >
            <p className="small">{who ? p.personHistoryDesc(who.nama) : p.historyDesc(modul)}</p>
            {!d ? (
                <StateView kind="loading" title={p.loadingTp} />
            ) : !d.ok ? (
                <StateView kind="error" title={p.listFail} />
            ) : !d.jejak.length ? (
                <p className="small">{p.historyEmpty}</p>
            ) : (
                <Paged items={d.jejak} id="tp-jejak" size={10} lang={lang}>
                    {(hal) => (
                        <ol className="tlog">
                            {hal.map((j) => {
                                const late = historyLate(j, byNim);
                                return (
                                    <li key={j.id} data-tone={late != null ? "danger" : undefined}>
                                        <span className="dot" />
                                        <span className="mono small">{tanggalJamPendek(j.dicatatPada, lang)}</span>
                                        <span>
                                            <b>{j.nama}</b>{" "}
                                            <span className="small">
                                                {late != null ? p.didLate(t.telatMenit(late)) : p.did[j.jenis]}
                                            </span>
                                        </span>
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </Paged>
            )}
            {!who && d?.ok && d.batas && <p className="small">{p.historyCap(N)}</p>}
        </Dialog>
    );
}
