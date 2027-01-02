/**
 * Many questions at once.
 *
 * POST bank-import  { text, dry, note? }  Markdown + YAML (src/lib/recruitment/exam/bank-read.ts)
 * GET  bank-export  ?part=  text/markdown
 * POST bank-seed    { }  installs the default bank, skipping what is there
 */
// ===== Imports =====

import { and, eq } from "drizzle-orm";
import { writeAudit } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { parseBank, type ImportError } from "../../../src/lib/recruitment/exam/bank-read.js";
import { writeBank, type ExportItem } from "../../../src/lib/recruitment/exam/bank-write.js";
import { canon, cleanQuestion, isPart, langsOf } from "../../../src/lib/recruitment/exam/bank-rules.js";
import { SEED_MD } from "../../../src/lib/recruitment/exam/seed-bank.js";
import { C_LIMITS, repairHiddenTests } from "../../../src/lib/recruitment/livecode/c-problem.js";
import { SEED_PROBLEMS } from "../../../src/lib/recruitment/livecode/seed-problems.js";
import { recCProblem, recQuestion, recQuestionLog, type RecQuestionRow } from "../../../src/lib/schema.js";
import { jsonBody } from "../shared/http.js";
import { asQuestion, galat, muatSemua, ruangBerjalan, textOf, type Konteks } from "./bank-common.js";
import { dipakaiSeat, simpanSatu } from "./bank-save.js";
import { muatConfig } from "./room-common.js";
import { denganKunciNilai, nilaiBeku } from "./score-data.js";

// ===== Types =====

interface ItemHasil {
    index: number;
    line: number;
    title: string;
    action: "create" | "update" | "same" | "error";
    id?: number;
    errors: (ImportError & { detail?: string })[];
}

// ===== Constants =====

const MAX_IMPORT = 2_500_000;

const MAX_ITEMS = 400;

// ===== Functions =====

export async function impor(k: Konteks) {
    const b = jsonBody(k.req);
    const text = typeof b.text === "string" ? b.text : null;
    if (text === null) return galat(k.res, "data_salah");
    if (text.length > MAX_IMPORT) return galat(k.res, "terlalu_besar");
    const dry = b.dry !== false;
    const note = typeof b.note === "string" ? b.note : undefined;
    const all = await muatSemua(k.db, k.edisiId);
    const byId = new Map(all.map((r) => [r.id, r]));
    const parsed = parseBank(text, {
        stored: (id) => (byId.has(id) ? asQuestion(byId.get(id)!) : undefined),
    });
    if (parsed.length > MAX_ITEMS) return galat(k.res, "terlalu_besar");
    const config = await muatConfig(k.db, k.edisiId);
    const running = await ruangBerjalan(k.db, k.edisiId);
    const langs = langsOf(config);

    const run = async (db: Db) => {
        const out: ItemHasil[] = [];
        for (const it of parsed) {
            const base = { index: it.index, line: it.line, title: it.title };
            if (!it.draft) {
                out.push({ ...base, action: "error", errors: it.errors });
                continue;
            }
            const d = it.draft;
            if (d.id !== undefined && !byId.has(d.id)) {
                out.push({
                    ...base,
                    action: "error",
                    errors: [{ line: it.line, kode: "id_tak_dikenal", field: "id" }],
                });
                continue;
            }
            const r = await simpanSatu(
                db,
                k.edisiId,
                k.nim,
                {
                    id: d.id,
                    part: d.part,
                    lang: d.lang,
                    format: d.format,
                    title: d.title,
                    status: d.status,
                    body: d.body,
                    answer: d.answer,
                    sample: d.sample,
                    note,
                },
                { dry, running, langs },
            );
            if (!r.ok) {
                const errs = Array.isArray(r.errors)
                    ? (r.errors as { field: string; kode: string }[]).map((e) => ({
                          line: it.line,
                          kode: e.kode,
                          field: e.field,
                      }))
                    : [{ line: it.line, kode: r.kode }];
                out.push({ ...base, action: "error", errors: errs });
            } else
                out.push({
                    ...base,
                    action: r.kind === "create" ? "create" : r.kind === "same" ? "same" : "update",
                    id: r.id,
                    errors: [],
                });
        }
        return out;
    };
    // A real import reads the freeze under the score lock, in the transaction it writes in.
    const items = dry
        ? await run(k.db)
        : await denganKunciNilai(k.db, k.edisiId, async (tx) => ((await nilaiBeku(tx, k.edisiId)) ? null : run(tx)));
    if (items === null) return galat(k.res, "nilai_final");
    if (!dry)
        await writeAudit(k.nim, "rec_bank_impor", {
            n: items.filter((i) => i.action !== "error" && i.action !== "same").length,
        });
    k.res.status(200).json({
        ok: true,
        dry,
        items,
        counts: {
            create: items.filter((i) => i.action === "create").length,
            update: items.filter((i) => i.action === "update").length,
            same: items.filter((i) => i.action === "same").length,
            error: items.filter((i) => i.action === "error").length,
        },
    });
}

