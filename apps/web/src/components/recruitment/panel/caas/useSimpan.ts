/**
 * One box that saves itself when it is left. The drawer asks every box to `simpan()` before it closes or goes to the next CaAs, and only goes
 * when each says true, so a text that did not arrive is still on the screen.
 */
import { useRef, useState } from "react";

/** false: not saved (the caller said why). "salah": it cannot be saved like this. An object: a colleague wrote something else meanwhile, and this is it. */
type HasilKirim = boolean | "salah" | { kini: string };

export interface Simpan {
    teks: string;
    kotor: boolean;
    /** What a colleague wrote meanwhile; nothing is sent until one of the two is chosen. */
    lain: string | null;
    /** What stands in the box cannot be saved. */
    salah: boolean;
    /** Trying again changes nothing: the box itself says what has to be done. Fresh, also inside a running handler. */
    macet(): boolean;
    set(teks: string): void;
    /** Sends what is not saved yet; true when nothing is left. */
    simpan(): Promise<boolean>;
    /** Chooses between the two texts: mine is sent over theirs, or theirs takes the box. */
    pilih(punyaku: boolean): Promise<boolean>;
    buang(): void;
}

/**
 * `kunci` is whose box this is (null while loading): another one starts from its own `awal`, or from `draf`, what was typed there before and
 * never arrived. `dasar` is the text this one started from.
 */
export function useSimpan({
    kunci,
    awal,
    draf,
    kirim,
}: {
    kunci: number | null;
    awal: string;
    draf?: string;
    kirim(teks: string, dasar: string): Promise<HasilKirim>;
}): Simpan {
    const [s, setS] = useState({
        kunci,
        awal,
        dasar: awal,
        teks: draf ?? awal,
        lain: null as string | null,
        salah: false,
    });
    let kini = s;
    if (s.kunci !== kunci) kini = { kunci, awal, dasar: awal, teks: draf ?? awal, lain: null, salah: false };
    // The server has something newer: it takes the box unless something is being typed there.
    else if (s.awal !== awal) kini = s.teks === s.dasar ? { ...s, awal, dasar: awal, teks: awal } : { ...s, awal };
    if (kini !== s) setS(kini);

    const isi = useRef(kini);
    isi.current = kini;
    const kirimIni = useRef(kirim);
    kirimIni.current = kirim;
    const jalan = useRef<Promise<boolean>>(Promise.resolve(true));
    const ubah = (x: Partial<typeof s>) => {
        isi.current = { ...isi.current, ...x };
        setS(isi.current);
    };
    async function satu(): Promise<boolean> {
        const { teks, dasar, lain, kunci: milik } = isi.current;
        if (teks === dasar) {
            if (isi.current.salah) ubah({ salah: false });
            return true;
        }
        if (lain !== null) return false;
        const r = await kirimIni.current(teks, dasar);
        if (isi.current.kunci !== milik) return true;
        if (r === true) {
            ubah({ dasar: teks, salah: false });
            // Typed on while it was being sent: that goes too.
            return satu();
        }
        ubah(r === "salah" || !r ? { salah: r === "salah" } : { lain: r.kini, salah: false });
        return false;
    }
    // One at a time: leaving the box and closing the drawer ask for it in the same moment.
    const simpan = () => (jalan.current = jalan.current.then(satu));
    return {
        teks: kini.teks,
        kotor: kini.teks !== kini.dasar,
        lain: kini.lain,
        salah: kini.salah,
        macet: () => isi.current.salah || isi.current.lain !== null,
        set: (teks) => ubah({ teks }),
        simpan,
        pilih: (punyaku) => {
            const lain = isi.current.lain ?? "";
            ubah(punyaku ? { dasar: lain, lain: null } : { teks: lain, dasar: lain, lain: null });
            return simpan();
        },
        buang: () => ubah({ teks: isi.current.dasar, lain: null, salah: false }),
    };
}
