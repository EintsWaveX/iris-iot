/**
 * One examiner's Tubes sheet, open on this screen. What is chosen here waits in `tunda` and goes out by itself; every answer
 * of the server lies under it, so nothing chosen is dropped. A lost connection is tried again; a refusal stops and says why.
 */
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTahanPergi } from "../../../../../lib/belum-simpan";
import { usePoll } from "../../../../../lib/hooks";
import { jamServer } from "../../../../../lib/jam";
import { isFail, recPost, type RecFail } from "../../../../../lib/recruitment/client";
import { endsWord, saveDelay, SYNC_EVERY_MS } from "../../../../../lib/recruitment/iv-sync";
import type { TubesLembarJawab } from "../../../../../lib/recruitment/tubes-api";
import { bacaLembarTubes } from "../../../../../lib/recruitment/tubes-client";
import {
  ISI_KOSONG,
  satukan,
  terap,
  type TambalTb,
} from "../../../../../lib/recruitment/tubes-nilai";

/** A refusal that trying again does not change. Signed out (401) is not one: the page asks to sign in, then it goes on. */
const pasti = (status: number) =>
  status >= 400 && status < 500 && ![401, 408, 429].includes(status);

export function useLembarTb(team: number, oleh: string | null) {
  const [d, setD] = useState<TubesLembarJawab | null>(null),
    [tunda, setTunda] = useState<TambalTb | null>(null),
    [jalan, setJalan] = useState<TambalTb | null>(null);
  const [keadaan, setKeadaan] = useState<"diam" | "menyimpan" | "gagal" | "ditolak">("diam"),
    [alasan, setAlasan] = useState<string | null>(null),
    [saat, setSaat] = useState<number | null>(null);
  /** The same as the state, for what runs between two renders */
  const kini = useRef<{
    tunda: TambalTb | null;
    kirim: Promise<boolean> | null;
    versi: number;
    ditolak: boolean;
  }>({ tunda: null, kirim: null, versi: 0, ditolak: false });
  const sejak = useRef(0),
    kata = useRef(false);
  const pasang = (x: TambalTb | null) => {
    kini.current.tunda = x;
    setTunda(x);
  };
  const tolak = (kode: string) => {
    kini.current.ditolak = true;
    setAlasan(kode);
    setKeadaan("ditolak");
  };

  const poll = usePoll(
    async () => {
      const { versi } = kini.current,
        r = await bacaLembarTubes(team, oleh);
      if (isFail(r)) {
        if (!pasti(r.status)) throw new Error(String(r.status || 408));
        tolak(r.kode);
        return 0;
      }
      // An answer that left before a save came in is older than what is stored: the levels shown stay.
      setD((x) => (x && versi !== kini.current.versi ? { ...r, isi: x.isi } : r));
      return 1;
    },
    300_000,
    true,
    ["rectubes"],
    SYNC_EVERY_MS,
  );

  /** Sends what is not stored yet; false when some of it could not be. */
  const simpan = async (): Promise<boolean> => {
    const k = kini.current;
    while (k.kirim) if (!(await k.kirim)) return false;
    const isi = k.tunda;
    if (!isi) return true;
    if (k.ditolak) return false;
    sejak.current = 0;
    pasang(null);
    setJalan(isi);
    setKeadaan("menyimpan");
    k.kirim = recPost<{ ok: true }>("tubes-lembar-simpan", { team, isi }).then((r) => {
      k.kirim = null;
      // At once, so whoever waited for this save finds nothing held any more.
      flushSync(() => {
        setJalan(null);
        if (isFail(r)) {
          pasang(k.tunda ? satukan(isi, k.tunda) : isi);
          if (pasti(r.status)) tolak(r.kode);
          else setKeadaan("gagal");
          return;
        }
        k.versi++;
        setD((x) => x && { ...x, isi: terap(x.isi, isi) });
        setSaat(jamServer());
        setKeadaan("diam");
      });
      return !isFail(r);
    });
    return k.kirim;
  };
  const simpanRef = useRef(simpan);
  simpanRef.current = simpan;

  // Soon after a word, after a short pause otherwise, once a second at least while the typing goes on.
  useEffect(() => {
    if (!tunda || keadaan === "menyimpan" || keadaan === "ditolak") return;
    sejak.current ||= Date.now();
    const jeda = setTimeout(
      () => void simpanRef.current(),
      saveDelay(kata.current, Date.now() - sejak.current, keadaan === "gagal"),
    );
    return () => clearTimeout(jeda);
  }, [tunda, keadaan]);
  // Leaving this part of the panel, or putting the tab away, sends the last change at once.
  useEffect(() => {
    const pergi = () => document.visibilityState === "hidden" && void simpanRef.current();
    document.addEventListener("visibilitychange", pergi);
    return () => {
      document.removeEventListener("visibilitychange", pergi);
      void simpanRef.current();
    };
  }, []);
  useTahanPergi(!!(tunda ?? jalan));

  const dasar = d?.isi ?? ISI_KOSONG,
    tengah = jalan ? terap(dasar, jalan) : dasar;
  return {
    d,
    isi: tunda ? terap(tengah, tunda) : tengah,
    keadaan,
    alasan,
    saat,
    galat: poll.errors > 1,
    muat: poll.refresh,
    simpan,
    /** `teks`: what was typed, so that the save goes out as soon as a word ends. */
    ubah(t: TambalTb, teks?: string) {
      kata.current = teks !== undefined && endsWord(teks);
      pasang(kini.current.tunda ? satukan(kini.current.tunda, t) : t);
    },
    /** Lets go of what was refused and shows what is stored. */
    buang() {
      kini.current.ditolak = false;
      pasang(null);
      setAlasan(null);
      setKeadaan("diam");
      poll.refresh();
    },
    async kirim(): Promise<RecFail | null> {
      const r = await recPost<{ ok: true }>("tubes-lembar-kirim", { team });
      poll.refresh();
      return isFail(r) ? r : null;
    },
  };
}
export type LembarTb = ReturnType<typeof useLembarTb>;
