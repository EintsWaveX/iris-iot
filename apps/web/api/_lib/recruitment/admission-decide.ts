/** Penerimaan, one CaAs at a time: accepted or not, and their assistant code. */
import { type SessionPayload } from "../../../src/lib/auth.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { ACCEPT_REASON } from "../../../src/lib/schema.js";
import {
    cekKode,
    normKode,
    readWanted,
    REASON_MAX,
    usulKode,
} from "../../../src/lib/recruitment/admission/admission.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody, tolak } from "../shared/http.js";
import { Tolak } from "./tubes-common.js";
import { type Acc, kodeSendiri, susun, muatKunciAkhir, tulis, simpan, lepasKode, kodeOrang } from "./admission-data.js";

/** Which of these codes cannot be used, as a refusal; null when all can. */
export function kodeSalah(items: { id: number; code: string | null }[], dipakai: ReadonlySet<string>) {
    const masalah = cekKode(items, dipakai).filter((c) => c.problem);
    return masalah.length ? new Tolak("kode_bermasalah", 409, { masalah }) : null;
}

const alasanDari = (v: unknown) => ACCEPT_REASON.find((r) => r === v) ?? null;

export async function handleDecide(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const reason = alasanDari(b.reason);
    const vonis = (v: unknown): Acc["decision"] | null => (v === "terima" || v === "tolak" ? v : null);
    const [decision, dari] = [vonis(b.decision), vonis(b.dari)];
    if (!Number.isInteger(id) || !decision || !dari || (decision === "tolak" && !reason))
        return void tolak(res, "data_salah", 400);
    const r = await tulis(res, s, async ({ tx, edisiId, now }) => {
        const daftar = await susun(tx, edisiId);
        const x = daftar.rows.find((y) => y.id === id);
        if (!x) return new Tolak("tidak_ditemukan", 404);
        if (x.a?.promotedNim) return new Tolak("sudah_dijadikan");
        if (x.terima !== (dari === "terima")) return new Tolak("berubah");
        const { terkunci, diumumkan } = await muatKunciAkhir(tx, edisiId, now);
        // Their envelope says Lolos: after that only they can say no, and they may change their mind.
        // Who joined after the confirm has no envelope yet, so they still can be decided.
        if (terkunci && x.hasil && (!diumumkan || x.hasil !== "lolos" || (decision === "tolak" && reason !== "Mundur")))
            return new Tolak("terkunci");
        // Their code stays theirs while they are out, unless somebody else got it (lepasKode).
        let code = x.a?.code ?? null;
        if (decision === "terima" && !x.terima) {
            if (code && kodeOrang(daftar, [id]).has(code)) code = null;
            // After the announcement they read their code on their page, so they get one at once.
            if (!code && x.hasil) code = kodeSendiri(x.punya) ?? usulKode(x.nama, daftar.ambil);
        }
        await simpan(tx, edisiId, id, s.nim, {
            ...{ decision, code, reason: decision === "tolak" ? reason : null },
        });
        return true;
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_putusan", { edisi: r.edisiId, id, decision, reason });
    res.status(200).json({ ok: true });
}

export async function handleCodes(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const mentah = jsonBody(req).items;
    const items = (Array.isArray(mentah) ? mentah : []).map((v) => {
        const x = (v ?? {}) as Record<string, unknown>;
        return {
            id: Number(x.id),
            code: normKode(x.code),
            dari: typeof x.dari === "string" ? x.dari : null,
        };
    });
    const ids = items.map((i) => i.id);
    if (!items.length || items.length > 300 || new Set(ids).size < ids.length)
        return void tolak(res, "data_salah", 400, { field: "items" });
    const r = await tulis(res, s, async ({ tx, edisiId }) => {
        const daftar = await susun(tx, edisiId);
        for (const i of items) {
            const x = daftar.rows.find((y) => y.id === i.id);
            if (!x) return new Tolak("tidak_ditemukan", 404);
            if (x.a?.promotedNim) return new Tolak("sudah_dijadikan");
            if (!x.terima || x.punya?.status === "aktif" || (x.a?.code ?? null) !== i.dari) return new Tolak("berubah");
        }
        const salah = kodeSalah(items, kodeOrang(daftar, ids));
        if (salah) return salah;
        await lepasKode(tx, edisiId, daftar.rows, ids);
        for (const i of items) {
            await simpan(tx, edisiId, i.id, s.nim, { code: i.code, chosenAt: null });
        }
        return true;
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_kode", { edisi: r.edisiId, n: items.length });
    res.status(200).json({ ok: true });
}

/** The codes a CaAs asked the committee for: they see them on their own page after the announcement, and take one. */
export async function handleWanted(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const wanted = readWanted(b.wanted);
    if (!Number.isInteger(id) || !wanted) return void tolak(res, "data_salah", 400, { field: "wanted" });
    const r = await tulis(res, s, async ({ tx, edisiId }) => {
        const x = (await susun(tx, edisiId)).rows.find((y) => y.id === id);
        if (!x) return new Tolak("tidak_ditemukan", 404);
        if (x.a?.promotedNim) return new Tolak("sudah_dijadikan");
        await simpan(tx, edisiId, id, s.nim, { wanted: wanted.join(",") || null, refused: null });
        return true;
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_minta", { edisi: r.edisiId, id, wanted });
    res.status(200).json({ ok: true });
}

export async function handleRefuse(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const reason = typeof b.reason === "string" ? b.reason.trim() : "";
    if (!Number.isInteger(id) || !reason || reason.length > REASON_MAX)
        return void tolak(res, "data_salah", 400, { field: "reason" });
    const r = await tulis(res, s, async ({ tx, edisiId }) => {
        const x = (await susun(tx, edisiId)).rows.find((y) => y.id === id);
        if (x?.a?.promotedNim) return new Tolak("sudah_dijadikan");
        // They took one themselves, or the wishes were taken back.
        if (!x?.a?.wanted || x.a.chosenAt) return new Tolak("berubah");
        await simpan(tx, edisiId, id, s.nim, { refused: reason });
        return true;
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_kode_tolak", { edisi: r.edisiId, id, reason });
    res.status(200).json({ ok: true });
}
