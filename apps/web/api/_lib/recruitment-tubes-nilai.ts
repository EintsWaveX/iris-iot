/**
 * Scoring Tubes: the sheet of each examiner, what the sheets of a group come to together, and what the Cutting reads.
 *
 * An examiner writes only their own sheet and reads another's once their own is sent, whatever seat they hold; a control
 * seat (Ketua, Akademik, Admin) who does not examine the group reads them all, settles the gaps and sends the recap on.
 * The first level of a group freezes its rules (levels, criteria, texts, bank); weights, gap and minimum stay live until
 * the recap is sent, which writes them into the sheets too. Nothing changes any more while the recap is with the Cutting.
 */
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { SessionPayload } from "../../src/lib/auth.js";
import { writeAudit } from "../../src/lib/auth.js";
import { recStageSent, recTeam, recTeamMember, recTeamSheet } from "../../src/lib/schema.js";
import { isObj } from "../../src/lib/guards.js";
import { SHEET_TEXT_MAX } from "../../src/lib/recruitment/interview.js";
import type {
    RekapGrupTb,
    TubesAsisten,
    TubesLembarJawab,
    TubesRekapJawab,
} from "../../src/lib/recruitment/tubes-api.js";
import {
    datar,
    gabung,
    ISI_KOSONG,
    kurangTb,
    sistemIot,
    terap,
    totalAnggota,
    type AturTubes,
    type Hadir,
    type IsiTb,
    type TambalTb,
} from "../../src/lib/recruitment/tubes-nilai.js";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { muatKolam } from "./recruitment-data.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";
import { muatPelaku } from "./recruitment-rights.js";
import { adaTerkunci, bolehNilai, tahapTerkirim } from "./recruitment-s4.js";
import { muatKonteks, type H, type Konteks } from "./recruitment-s7.js";
import { dataSalah, jawabTolak, muatPlot, nomor, tidakAda, Tolak, tulis } from "./recruitment-s7-panel.js";
import { joined, muatKelayakan, muatTim, namaTim } from "./recruitment-tim.js";

type Lembar = typeof recTeamSheet.$inferSelect;

/**
 * The rules a group is scored by: frozen by the first level of who examines it or sent a sheet, and wholly once
 * the recap was sent. The weights and the clock of the evening are nobody's sheet: they stay live until then.
 */
const aturanGrup = (
    kini: AturTubes,
    sheets: readonly Lembar[],
    penguji: readonly string[],
    terkirim: boolean,
): AturTubes => {
    const beku = sheets.find((x) => x.form && (x.sentAt || penguji.includes(x.graderNim)))?.form;
    if (!beku || terkirim) return beku ?? kini;
    const { rubrik, kriteria, bank, ambil, tingkat, tingkatBonus } = beku;
    return { ...kini, rubrik, kriteria, bank, ambil, tingkat, tingkatBonus };
};

