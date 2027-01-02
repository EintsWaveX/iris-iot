/** How the lab PC itself stands: its disk, its backups and the tunnel. For ZSH's Ringkas and for the alert outside this PC. */
import { readdir, stat, statfs } from "node:fs/promises";
import { join } from "node:path";
import { NAMA_CADANGAN } from "../../../deploy/zsh-job.mjs";

const backupFolder = () => process.env.IRIS_BACKUP_DIR || "/var/lib/iris-backup";
/** The backup runs every night (iris-backup.timer); this is a night and a few hours. */
export const BACKUP_LATE_MS = 30 * 3_600_000;
const DISK_FULL = 0.9;

/** The newest first. */
export async function backups(folder = backupFolder()) {
    const names = await readdir(folder).catch(() => []);
    const all = await Promise.all(
        names
            .filter((n) => NAMA_CADANGAN.test(n))
            .map(async (n) => {
                // The nightly backup removes the oldest one, maybe just now.
                const s = await stat(join(folder, n)).catch(() => null);
                return s && { nama: n, ukuran: s.size, pada: s.mtimeMs };
            }),
    );
    return all.filter((x) => x !== null).sort((a, b) => b.pada - a.pada);
}

/** The disk the site runs on; `sisa` is what it may still fill. */
export async function disk() {
    const d = await statfs("/");
    return { sisa: d.bavail * d.bsize, total: d.blocks * d.bsize };
}

/**
 * How many connections the tunnel holds (four when all is well), or null when cloudflared's numbers cannot be read. It
 * takes the first free port of these five (Cloudflare's docs, "Tunnel metrics").
 */
export async function tunnelConnections(get: typeof fetch = fetch): Promise<number | null> {
    for (const port of [20241, 20242, 20243, 20244, 20245]) {
        const text = await get(`http://127.0.0.1:${port}/metrics`, { signal: AbortSignal.timeout(800) }).then(
            (r) => r.text(),
            () => "",
        );
        const n = /^cloudflared_tunnel_ha_connections (\d+)/m.exec(text);
        if (n) return Number(n[1]);
    }
    return null;
}

/** For `/api/sehat?jaga=1`, which anybody may read: yes or no, without the PC's numbers. */
export async function guards(folder?: string) {
    const [last] = await backups(folder);
    const d = await disk();
    return { cadangan: !!last && Date.now() - last.pada < BACKUP_LATE_MS, disk: d.sisa / d.total > 1 - DISK_FULL };
}
