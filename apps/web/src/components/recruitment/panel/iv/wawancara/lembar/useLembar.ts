/**
 * One interview sheet, open on this screen. Several people write it at once, so every answer of the server is mixed in
 * (lib/recruitment/interview/sheet-sync.ts) and only what was changed here goes out. Nothing typed is dropped: a lost connection is
 * tried again, and what the server refuses stays on the screen to copy.
 */
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAutoSave } from "../../../../../../lib/unsaved";
import { usePoll } from "../../../../../../lib/hooks";
import { jamServer } from "../../../../../../lib/clock";
import { isFail, isFinal, recPost } from "../../../../../../lib/recruitment/client";
import type { IvStage } from "../../../../../../lib/recruitment/interview/interview";
import { fetchIvSheet, type IvSheetResponse } from "../../../../../../lib/recruitment/interview/client";
import {
    baseOf,
    mixAll,
    sheetDelta,
    SYNC_EVERY_MS,
    type SheetBase,
} from "../../../../../../lib/recruitment/interview/sheet-sync";

type Keadaan = "diam" | "menyimpan" | "tersimpan" | "gagal" | "ditolak";
export function useLembar(stage: IvStage, id: number, baca: boolean) {
    const [d, setD] = useState<IvSheetResponse | null>(null);
    const [isi, setIsi] = useState(() => baseOf(null));
    const [keadaan, setKeadaan] = useState<Keadaan>("diam");
    /** Why the server says no: to a save (the text stays), or to the sheet itself (nothing to show) */
    const [alasan, setAlasan] = useState<string | null>(null);
    /** When a colleague's change last came in */
    const [teman, setTeman] = useState(0);
    /** When the last save from here went through */
    const [saat, setSaat] = useState<number | null>(null);
    const layar = useRef(isi),
        dasar = useRef(isi),
        jalan = useRef<Promise<boolean> | null>(null),
        tolak = useRef(false);

    const pasang = (x: SheetBase) => {
        layar.current = x;
        setIsi(x);
    };
    const ditolak = (kode: string) => {
        tolak.current = true;
        setAlasan(kode);
        setKeadaan("ditolak");
    };

    const poll = usePoll(
        async () => {
            const lalu = dasar.current,
                r = await fetchIvSheet(stage, id);
            if (isFail(r)) {
                if (!isFinal(r)) throw new Error(String(r.status || 408));
                ditolak(r.kode);
                return 0;
            }
            // Compared with what was stored when the question left: a save since then is newer than this answer.
            const nu = baseOf(r),
                m = mixAll(layar.current, lalu, nu);
            dasar.current = mixAll(dasar.current, lalu, nu).next;
            pasang(m.next);
            if (m.changed && d) setTeman(Date.now());
            if (tolak.current && !r.locked && !r.sent) {
                tolak.current = false;
                setAlasan(null);
                setKeadaan("diam");
            }
            setD(r);
            return 1;
        },
        300_000,
        true,
        ["recsheet", "reciv"],
        SYNC_EVERY_MS,
    );

    const beda = () => (baca ? null : sheetDelta(dasar.current, layar.current));
    /** Sends what is not stored yet; false when some of it could not be. */
    const simpan = async (): Promise<boolean> => {
        while (jalan.current) if (!(await jalan.current)) return false;
        const kirim = beda();
        if (!kirim) return true;
        if (tolak.current) return false;
        const lalu = dasar.current;
        setKeadaan("menyimpan");
        jalan.current = recPost<{ ok: true }>("iv-sheet-save", { stage, id, ...kirim.body }).then((r) => {
            jalan.current = null;
            if (isFail(r)) {
                if (isFinal(r)) ditolak(r.kode);
                else setKeadaan("gagal");
                return false;
            }
            // Whatever a colleague's answer brought into the base meanwhile stays in it.
            dasar.current = mixAll(kirim.next, lalu, dasar.current).next;
            // At once, so whoever waited for this save finds nothing held any more.
            flushSync(() => {
                setSaat(jamServer());
                setKeadaan("tersimpan");
            });
            return true;
        });
        return jalan.current;
    };
    const diketik = useAutoSave(simpan, isi, !!beda(), keadaan);
    useEffect(() => {
        if (!teman) return;
        const habis = setTimeout(() => setTeman(0), 4000);
        return () => clearTimeout(habis);
    }, [teman]);

    return {
        d,
        isi,
        keadaan,
        alasan,
        saat,
        teman: teman > 0,
        galat: poll.errors > 1,
        muat: poll.refresh,
        simpan,
        /** `teks`: what was typed, so that the save goes out as soon as a word ends. */
        ubah(f: (x: SheetBase) => SheetBase, teks?: string) {
            diketik(teks);
            pasang(f(layar.current));
        },
    };
}
export type LembarKu = ReturnType<typeof useLembar>;