/** Every group with a member, its sheets and what they come to. */
async function hitung(c: Konteks, teamId?: number) {
    const tims = (await muatTim(c.db, c.edisiId)).filter((t) => joined(t).length && (!teamId || t.team.id === teamId));
    const ids = tims.map((t) => t.team.id);
    const [plot, terkirim, lembar] = await Promise.all([
        muatPlot(c, tims),
        tahapTerkirim(c.db, c.edisiId, "tubes"),
        ids.length
            ? c.db
                  .select()
                  .from(recTeamSheet)
                  .where(inArray(recTeamSheet.teamId, ids))
                  .orderBy(asc(recTeamSheet.graderNim))
            : [],
    ]);
    const grup = tims.map((t) => {
        const sheets = lembar.filter((x) => x.teamId === t.team.id);
        const { penguji } = plot.grup.get(t.team.id)!;
        const aturan = aturanGrup(plot.aturan, sheets, penguji, terkirim);
        const anggota = joined(t).map((m) => ({
            id: m.id,
            nim: m.nim,
            nama: m.nama,
            hadir: plot.hadir(m),
        }));
        const masuk = sheets.filter((x) => x.sentAt);
        // What counts for the people who are in the group now: whoever was away has no Pemahaman.
        const kunciG = aturan.kriteria.map((k) => `g:${k.key}`);
        const perlu = new Set([
            ...kunciG,
            "b",
            ...anggota.flatMap((m) => [...((m.hadir ?? "hadir") === "hadir" ? [`p:${m.id}`] : []), `k:${m.id}`]),
        ]);
        const satu = gabung(Object.fromEntries(masuk.map((x) => [x.graderNim, x.isi])), t.team.sepakat, aturan);
        const beda = satu.beda.filter((x) => perlu.has(x.key));
        const cukup = (key: string) => masuk.filter((x) => key in datar(x.isi)).length >= aturan.penguji;
        const jadi = (key: string) =>
            cukup(key) && (terkirim || !beda.some((x) => x.key === key)) ? satu.nilai[key] : null;
        const sistem = kunciG.every((k) => jadi(k) !== null)
            ? sistemIot(Object.fromEntries(aturan.kriteria.map((k) => [k.key, jadi(`g:${k.key}`)!])), aturan)
            : null;
        const bonus = jadi("b");
        const hasil = anggota.map((m) => {
            const [p, k] = [m.hadir === "hadir" ? jadi(`p:${m.id}`) : 0, jadi(`k:${m.id}`)];
            const total =
                m.hadir && p !== null && k !== null && sistem !== null && bonus !== null
                    ? totalAnggota({ p, k, hadir: m.hadir }, sistem, bonus, aturan)
                    : null;
            return { ...m, p, k, total };
        });
        return {
            t,
            aturan,
            penguji: [...new Set([...penguji, ...masuk.map((x) => x.graderNim)])],
            sheets,
            masuk,
            nilai: Object.fromEntries(Object.entries(satu.nilai).filter(([k]) => perlu.has(k))),
            beda: terkirim ? [] : beda,
            kurang: anggota.some((m) => !m.hadir) || [...perlu].some((k) => !cukup(k)),
            sistem,
            bonus,
            anggota: hasil,
        };
    });
    return { grup, plot, terkirim };
}
type Grup = Awaited<ReturnType<typeof hitung>>["grup"][number];

/** Whether this Asisten still owes their own sheet of the group, and so may not see what the others gave. */
const tutupBagi = (g: Grup, nim: string, terkirim: boolean) =>
    !terkirim && g.penguji.includes(nim) && !g.masuk.some((x) => x.graderNim === nim);

async function muatSiapa(c: Konteks) {
    const orang = new Map((await muatKolam(c.db)).map((a) => [a.nim, a]));
    return (nim: string): TubesAsisten => orang.get(nim) ?? { nim, kode: nim, nama: nim };
}

/** One sheet: the reader's own, or with `oleh` another's. Who came and the questions are in `tubes-giliran`. */
async function handleLembar(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const teamId = nomor(Number(req.query.team));
    if (!teamId) return void tolak(res, "data_salah", 400);
    const oleh = typeof req.query.oleh === "string" ? req.query.oleh : s.nim;
    const c = await muatKonteks(res);
    if (!c) return;
    const [p, { grup, terkirim }, siapa] = await Promise.all([
        muatPelaku(c.db, c.edisiId, s.nim),
        hitung(c, teamId),
        muatSiapa(c),
    ]);
    const g = grup[0];
    if (!g) return void jawabTolak(res, tidakAda());
    const [aku, kendali] = [g.penguji.includes(s.nim), bolehNilai(p)];
    if (!aku && (oleh === s.nim || !kendali)) return void tolak(res, "tanpa_hak", 403);
    if (!g.penguji.includes(oleh)) return void jawabTolak(res, tidakAda());
    const tutup = tutupBagi(g, s.nim, terkirim);
    const lembar = g.sheets.find((x) => x.graderNim === oleh);
    if (oleh !== s.nim && (tutup || (!kendali && !lembar?.sentAt)))
        return void jawabTolak(res, new Tolak("belum_kirim"));
    res.status(200).json({
        ok: true,
        oleh: siapa(oleh),
        form: g.aturan,
        isi: lembar?.isi ?? ISI_KOSONG,
        sentAt: lembar?.sentAt?.toISOString() ?? null,
        editedAt: lembar?.editedAt?.toISOString() ?? null,
        tulis: oleh === s.nim && !terkirim,
        kendali,
        terkirim,
        lain: g.penguji
            .filter((n) => n !== oleh)
            .map((n) => {
                const x = g.masuk.find((y) => y.graderNim === n);
                return { ...siapa(n), sent: !!x, isi: x && !tutup ? x.isi : null };
            }),
    } satisfies TubesLembarJawab);
}

