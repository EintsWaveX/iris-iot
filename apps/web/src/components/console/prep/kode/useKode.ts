/** One module's journal code as it is edited: the draft (or what is published), its version, and every action on it. */
import { useEffect, useRef, useState } from "react";
import { getJson, postJson } from "../../../../lib/app";
import { personalize, personalizeJaringan } from "../../../../lib/module/group-identity";
import type { Lang } from "../../../../lib/language";
import {
    BAHASA_KODE,
    buatTemplat,
    periksaBerkas,
    type KodeBerkas,
    type Masalah,
} from "../../../../lib/module/journal-code";
import { useSiaran } from "../../../../lib/live/broadcast";
import { K } from "../kodeStrings";

export interface Ringkas {
    id: number;
    nomor: number | null;
    status: "draf" | "terbit" | "arsip";
    catatan: string | null;
    diubahOleh: string;
    diubahPada: string;
    terbitOleh: string | null;
    terbitPada: string | null;
}
type Versi = Ringkas & { berkas: KodeBerkas[] };
export interface EditData {
    ok: boolean;
    kode?: string;
    terbit: Versi | null;
    draf: Versi | null;
    riwayat: Ringkas[];
    /** A session of this module runs: no publishing now. */
    terkunci: boolean;
}
interface Jawab {
    ok: boolean;
    kode?: string;
    oleh?: string | null;
    diubahPada?: string;
    nomor?: number;
}
export type MasalahBerkas = Masalah & { berkas: string };

/** What blocks publishing, plus notes: the same checks the server runs. */
export function masalahSemua(berkas: KodeBerkas[]): MasalahBerkas[] {
    const out: MasalahBerkas[] = [];
    for (const b of berkas) {
        for (const m of periksaBerkas(b)) out.push({ ...m, berkas: b.slug });
        for (const bahasa of BAHASA_KODE) {
            try {
                for (const isi of [b.sumber[bahasa], buatTemplat(b, bahasa)])
                    personalizeJaringan(b.slug, personalize(b.slug, isi, 2), "iris_iot");
            } catch {
                out.push({ kode: "identitas", berat: true, bahasa, berkas: b.slug });
            }
        }
    }
    return out;
}

export function useKode(modul: number, lang: Lang) {
    const t = K[lang];
    const [data, setData] = useState<EditData | null>(null);
    const [kerja, setKerja] = useState<KodeBerkas[] | null>(null);
    const [asal, setAsal] = useState("");
    const [gagal, setGagal] = useState<string | null>(null);
    /** Another person changed the draft under unsaved work here. */
    const [berubah, setBerubah] = useState<{ oleh: string | null } | null>(null);
    const [sibuk, setSibuk] = useState(false);
    /** The version of the draft this work started from; the server refuses any other. */
    const dasar = useRef<string | null>(null);
    const dirty = kerja !== null && JSON.stringify(kerja) !== asal;
    const kini = useRef({ modul, dirty });
    kini.current = { modul, dirty };

    /** Reads the module again. Unsaved work stays, unless `paksa`. */
    async function muat(paksa = false) {
        const d = await getJson<EditData>(`/api/modul/kode-edit?modul=${modul}`).catch(() => null);
        if (kini.current.modul !== modul) return;
        if (!d?.ok) return setGagal(t.galat[d?.kode ?? ""] ?? t.gagal);
        setGagal(null);
        setData(d);
        const versi = d.draf?.diubahPada ?? null;
        if (kini.current.dirty && !paksa)
            return versi !== dasar.current ? setBerubah({ oleh: d.draf?.diubahOleh ?? null }) : undefined;
        const isi = d.draf?.berkas ?? d.terbit?.berkas ?? [];
        dasar.current = versi;
        setKerja(isi);
        setAsal(JSON.stringify(isi));
        setBerubah(null);
    }
    useEffect(() => {
        setData(null);
        setKerja(null);
        void muat(true);
    }, [modul]);
    useSiaran(["kode", "sesi"], () => void muat());

    async function kirim(aksi: string, isi: object): Promise<Jawab> {
        setSibuk(true);
        const r = await postJson<Jawab>(`/api/modul/kode-${aksi}`, { modul, ...isi }).catch((): Jawab => ({
            ok: false,
        }));
        setSibuk(false);
        if (r.ok) return r;
        if (r.kode === "draf_berubah") setBerubah({ oleh: r.oleh ?? null });
        window.Toast?.show(
            r.kode === "draf_berubah" ? t.berubah(r.oleh ?? null) : (t.galat[r.kode ?? ""] ?? t.gagal),
            "danger",
        );
        return r;
    }

    /** The saved draft's version, or null when it was refused. */
    async function simpan(): Promise<string | null> {
        const r = await kirim("simpan", { berkas: kerja, dasar: dasar.current });
        if (!r.ok || !r.diubahPada) return null;
        window.Toast?.show(t.tersimpan, "ok");
        if (kini.current.modul !== modul) return r.diubahPada;
        dasar.current = r.diubahPada;
        setAsal(JSON.stringify(kerja)); // what was typed meanwhile is still unsaved
        void muat();
        return r.diubahPada;
    }
    /** Publishes exactly the draft on this screen: saved first when it changed, refused when another person's is newer. */
    async function terbitkan(catatan: string): Promise<boolean> {
        const versi = dirty ? await simpan() : dasar.current;
        if (dirty && !versi) return false;
        const r = await kirim("terbit", { catatan, dasar: versi });
        if (r.ok) window.Toast?.show(t.terbitOk(r.nomor ?? 0), "ok");
        void muat();
        return r.ok;
    }
    async function buang(): Promise<boolean> {
        // Another person's draft, not seen here yet, is theirs: only what was typed here goes.
        const r = dasar.current && !berubah ? await kirim("buang", { dasar: dasar.current }) : { ok: true };
        if (r.ok) window.Toast?.show(t.dibuang, "ok");
        await muat(r.ok);
        return r.ok;
    }
    /** A version, or (null) the files bundled with the site, becomes the draft. */
    async function pulihkan(v: Ringkas | null): Promise<boolean> {
        const r = await kirim("pulihkan", {
            ...(v ? { id: v.id } : { bawaan: true }),
            dasar: dasar.current,
        });
        if (r.ok) window.Toast?.show(v ? t.dipulihkan(v.nomor) : t.bawaanDraf, "ok");
        await muat(r.ok);
        return r.ok;
    }

    return {
        data,
        kerja,
        setKerja,
        dirty,
        gagal,
        berubah,
        sibuk,
        muat,
        simpan,
        terbitkan,
        buang,
        pulihkan,
    };
}
