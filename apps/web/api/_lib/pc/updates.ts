/**
 * The website's own updates: what runs, what is newer, and the request the PC's job picks up. Two doors use it, the
 * Server page (api/upgrade/[aksi].ts, the Pencipta) and ZSH; each checks who may, and writes its own audit row.
 *
 * The web process is sandboxed and cannot run git, npm or sudo, so this only writes a request file into UPGRADE_DIR.
 * iris-upgrade.path sees it and starts iris-upgrade.service, which runs deploy/upgrade-job.mjs outside the sandbox and
 * writes the status back (see deploy/upgrade-lib.mjs and DEPLOY.md section 7). A deploy is refused while an exam room or
 * a practicum session is running: the build uses the PC hard for a few minutes. A rollback is never refused for that
 * reason, because that is when it is needed.
 */
import { access, constants, readFile, rename, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { join } from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../../src/lib/db.js";
import { recExamRoom } from "../../../src/lib/schema.js";
import { currentSesi } from "../../../src/lib/session/sessions.js";
import {
    UPGRADE_DIR,
    bacaRilis,
    ekor,
    pilihRollback,
    samaSha,
    type UpgradeAction,
} from "../../../deploy/upgrade-lib.mjs";

const dir = () => process.env.UPGRADE_DIR || UPGRADE_DIR;
/** A job that said "running" this long ago and never finished died with the machine, not still working */
const MACET_MS = 30 * 60_000;

const bacaJson = async (nama: string): Promise<unknown> => {
    try {
        return JSON.parse(await readFile(join(dir(), nama), "utf8"));
    } catch {
        return null;
    }
};

/** Whether the folder the job and the page share exists and this process may write in it */
async function terpasang(): Promise<boolean> {
    try {
        await access(dir(), constants.W_OK);
        return true;
    } catch {
        return false;
    }
}

async function adaPermintaan(): Promise<boolean> {
    try {
        await access(join(dir(), "request.json"), constants.F_OK);
        return true;
    } catch {
        return false;
    }
}

/** Exam rooms that are in use (not practice ones, not set up or finished) */
async function ruangUjianJalan(): Promise<number> {
    const rows = await getDb()
        .select({ n: sql<number>`count(*)::int` })
        .from(recExamRoom)
        .where(
            and(
                eq(recExamRoom.rehearsal, false),
                inArray(sql`${recExamRoom.state}->>'stage'`, ["prep", "parts", "spin"]),
            ),
        );
    return rows[0]?.n ?? 0;
}

export async function keadaanPembaruan() {
    const pasang = await terpasang();
    const build = process.env.IRIS_BUILD_SHA ?? null;
    const st = (await bacaJson("status.json")) as {
        state?: string;
        startedAt?: number;
    } | null;
    const jalan = !!st && st.state === "running" && Date.now() - (st.startedAt ?? 0) < MACET_MS;
    const [antre, ujian, sesi, log] = await Promise.all([
        adaPermintaan(),
        ruangUjianJalan(),
        currentSesi().then((x) => !!x),
        readFile(join(dir(), "log.txt"), "utf8").catch(() => ""),
    ]);
    return {
        enabled: pasang,
        host: hostname(),
        build,
        busy: jalan || antre,
        status: st,
        latest: await bacaJson("latest.json"),
        rollback: pilihRollback(bacaRilis(await bacaJson("releases.json")), build),
        log: ekor(log),
        examLive: ujian > 0,
        sessionLive: sesi,
    };
}

const tolak = (kode: string, status: number, extra = {}) => ({ ok: false, kode, status, ...extra }) as const;

/** Leaves the request for the job, or says why not (with the HTTP status that goes with it). */
export async function mintaPembaruan(action: UpgradeAction, mauRef: unknown, by: string) {
    if (!(await terpasang())) return tolak("belum_terpasang", 503);
    const st = (await bacaJson("status.json")) as { state?: string; startedAt?: number } | null;
    if ((await adaPermintaan()) || (st?.state === "running" && Date.now() - (st.startedAt ?? 0) < MACET_MS))
        return tolak("sedang_jalan", 409);

    let ref: string | undefined;
    if (action === "rollback") {
        ref = typeof mauRef === "string" ? mauRef : undefined;
        const boleh = pilihRollback(bacaRilis(await bacaJson("releases.json")), process.env.IRIS_BUILD_SHA ?? null);
        if (!ref || !boleh.some((r) => samaSha(r.sha, ref)))
            return tolak("bukan_tujuan_rollback", 400, { field: "ref" });
    }
    if (action === "deploy") {
        if ((await ruangUjianJalan()) > 0) return tolak("sedang_ujian", 409);
        if (await currentSesi()) return tolak("sedang_sesi", 409);
    }

    const id = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const isi = JSON.stringify({ id, action, ...(ref ? { ref } : {}), by, at: Date.now() });
    // Under another name first and renamed, so the path unit never starts on half a file
    const tmp = join(dir(), "request.json.tmp");
    await writeFile(tmp, isi);
    await rename(tmp, join(dir(), "request.json"));
    return { ok: true, id, ref: ref ?? null } as const;
}