/**
 * A change as it came in, checked; null when it is none. A member who just left the group, and a line or a question that was
 * just edited away, are left out without a word: the rest of the save must not fail over them.
 */
function periksaTambal(
    b: unknown,
    boleh: {
        form: AturTubes;
        anggota: ReadonlySet<string>;
        cek: readonly string[];
        tanya: readonly string[];
    },
): TambalTb | null {
    if (!isObj(b)) return null;
    const { form } = boleh;
    const out: TambalTb = {};
    const tingkat = (v: unknown, dari: number[]) => v === null || (typeof v === "number" && dari.includes(v));
    if (b.g !== undefined) {
        if (!isObj(b.g)) return null;
        const kenal = new Set(form.kriteria.map((x) => x.key));
        if (Object.entries(b.g).some(([k, v]) => !kenal.has(k) || !tingkat(v, form.tingkat))) return null;
        out.g = b.g as TambalTb["g"];
    }
    if (b.b !== undefined) {
        if (!tingkat(b.b, form.tingkatBonus)) return null;
        out.b = b.b as number | null;
    }
    if (b.m !== undefined) {
        if (!isObj(b.m)) return null;
        for (const m of Object.values(b.m))
            if (!isObj(m) || Object.entries(m).some(([k, v]) => (k !== "p" && k !== "k") || !tingkat(v, form.tingkat)))
                return null;
        out.m = Object.fromEntries(Object.entries(b.m).filter(([id]) => boleh.anggota.has(id))) as TambalTb["m"];
    }
    for (const daftar of ["cek", "tanya"] as const) {
        const v = b[daftar];
        if (v === undefined) continue;
        if (!isObj(v) || Object.values(v).some((x) => typeof x !== "boolean")) return null;
        out[daftar] = Object.fromEntries(
            Object.entries(v).filter(([k, on]) => !on || boleh[daftar].includes(k)),
        ) as Record<string, boolean>;
    }
    if (b.note !== undefined) {
        if (typeof b.note !== "string" || b.note.length > SHEET_TEXT_MAX) return null;
        out.note = b.note;
    }
    return out;
}

/** What was agreed about these scores no longer holds. */
const lepasSepakat = async (c: Konteks, g: Grup, keys: readonly string[]) => {
    const sisa = Object.fromEntries(Object.entries(g.t.team.sepakat).filter(([k]) => !keys.includes(k)));
    if (Object.keys(sisa).length !== Object.keys(g.t.team.sepakat).length)
        await c.db.update(recTeam).set({ sepakat: sisa }).where(eq(recTeam.id, g.t.team.id));
};

const milik = (teamId: number, nim: string) => and(eq(recTeamSheet.teamId, teamId), eq(recTeamSheet.graderNim, nim));

/** One group inside a write, or why it cannot be written. */
async function wajibGrup(c: Konteks, teamId: number): Promise<Grup | Tolak> {
    const { grup, terkirim } = await hitung(c, teamId);
    if (!grup[0]) return tidakAda();
    return terkirim ? new Tolak("tahap_terkirim") : grup[0];
}

