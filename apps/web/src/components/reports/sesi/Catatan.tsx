/**
 * The session's one shared note. It saves as you type, one save at a time, and every save names the version it was written
 * over (`dasar`): when a colleague saved in between, the server refuses and both texts stand on the screen until you choose.
 */
import { useEffect, useRef } from "react";
import type { Ctx } from "../home/umum";
import { jamWib, kirim } from "../data";
import { useSimpanan } from "../useSimpanan";
import { SS } from "./strings";

export interface CatatanSesi {
    teks: string;
    oleh: string;
    pada: string;
}

const MAKS = 20_000;

export default function Catatan({
    sesiId,
    catatan,
    terlihat,
    c,
    onBlockReport,
}: {
    sesiId: number;
    catatan: CatatanSesi | null;
    terlihat: boolean;
    c: Ctx;
    onBlockReport(teks: string): void;
}) {
    const { t, lang, dir } = c;
    const s = SS[lang];
    const oleh = useRef(catatan?.oleh);
    const n = useSimpanan<string, CatatanSesi>({
        awal: catatan?.teks ?? "",
        dasar: catatan?.pada ?? null,
        kirim: async (teks, dasar) => {
            const r = await kirim<{ pada: string; oleh: string; catatan?: CatatanSesi }>("/api/session/rekap", {
                sesiId,
                teks,
                dasar,
            });
            if (!r.ok) return { ok: false, kode: r.kode, lain: r.kode === "sudah_diubah" ? r.catatan : undefined };
            oleh.current = r.oleh;
            return { ok: true, pada: r.pada };
        },
        punyaku: (v, teks) => v.oleh === c.me && v.teks === teks,
        kunci: `catatan:${c.me}:${sesiId}`,
        tertinggal: s.tertinggal,
        terlihat,
    });
    const ambil = (v: CatatanSesi, paksa?: boolean) => {
        if (!paksa && (!n.bersih() || (n.pada && v.pada <= n.pada))) return;
        oleh.current = v.oleh;
        n.ambil(v.teks, v.pada, paksa);
    };
    // A colleague's newer text comes in by itself while nothing of mine is waiting.
    useEffect(() => {
        if (catatan) ambil(catatan);
    }, [catatan]);
    const gabung = n.lain && `${n.lain.teks}\n\n${n.isi}`;
    const label = n.lain
        ? ""
        : n.st === "menyimpan"
          ? t.saving
          : n.st === "gagal"
            ? t.saveFail
            : n.pada
              ? t.savedBy(jamWib(n.pada, true), dir.nama(oleh.current ?? c.me))
              : t.notSaved;
    return (
        <section className="card" aria-labelledby="ct11-h">
            <div className="card__head">
                <h2 id="ct11-h">{t.writtenTitle}</h2>
                <span className="small" data-st={n.st} role="status">
                    {label}
                    {n.st === "gagal" && (
                        <button type="button" className="btn btn--small" onClick={() => void n.simpan()}>
                            {s.retry}
                        </button>
                    )}
                </span>
            </div>
            {n.lain && (
                <div className="beda11">
                    <p className="gbanner gbanner--warn" role="alert">
                        <span>
                            {n.lain.oleh === c.me
                                ? s.newerMine(jamWib(n.lain.pada, true))
                                : s.newer(dir.nama(n.lain.oleh), jamWib(n.lain.pada, true))}
                        </span>
                    </p>
                    <h3 className="h3">{s.theirs}</h3>
                    <p className="kutip11">{n.lain.teks}</p>
                    <div className="acts">
                        {gabung!.length <= MAKS && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => n.timpa(gabung!, n.lain!.pada)}
                            >
                                {s.both}
                            </button>
                        )}
                        <button type="button" className="btn" onClick={() => n.timpa(n.isi, n.lain!.pada)}>
                            {s.useMine}
                        </button>
                        <button type="button" className="btn" onClick={() => ambil(n.lain!, true)}>
                            {s.useTheirs}
                        </button>
                    </div>
                    <h3 className="h3">{s.mine}</h3>
                </div>
            )}
            <textarea
                className="note11"
                aria-label={t.writtenTitle}
                placeholder={t.writtenPh}
                value={n.isi}
                maxLength={MAKS}
                onChange={(e) => n.ubah(() => e.target.value)}
                onBlur={() => void n.simpan()}
            />
            <p className="small muted note11__f">
                {t.toBlockHint}
                <button type="button" className="btn btn--small" onClick={() => onBlockReport(n.isi)}>
                    {t.toBlock}
                </button>
            </p>
        </section>
    );
}
