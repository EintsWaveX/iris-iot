/**
 * One interview sheet, open on this screen. Several people write it at once, so every answer of the server is mixed in
 * (lib/recruitment/iv-sync.ts) and only what was changed here goes out. Nothing typed is dropped: a lost connection is
 * tried again, and what the server refuses stays on the screen to copy.
 */
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTahanPergi } from "../../../../../../lib/belum-simpan";
import { usePoll } from "../../../../../../lib/hooks";
import { jamServer } from "../../../../../../lib/jam";
import { isFail, recPost } from "../../../../../../lib/recruitment/client";
import type { IvStage } from "../../../../../../lib/recruitment/interview";
import { fetchIvSheet, type IvSheetResponse } from "../../../../../../lib/recruitment/iv-client";
import {
  baseOf,
  endsWord,
  mixAll,
  saveDelay,
  sheetDelta,
  SYNC_EVERY_MS,
  type SheetBase,
} from "../../../../../../lib/recruitment/iv-sync";

export type Keadaan = "diam" | "menyimpan" | "tersimpan" | "gagal" | "ditolak";
/** A refusal that trying again does not change. Signed out (401) is not one: the page asks to sign in, then it goes on. */
const pasti = (status: number) =>
  status >= 400 && status < 500 && ![401, 408, 429].includes(status);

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
    jalan = useRef<Promise<boolean> | null>(null);
  const sejak = useRef(0),
    kata = useRef(false),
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
        if (!pasti(r.status)) throw new Error(String(r.status || 408));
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
    sejak.current = 0;
    const lalu = dasar.current;
    setKeadaan("menyimpan");
    jalan.current = recPost<{ ok: true }>("iv-sheet-save", { stage, id, ...kirim.body }).then(
      (r) => {
        jalan.current = null;
        if (isFail(r)) {
          if (pasti(r.status)) ditolak(r.kode);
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
      },
    );
    return jalan.current;
  };
  const simpanRef = useRef(simpan);
  simpanRef.current = simpan;

  // Soon after a word, after a short pause otherwise, once a second at least while the typing goes on.
  useEffect(() => {
    if (keadaan === "menyimpan" || keadaan === "ditolak" || !beda()) return;
    sejak.current ||= Date.now();
    const jeda = setTimeout(
      () => void simpanRef.current(),
      saveDelay(kata.current, Date.now() - sejak.current, keadaan === "gagal"),
    );
    return () => clearTimeout(jeda);
  }, [isi, keadaan]);
  // Leaving this part of the panel, or putting the tab away, sends the last words at once.
  useEffect(() => {
    const pergi = () => document.visibilityState === "hidden" && void simpanRef.current();
    document.addEventListener("visibilitychange", pergi);
    return () => {
      document.removeEventListener("visibilitychange", pergi);
      void simpanRef.current();
    };
  }, []);
  useEffect(() => {
    if (!teman) return;
    const habis = setTimeout(() => setTeman(0), 4000);
    return () => clearTimeout(habis);
  }, [teman]);
  useTahanPergi(!!beda());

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
      kata.current = teks !== undefined && endsWord(teks);
      pasang(f(layar.current));
    },
  };
}
export type LembarKu = ReturnType<typeof useLembar>;