export async function ekspor(k: Konteks) {
    const part = textOf(k.req.query.part);
    if (part && !isPart(part)) return galat(k.res, "data_salah");
    const rows = (await muatSemua(k.db, k.edisiId)).filter((r) => r.voidedAt === null && (!part || r.part === part));
    const items: ExportItem[] = rows.map((r) => ({
        id: r.id,
        part: r.part,
        lang: r.lang,
        format: r.format,
        title: r.title,
        status: r.status,
        sample: r.sample,
        body: r.body,
        answer: r.answer,
    })) as ExportItem[];
    const teks = writeBank(items);
    k.res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    k.res.setHeader("Content-Disposition", `attachment; filename="bank-soal-${part || "semua"}.md"`);
    k.res.status(200);
    k.res.end(teks);
}

/** Installs the default bank; what is already there (same part, language and title, still a seed) is skipped. */
export async function pasangBawaan(k: Konteks) {
    const r = await pasangBawaanKe(k.db, k.edisiId, k.nim);
    k.res.status(200).json({ ok: true, ...r });
}

/** The install itself, also used to fill the Mode Latihan edition with the sample bank. */
export async function pasangBawaanKe(db: Db, edisiId: number, nim: string) {
    const k = { db, edisiId, nim };
    const config = await muatConfig(k.db, k.edisiId);
    const have = await muatSemua(k.db, k.edisiId);
    const key = (part: string, lang: string, title: string) => `${part}|${lang}|${title}`;
    const taken = new Set(have.map((r) => key(r.part, r.lang, r.title)));
    const items = parseBank(SEED_MD);
    const running = await ruangBerjalan(k.db, k.edisiId);
    let created = 0;
    let skipped = 0;
    let updated = 0;
    let removed = 0;
    const failed: string[] = [];
    // A default installed earlier that the bank changed or dropped since (the bitwise
    // questions were replaced): while it is still an untouched seed (sample, version 1, never dealt,
    // not voided) it follows the bank; one someone edited keeps their edit. Nothing moves while a
    // real room runs, because a ready question is locked then.
    const untouched = (r: RecQuestionRow) => r.sample && r.version === 1 && r.shownAt === null && r.voidedAt === null;
    const inBank = new Set<string>();
    await k.db.transaction(async (tx) => {
        for (const it of items) {
            const d = it.draft;
            if (!d) {
                failed.push(it.title || `#${it.index}`);
                continue;
            }
            inBank.add(key(d.part, d.lang, d.title));
            if (taken.has(key(d.part, d.lang, d.title))) {
                const old = have.find((r) => key(r.part, r.lang, r.title) === key(d.part, d.lang, d.title));
                const clean = cleanQuestion(d.format, d.body, d.answer);
                if (
                    old &&
                    clean &&
                    !running &&
                    untouched(old) &&
                    (old.format !== d.format ||
                        old.status !== d.status ||
                        canon(old.body) !== canon(clean.body) ||
                        canon(old.answer) !== canon(clean.answer))
                ) {
                    const now = new Date();
                    await tx
                        .update(recQuestion)
                        .set({
                            format: d.format,
                            status: d.status,
                            body: clean.body,
                            answer: clean.answer,
                            updatedBy: nim,
                            updatedAt: now,
                        })
                        .where(and(eq(recQuestion.id, old.id), eq(recQuestion.version, 1)));
                    await tx.insert(recQuestionLog).values({
                        questionId: old.id,
                        who: nim,
                        kind: "save",
                        before: { title: old.title, status: old.status, body: old.body, answer: old.answer },
                        after: { title: d.title, status: d.status, body: clean.body, answer: clean.answer },
                        note: "Soal bawaan diperbarui",
                        at: now,
                    });
                    updated++;
                    continue;
                }
                skipped++;
                continue;
            }
            const r = await simpanSatu(
                tx as unknown as Db,
                k.edisiId,
                k.nim,
                { ...d, id: undefined, sample: true },
                { dry: false, running, langs: langsOf(config) },
            );
            if (r.ok) created++;
            else failed.push(`${d.title}: ${r.kode}`);
        }
        // The untouched defaults the bank no longer has go away (a title that was renamed lands here).
        if (!failed.length && !running) {
            for (const r of have) {
                if (!untouched(r) || inBank.has(key(r.part, r.lang, r.title))) continue;
                if (await dipakaiSeat(tx as unknown as Db, k.edisiId, r.id)) continue;
                await tx.delete(recQuestion).where(eq(recQuestion.id, r.id));
                await writeAudit(nim, "rec_soal_hapus", { id: r.id, title: r.title, bawaan: true });
                removed++;
            }
        }
    });
    // The default Live Coding problems: their expected outputs come from reference solutions
    // built with gcc (scripts/rec-problems.py), so they are installed as already checked.
    const havePr = await k.db.select().from(recCProblem).where(eq(recCProblem.editionId, k.edisiId));
    const takenPr = new Map(havePr.map((r) => [r.title, r]));
    const newPr = SEED_PROBLEMS.filter((p) => !takenPr.has(p.title));
    if (newPr.length)
        await k.db.insert(recCProblem).values(
            newPr.map((p) => ({
                editionId: k.edisiId,
                title: p.title,
                tier: p.tier,
                body: p.body,
                limits: p.limits,
                samples: p.samples,
                tests: p.tests,
                reference: p.reference,
                status: "ready" as const,
                sample: true,
                checkedAt: new Date(),
                checkOk: true,
                createdBy: k.nim,
                updatedBy: k.nim,
            })),
        );
    // A default problem installed earlier whose samples or tests changed (a sample was
    // also a hidden test): refresh it while no real seat has been dealt it. A problem someone
    // edited by hand keeps their edit, since only untouched defaults (version 1) are refreshed.
    let refreshed = 0;
    for (const p of SEED_PROBLEMS) {
        const r = takenPr.get(p.title);
        if (!r || !r.sample || r.shownAt !== null || r.version !== 1) continue;
        const same =
            JSON.stringify([r.tier, r.samples, r.tests, r.body.statement, r.reference]) ===
            JSON.stringify([p.tier, p.samples, p.tests, p.body.statement, p.reference]);
        if (same) continue;
        await k.db
            .update(recCProblem)
            .set({
                tier: p.tier,
                body: p.body,
                limits: p.limits,
                samples: p.samples,
                tests: p.tests,
                reference: p.reference,
                checkedAt: new Date(),
                checkOk: true,
                updatedBy: k.nim,
                updatedAt: new Date(),
            })
            .where(eq(recCProblem.id, r.id));
        refreshed++;
    }
    // A problem, edited by hand or not, whose hidden tests repeat a shown sample (or each other) cannot be
    // checked: validateProblem refuses it ("tes_sama_contoh"). Mend it here: drop the repeats and,
    // when the reference solution is still the default one, fill back up from the default's tests, whose
    // outputs that same reference produced. Problems already dealt to a seat are left alone (their tests are
    // locked). A mended problem gets a new version so an editor open on the old one reloads.
    let mended = 0;
    const seedByTitle = new Map(SEED_PROBLEMS.map((p) => [p.title, p]));
    const nowRows = await k.db.select().from(recCProblem).where(eq(recCProblem.editionId, k.edisiId));
    for (const r of nowRows) {
        if (r.shownAt !== null) continue;
        const seed = seedByTitle.get(r.title);
        const spare = seed && seed.reference === r.reference ? seed.tests : [];
        const fix = repairHiddenTests({ samples: r.samples, tests: r.tests }, spare);
        if (fix.dropped === 0) continue;
        // fewer than the minimum left and nothing to fill with: it needs the Akademik's hands and a new check
        const short = fix.tests.length < C_LIMITS.tests.min;
        await k.db
            .update(recCProblem)
            .set({
                tests: fix.tests,
                ...(short ? { status: "draft" as const, checkOk: null, checkedAt: null } : {}),
                version: r.version + 1,
                updatedBy: nim,
                updatedAt: new Date(),
            })
            .where(and(eq(recCProblem.id, r.id), eq(recCProblem.version, r.version)));
        await writeAudit(nim, "rec_masalah_ubah", {
            id: r.id,
            mended: { dropped: fix.dropped, added: fix.added },
        });
        mended++;
    }
    return { created, skipped, updated, removed, failed, problems: newPr.length, refreshed, mended };
}
