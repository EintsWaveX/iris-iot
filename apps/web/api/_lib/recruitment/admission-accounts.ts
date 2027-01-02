/** Penerimaan's final steps: confirming the list, and making the accounts (and alumni of who is in the last year). */
import { eq } from "drizzle-orm";
import { clearSessionCookieHeader, type SessionPayload } from "../../../src/lib/auth.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { isObj } from "../../../src/lib/guards.js";
import { sudahPergi } from "../../../src/lib/team/assistant-code.js";
import { operKode } from "../team/assistant-code.js";
import { jagaAdmin, makeAlumni } from "../team/team-roles.js";
import { konteksLatihan } from "./practice-context.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import { asisten, audit, recStageResult } from "../../../src/lib/schema.js";
import { revealAtFor } from "../../../src/lib/recruitment/admission/cutting.js";
import type { PnActivateResponse, PnAkun, PnConfirmResponse } from "../../../src/lib/recruitment/admission/api.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody, tolak } from "../shared/http.js";
import { Tolak } from "./tubes-common.js";
import { susun, muatKunciAkhir, tanpaAkun, tulis, simpan, lepasKode, kodeOrang, same } from "./admission-data.js";
import { kodeSalah } from "./admission-decide.js";

/** Locks the final envelopes for the announcement; later on, those of who joined since. Nobody becomes an Asisten here. */
export async function handleConfirm(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const { dilihat } = jsonBody(req);
    if (!isObj(dilihat)) return void tolak(res, "data_salah", 400, { field: "dilihat" });
    const r = await tulis(res, s, async ({ tx, edisiId, events, now }) => {
        const daftar = await susun(tx, edisiId);
        if (!daftar.rows.length) return new Tolak("tanpa_kandidat");
        const { terkunci } = await muatKunciAkhir(tx, edisiId, now);
        const rows = terkunci ? daftar.rows.filter((x) => !x.hasil) : daftar.rows;
        if (!rows.length) return new Tolak("terkunci");
        const masuk = rows.filter((x) => x.terima);
        if (Object.keys(dilihat).length !== masuk.length || masuk.some((x) => dilihat[x.id] !== x.code))
            return new Tolak("berubah");
        const revealAt = terkunci?.revealAt ?? revealAtFor(events, "penerimaan") ?? (bebas() ? now : null);
        if (!revealAt) return new Tolak("tanpa_pengumuman");
        const ids = rows.map((x) => x.id);
        const salah = kodeSalah(masuk, kodeOrang(daftar, ids));
        if (salah) return salah;
        await lepasKode(tx, edisiId, daftar.rows, ids);
        for (const x of rows) {
            await simpan(tx, edisiId, x.id, s.nim, {
                decision: x.terima ? "terima" : "tolak",
                code: x.code,
            });
            const v = {
                proposal: x.terima ? ("lolos" as const) : ("gagal" as const),
                proposedBy: s.nim,
                locked: true,
                lockedBy: s.nim,
                lockedAt: now,
                revealAt,
            };
            await tx
                .insert(recStageResult)
                .values({ candidateId: x.id, stage: "penerimaan", ...v })
                .onConflictDoUpdate({ target: [recStageResult.candidateId, recStageResult.stage], set: v });
        }
        return {
            revealAt: revealAt.toISOString(),
            diterima: masuk.length,
            tidak: rows.length - masuk.length,
        };
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_konfirmasi", {
        edisi: r.edisiId,
        n: r.hasil.diterima,
        revealAt: r.hasil.revealAt,
    });
    res.status(200).json({ ok: true, ...r.hasil } satisfies PnConfirmResponse);
}

/**
 * Makes the accounts, once everybody may know. An Asisten of before is active again, with the code shown on the list.
 * In the same step who is in their last year becomes alumni: `leave` and `stay` together are the list the page showed.
 */
export async function handleActivate(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const { dilihat, leave = [], stay = [] } = jsonBody(req);
    if (!Array.isArray(dilihat)) return void tolak(res, "data_salah", 400, { field: "dilihat" });
    if (!Array.isArray(leave) || !Array.isArray(stay)) return void tolak(res, "data_salah", 400, { field: "leave" });
    const latihan = !!konteksLatihan();
    const r = await tulis(res, s, async ({ tx, edisiId, now }) => {
        if (!(await muatKunciAkhir(tx, edisiId, now)).diumumkan) return new Tolak("belum_diumumkan");
        const daftar = await susun(tx, edisiId);
        const perlu = tanpaAkun(daftar.rows);
        if (
            !same(
                dilihat,
                perlu.map((x) => x.id),
            )
        )
            return new Tolak("berubah");
        if (!perlu.length) return new Tolak("kosong");
        if (
            !same(
                [...leave, ...stay],
                daftar.leaving.map((a) => a.nim),
            )
        )
            return new Tolak("berubah");
        const salah = kodeSalah(
            perlu,
            kodeOrang(
                daftar,
                perlu.map((x) => x.id),
                (a) => !sudahPergi(a.status) && !leave.includes(a.nim),
            ),
        );
        if (salah) return salah;
        // Before the accounts: a code of theirs may go to somebody new.
        if (!latihan) for (const nim of leave) await makeAlumni(tx, nim, s.nim, edisiId);
        // Written with the accounts: pn-undo removes the ones made here, and gives an older one back what they were.
        const catat = (aksi: string, isi: object) =>
            tx.insert(audit).values({ aktorNim: s.nim, aksi, detail: JSON.stringify(isi) });
        const [created, again]: [PnAkun[], PnAkun[]] = [[], []];
        for (const x of perlu) {
            const kode = x.code!;
            (x.punya ? again : created).push({ nim: x.nim, nama: x.nama, kode });
            if (!latihan) await operKode(tx, kode, x.nim, s.nim);
            if (x.punya) {
                await catat("rec_pn_kembali", { nim: x.nim, ...x.punya });
                await tx.update(asisten).set({ status: "aktif", kode }).where(eq(asisten.nim, x.nim));
            } else if (!latihan) {
                await catat("rec_pn_asisten", { nim: x.nim, kode });
                // No division yet, and the Praktikan history stays theirs.
                await tx.insert(asisten).values({
                    nim: x.nim,
                    nama: x.nama,
                    kode,
                    divisi: null,
                    divisiId: "Inti",
                    divisiEn: "Core",
                    badges: [],
                    seelabsAkun: x.nim,
                });
            }
            await simpan(tx, edisiId, x.id, s.nim, {
                // An older Asisten's code can stand on somebody's row of this edition, and one index holds them all.
                ...(x.punya ? {} : { code: kode }),
                ...{ promotedNim: x.nim, promotedAt: now, promotedBy: s.nim },
            });
        }
        if (!latihan && leave.length) await jagaAdmin(tx);
        return { created, again, alumni: leave.length };
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_aktif", {
        edisi: r.edisiId,
        n: r.hasil.created.length + r.hasil.again.length,
        alumni: r.hasil.alumni,
        stay,
    });
    // Alumni by their own press: signed out with this answer, not at the guard's next look (server/zsh-jaga.ts).
    if (!latihan && leave.includes(s.nim)) res.setHeader("Set-Cookie", clearSessionCookieHeader());
    res.status(200).json({
        ok: true,
        ...r.hasil,
        ...(latihan && { latihan: true as const }),
    } satisfies PnActivateResponse);
}