/** Saves what an examiner wrote on their own sheet. */
async function handleSimpan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const teamId = nomor(b.team);
    if (!teamId) return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    let berubah: string[] = [];
    const r = await tulis(c, async (tx) => {
        const g = await wajibGrup({ ...c, db: tx }, teamId);
        if (g instanceof Tolak) return g;
        if (!g.penguji.includes(s.nim)) return new Tolak("tanpa_hak", 403);
        const ada = g.sheets.find((x) => x.graderNim === s.nim);
        const kini = ada?.isi ?? ISI_KOSONG;
        const { deskripsi: d, tanya } = g.t.team;
        const tambal = periksaTambal(b.isi, {
            form: g.aturan,
            anggota: new Set(g.anggota.map((m) => String(m.id))),
            cek: [...(d?.usulan ?? []), ...(d?.request ?? [])],
            tanya: [...g.aturan.bank.a, ...g.aturan.bank.b, ...(tanya ?? [])].map((x) => x.id),
        });
        if (!tambal) return dataSalah("isi");
        const isi = terap(kini, tambal);
        const [lama, baru] = [datar(kini), datar(isi)];
        berubah = [...new Set([...Object.keys(lama), ...Object.keys(baru)])].filter((k) => lama[k] !== baru[k]);
        if (ada?.sentAt) {
            // A sheet that counts gets no new hole; one an arrival left open may be filled bit by bit.
            const dulu = kurangTb(kini, g.anggota, g.aturan);
            const kurang = kurangTb(isi, g.anggota, g.aturan).filter((k) => !dulu.includes(k));
            if (kurang.length) return new Tolak("belum_lengkap", 409, { kurang });
            await lepasSepakat({ ...c, db: tx }, g, berubah);
        }
        const now = new Date();
        const set = { isi, updatedAt: now, ...(ada?.sentAt && berubah.length && { editedAt: now }) };
        await tx
            .insert(recTeamSheet)
            .values({ teamId, graderNim: s.nim, form: g.aturan, ...set })
            .onConflictDoUpdate({ target: [recTeamSheet.teamId, recTeamSheet.graderNim], set });
        if (!ada?.sentAt) berubah = [];
        return null;
    });
    if (r) return void jawabTolak(res, r);
    // A draft is saved with every tap; only a change to a score that counts is worth a line.
    if (berubah.length) await writeAudit(s.nim, "rec_tubes_nilai_ubah", { teamId, berubah });
    res.status(200).json({ ok: true });
}

/** From here on the sheet counts. */
async function handleKirim(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const teamId = nomor(jsonBody(req).team);
    if (!teamId) return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    let baru = false;
    const r = await tulis(c, async (tx) => {
        const g = await wajibGrup({ ...c, db: tx }, teamId);
        if (g instanceof Tolak) return g;
        if (!g.penguji.includes(s.nim)) return new Tolak("tanpa_hak", 403);
        const ada = g.sheets.find((x) => x.graderNim === s.nim);
        if (ada?.sentAt) return null;
        const isi = ada?.isi ?? ISI_KOSONG;
        const kurang = kurangTb(isi, g.anggota, g.aturan);
        if (kurang.length) return new Tolak("belum_lengkap", 409, { kurang });
        await lepasSepakat({ ...c, db: tx }, g, Object.keys(datar(isi)));
        await tx.update(recTeamSheet).set({ sentAt: new Date() }).where(milik(teamId, s.nim));
        baru = true;
        return null;
    });
    if (r) return void jawabTolak(res, r);
    if (baru) await writeAudit(s.nim, "rec_tubes_nilai_kirim", { teamId });
    res.status(200).json({ ok: true });
}

