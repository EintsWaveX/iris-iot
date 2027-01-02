/**
 * GET/POST /api/session/gerbang: IRIS's side of the SeeLabs gate. Every active Asisten sees who is
 * using it and may enter when it is free; the full right also releases a turn, switches the gate and reads who used
 * it. The gate itself is server/gerbang, on its own address.
 */
import { eq } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody } from "../shared/http.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { HOST_GERBANG, HOST_SEELABS } from "../../../src/lib/hosts.js";
import { bolehPenuh } from "../../../src/lib/rights.js";
import { asisten } from "../../../src/lib/schema.js";
import { setGerbangSah } from "../../../src/lib/seelabs/gate.js";
import { buatTiket } from "./gate-crypto.js";
import { muatOrang } from "../shared/rights.js";
import {
    akhiri,
    ambilGiliran,
    keadaanGerbang,
    KUNCI_SET_GERBANG,
    riwayatGiliran,
    type KeadaanGerbang,
} from "./gate-turns.js";
import { tulisSet } from "../tp/stored-settings.js";

const ALAMAT = `https://${HOST_GERBANG}/_iris/`;

/** What a page may know about the turn: never its key. */
const ringkas = (k: KeadaanGerbang, nim: string) =>
    k.giliran && {
        id: k.giliran.id,
        kode: k.giliran.kode,
        nama: k.giliran.nama,
        mulai: k.giliran.mulai.toISOString(),
        milikku: k.giliran.nim === nim,
    };

/** The starting password follows a pattern many people know, so it opens no door to the campus network. */
async function sandiAwal(nim: string): Promise<boolean> {
    const [r] = await getDb().select({ hash: asisten.passwordHash }).from(asisten).where(eq(asisten.nim, nim)).limit(1);
    return !r?.hash;
}

export async function handleGerbang(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const saya = await muatOrang(session.nim);
    if (saya?.status !== "aktif") return res.status(403).json({ ok: false, kode: "tanpa_hak" });
    const kelola = bolehPenuh(saya, "full");
    const jawab = (isi: Record<string, unknown>) => res.status(200).json(isi);

    if (req.method !== "POST") {
        const [k, awal, riwayat] = await Promise.all([
            keadaanGerbang(),
            sandiAwal(session.nim),
            kelola ? riwayatGiliran() : null,
        ]);
        return jawab({
            ok: true,
            nyala: k.set.nyala,
            giliran: ringkas(k, session.nim),
            sandiAwal: awal,
            alamat: ALAMAT,
            kampus: `https://${HOST_SEELABS}/`,
            kelola: riwayat && { set: k.set, riwayat },
        });
    }

    const body = jsonBody(req);
    if (body.aksi === "masuk") {
        if (await sandiAwal(session.nim)) return jawab({ ok: false, kode: "sandi_awal" });
        const k = await ambilGiliran(session.nim);
        if (!k.set.nyala) return jawab({ ok: false, kode: "mati" });
        if (k.giliran?.nim !== session.nim)
            return jawab({ ok: false, kode: "dipakai", giliran: ringkas(k, session.nim) });
        return jawab({ ok: true, tiket: buatTiket(k.giliran, Date.now()), alamat: ALAMAT });
    }
    if (body.aksi === "selesai") {
        const { giliran } = await keadaanGerbang();
        const ya = giliran?.nim === session.nim && (await akhiri(giliran.id, "selesai", new Date()));
        return jawab(ya ? { ok: true } : { ok: false, kode: "sudah_berakhir" });
    }

    if (!kelola) return res.status(403).json({ ok: false, kode: "tanpa_hak" });
    if (body.aksi === "lepas") {
        // By id: a click that comes late must not end the next person's turn.
        const { giliran } = await keadaanGerbang();
        if (giliran?.id !== body.id || !(await akhiri(giliran!.id, "dilepas", new Date(), session.nim)))
            return jawab({ ok: false, kode: "sudah_berakhir" });
        await writeAudit(session.nim, "seelabs_gerbang", { lepas: giliran!.nim });
        return jawab({ ok: true });
    }
    if (body.aksi === "atur") {
        const set = setGerbangSah(body);
        if (!set) return jawab({ ok: false, kode: "format_salah" });
        await tulisSet(getDb(), KUNCI_SET_GERBANG, set, session.nim);
        await keadaanGerbang(); // switched off: whoever is in is out
        await writeAudit(session.nim, "seelabs_gerbang", { ...set });
        return jawab({ ok: true });
    }
    return res.status(400).json({ ok: false, kode: "aksi_tidak_dikenal" });
}
