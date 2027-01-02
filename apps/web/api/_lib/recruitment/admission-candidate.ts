/** Penerimaan as an accepted CaAs sees it: their result, and choosing the code. */
import { getDb, type Db } from "../../../src/lib/db.js";
import { type SessionPayload } from "../../../src/lib/auth.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { graduates } from "../../../src/lib/team/graduates.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import { batasUsul, cekKode, normKode } from "../../../src/lib/recruitment/admission/admission.js";
import type { PnAkhir } from "../../../src/lib/recruitment/admission/api.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody } from "../shared/http.js";
import { antreCutting } from "./cutting-decide.js";
import { muatEvents, muatKandidat, muatStanding, wajibEdisi } from "./data.js";
import { jawabTolak, Tolak } from "./tubes-common.js";
import { bacaSetting } from "./settings.js";
import { muatTutup, susun, muatKunciAkhir, simpan, lepasKode, kodeOrang, wantedOf } from "./admission-data.js";

/** Until when an accepted CaAs may choose their code; null when they may not (any more). */
export async function chooseUntil(db: Db, edisiId: number, now: Date): Promise<Date | null> {
    const [{ terkunci }, tutup, { proposeDays }] = await Promise.all([
        muatKunciAkhir(db, edisiId, now),
        muatTutup(db, edisiId, now),
        bacaSetting(db, "penerimaan"),
    ]);
    // Practice does not wait for a date, so there the days start now.
    const batas = batasUsul(bebas() ? now : (terkunci?.revealAt ?? null), proposeDays);
    const until = batas && tutup.closeAt && !bebas() ? new Date(Math.min(+batas, Date.parse(tutup.closeAt))) : batas;
    return until && until > now && !tutup.closed ? until : null;
}

/** What an accepted CaAs reads about their code; the caller made sure they opened the envelope that says so. */
export async function muatAkhir(db: Db, edisiId: number, id: number, now: Date): Promise<PnAkhir | null> {
    const daftar = await susun(db, edisiId);
    const x = daftar.rows.find((r) => r.id === id);
    // Somebody who said no afterwards is on the list as Tidak Jadi.
    if (!x?.terima || !x.code) return null;
    const until = x.a?.promotedNim || x.punya ? null : await chooseUntil(db, edisiId, now);
    const taken = kodeOrang(daftar, [id]);
    const graduates = new Set(daftar.lain.filter((a) => a.pergi).map((a) => a.kode));
    return {
        kode: x.code,
        chosen: !!x.a?.chosenAt,
        wanted: wantedOf(x.a).map((kode) => ({
            kode,
            state: x.a?.refused ? "refused" : taken.has(kode) ? "taken" : graduates.has(kode) ? "graduate" : "free",
        })),
        refused: x.a?.refused ?? null,
        sampai: until?.toISOString() ?? null,
        aktif: !!x.a?.promotedNim,
    };
}

/** POST code-choose { kode }: an accepted CaAs takes a code that is free; who is first has it. */
export async function handleChoose(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const kode = normKode(jsonBody(req).kode);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const events = await muatEvents(db, edisi.id);
    const r = await db.transaction(async (tx) => {
        await antreCutting(tx, edisi.id, "penerimaan");
        const now = new Date();
        const k = await muatKandidat(tx, edisi.id, s.nim);
        const tahu = k && (await muatStanding(tx, events, k, now, true)).status === "accepted";
        const akhir = tahu ? await muatAkhir(tx, edisi.id, k.id, now) : null;
        if (!k || !akhir?.sampai) return new Tolak("usul_ditutup");
        const daftar = await susun(tx, edisi.id);
        const salah = cekKode([{ id: k.id, code: kode }], kodeOrang(daftar, [k.id]))[0].problem;
        if (salah) return new Tolak("kode_bermasalah", 409, { masalah: salah === "kosong" ? "format" : salah });
        if (akhir.wanted.some((w) => w.kode === kode && w.state === "refused"))
            return new Tolak("kode_bermasalah", 409, { masalah: "ditolak" });
        await lepasKode(tx, edisi.id, daftar.rows, [k.id]);
        await simpan(tx, edisi.id, k.id, s.nim, { code: kode, chosenAt: now });
        return true;
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_kode_pilih", { edisi: edisi.id, kode });
    res.status(200).json({ ok: true });
}