/** A control seat takes a sheet away, so its examiner starts again. */
async function handleKosong(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const [teamId, nim] = [nomor(b.team), typeof b.nim === "string" ? b.nim : ""];
    if (!teamId || !nim) return void tolak(res, "data_salah", 400);
    const c = await muatKonteks(res);
    if (!c) return;
    if (!bolehNilai(await muatPelaku(c.db, c.edisiId, s.nim))) return void tolak(res, "tanpa_hak", 403);
    let isi: IsiTb | undefined;
    const r = await tulis(c, async (tx) => {
        const g = await wajibGrup({ ...c, db: tx }, teamId);
        if (g instanceof Tolak) return g;
        isi = g.sheets.find((x) => x.graderNim === nim)?.isi;
        if (!isi) return tidakAda();
        await lepasSepakat({ ...c, db: tx }, g, Object.keys(datar(isi)));
        await tx.delete(recTeamSheet).where(milik(teamId, nim));
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_nilai_kosong", { teamId, nim, isi });
    res.status(200).json({ ok: true });
}

/** Settles one score the examiners are too far apart on; null opens it again. `dari` and `oleh` (score by examiner) are what the page showed. */
async function handleSepakat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const teamId = nomor(b.team);
    const key = typeof b.key === "string" ? b.key : "";
    const angka = (v: unknown) =>
        v === null ? null : typeof v === "number" && v >= 0 && v <= 100 ? Math.round(v * 100) / 100 : undefined;
    const [nilai, dari] = [angka(b.nilai), angka(b.dari)];
    if (!teamId || nilai === undefined || dari === undefined || !isObj(b.oleh))
        return void tolak(res, "data_salah", 400);
    const dilihat = b.oleh;
    const c = await muatKonteks(res);
    if (!c) return;
    if (!bolehNilai(await muatPelaku(c.db, c.edisiId, s.nim))) return void tolak(res, "tanpa_hak", 403);
    const r = await tulis(c, async (tx) => {
        const g = await wajibGrup({ ...c, db: tx }, teamId);
        if (g instanceof Tolak) return g;
        if (tutupBagi(g, s.nim, false)) return new Tolak("belum_kirim");
        const { sepakat } = g.t.team;
        const kini = Object.hasOwn(sepakat, key) ? sepakat[key] : null;
        if (kini !== dari || (kini === null && !g.beda.some((x) => x.key === key))) return new Tolak("berubah");
        // Settled on the scores that were on the screen, not on ones an examiner gave since.
        const ada = g.masuk.map((x) => [x.graderNim, datar(x.isi)[key]] as const);
        if (ada.some(([nim, v]) => dilihat[nim] !== v)) return new Tolak("berubah");
        const { [key]: _, ...sisa } = sepakat;
        await tx
            .update(recTeam)
            .set({ sepakat: nilai === null ? sisa : { ...sisa, [key]: nilai } })
            .where(eq(recTeam.id, teamId));
        return null;
    });
    if (r) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_tubes_sepakat", { teamId, key, nilai, dari });
    res.status(200).json({ ok: true });
}

/** Everything together, for the control seats. */
async function handleRekap(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return;
    if (!bolehNilai(await muatPelaku(c.db, c.edisiId, s.nim))) return void tolak(res, "tanpa_hak", 403);
    const [{ grup, plot, terkirim }, siapa, layak, [kirim], terkunci] = await Promise.all([
        hitung(c),
        muatSiapa(c),
        muatKelayakan(c.db, c.edisiId, c.events, c.now),
        c.db
            .select()
            .from(recStageSent)
            .where(and(eq(recStageSent.editionId, c.edisiId), eq(recStageSent.stage, "tubes"))),
        adaTerkunci(c.db, c.edisiId, "tubes"),
    ]);
    const punya = new Set(grup.flatMap((g) => g.anggota.map((m) => m.id)));
    res.status(200).json({
        ok: true,
        minPenguji: plot.aturan.penguji,
        selisih: plot.aturan.selisih,
        bobot: plot.aturan.bobot,
        terkirim: kirim ? { at: kirim.sentAt.toISOString(), by: siapa(kirim.sentBy).kode } : null,
        terkunci,
        ...(konteksLatihan() && { latihan: true as const }),
        tanpaKelompok: layak.filter((x) => !punya.has(x.id)).map((x) => x.nama || x.nim),
        grup: grup.map((g): RekapGrupTb => {
            const tutup = tutupBagi(g, s.nim, terkirim);
            return {
                id: g.t.team.id,
                name: namaTim(g.t),
                kriteria: g.aturan.kriteria.map(({ key, label }) => ({ key, label })),
                penguji: g.penguji.map((n) => {
                    const x = g.sheets.find((y) => y.graderNim === n);
                    return {
                        ...siapa(n),
                        sent: x?.sentAt?.toISOString() ?? null,
                        editedAt: x?.editedAt?.toISOString() ?? null,
                        kurang: kurangTb(x?.isi ?? ISI_KOSONG, g.anggota, g.aturan),
                    };
                }),
                siap: !g.kurang && !g.beda.length,
                tutup,
                oleh: tutup ? {} : Object.fromEntries(g.masuk.map((x) => [x.graderNim, datar(x.isi)])),
                nilai: tutup ? {} : g.nilai,
                sepakat: tutup ? {} : g.t.team.sepakat,
                beda: tutup ? [] : g.beda,
                sistem: tutup ? null : g.sistem,
                bonus: tutup ? null : g.bonus,
                anggota: g.anggota.map((m) => (tutup ? { ...m, p: null, k: null, total: null } : m)),
            };
        }),
    } satisfies TubesRekapJawab);
}

/** Sends the scores on: refused while a group owes something, and then the rules and who came stay as they are. */
export async function kirimTubes(
    c: Konteks,
): Promise<{ kode: string; list?: { id: number; name: string; apa: string[] }[] } | null> {
    const { grup, plot } = await hitung(c);
    if (!grup.length) return { kode: "kosong" };
    const list = grup.flatMap((g) => {
        const apa = [...(g.kurang ? ["kurang"] : []), ...(g.beda.length ? ["beda"] : [])];
        return apa.length ? [{ id: g.t.team.id, name: namaTim(g.t), apa }] : [];
    });
    if (list.length && !konteksLatihan()) return { kode: "belum_lengkap", list };
    const { bobot, selisih, penguji } = plot.aturan;
    const ids = grup.map((g) => g.t.team.id);
    await c.db
        .update(recTeamSheet)
        .set({
            form: sql`${recTeamSheet.form} || ${JSON.stringify({ bobot, selisih, penguji })}::jsonb`,
        })
        .where(inArray(recTeamSheet.teamId, ids));
    // Who came was read from the QR scan where nobody noted it; a scan taken back later must not move a score.
    for (const kata of new Set(grup.flatMap((g) => g.anggota.map((m) => m.hadir))))
        if (kata)
            await c.db
                .update(recTeamMember)
                .set({ hadir: kata })
                .where(
                    and(
                        isNull(recTeamMember.hadir),
                        inArray(
                            recTeamMember.candidateId,
                            grup.flatMap((g) => g.anggota.filter((m) => m.hadir === kata).map((m) => m.id)),
                        ),
                    ),
                );
    return null;
}

interface NilaiTubes {
    hadir: Hadir | null;
    /** Null, like everything below it, until the recap is sent */
    total: number | null;
    p: number | null;
    k: number | null;
    sistem: number | null;
    bonus: number | null;
    /** Who scored the group, and what their sheet alone comes to */
    sheets: { by: string; score: number; editedAt: string | null }[];
    expected: number;
}

/** What the Cutting reads, by candidate: who came at once, the scores once the recap is sent. */
export async function muatNilaiTubes(c: Konteks): Promise<Map<number, NilaiTubes>> {
    const [{ grup, terkirim }, siapa] = await Promise.all([hitung(c), muatSiapa(c)]);
    return new Map(
        grup.flatMap((g) =>
            g.anggota.map(({ id, hadir, p, k, total }): [number, NilaiTubes] => [
                id,
                terkirim
                    ? {
                          ...{
                              hadir,
                              total,
                              p,
                              k,
                              sistem: g.sistem,
                              bonus: g.bonus,
                              expected: g.aturan.penguji,
                          },
                          sheets: g.masuk.flatMap((x) => {
                              const [m, sistem] = [x.isi.m[id], sistemIot(x.isi.g, g.aturan)];
                              // Scored while they were away: that sheet says nothing of their Pemahaman, so it has no sum.
                              if (!hadir || m?.k === undefined || sistem === null) return [];
                              if (hadir === "hadir" && m.p === undefined) return [];
                              const n = { p: m.p ?? 0, k: m.k, hadir };
                              return [
                                  {
                                      by: siapa(x.graderNim).kode,
                                      score: totalAnggota(n, sistem, x.isi.b ?? 0, g.aturan),
                                      editedAt: x.editedAt?.toISOString() ?? null,
                                  },
                              ];
                          }),
                      }
                    : {
                          ...{ hadir, total: null, p: null, k: null, sistem: null, bonus: null },
                          ...{ expected: g.aturan.penguji, sheets: [] },
                      },
            ]),
        ),
    );
}

export const TB_NILAI_GET: Record<string, H> = {
    "tubes-lembar": handleLembar,
    "tubes-rekap": handleRekap,
};
export const TB_NILAI_POST: Record<string, H> = {
    "tubes-lembar-simpan": handleSimpan,
    "tubes-lembar-kirim": handleKirim,
    "tubes-lembar-kosong": handleKosong,
    "tubes-sepakat": handleSepakat,
};
