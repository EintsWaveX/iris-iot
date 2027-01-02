/**
 * The extra groups a Module 4 Beacon build carries, worked out on the server only: the
 * layout setting, the running session's group count and the PC's board keys. Nothing here comes from
 * the request, so nobody can ask for another group's key.
 */
import { sesiModul4 } from "../../../src/lib/session/sessions.js";
import { syncWordFor } from "../../../src/lib/module/group-identity.js";
import { kelompokTambahan, slotBentrok } from "../../../src/lib/hunt/shared-beacon.js";
import { bacaBeaconHunt } from "../../../src/lib/hunt/beacon-setting.js";
import { kunciPapanSemua } from "./hunt.js";
import type { TambahanBeacon } from "./shared-beacon.js";

type HasilTambahan =
    { ok: true; tambahan: TambahanBeacon[] } | { ok: false; kode: "beacon_kunci_belum_ada" | "beacon_slot_bentrok" };

/**
 * No extras without a running Module 4 session (practice, or nothing open), and none when the layout
 * gives the group its own Beacon. Refuses when a served group has no key yet (one wrong key on the
 * shared connection would drop every group on that Beacon) or two served groups share a TDMA slot.
 */
export async function tambahanBeacon(grup: number): Promise<HasilTambahan> {
    // The Module 4 session, whichever other sessions run too (src/lib/session/parallel.ts).
    const running = await sesiModul4();
    if (!running) return { ok: true, tambahan: [] };
    // The layout works on the session's own numbers from 1 (its groups may be stored after another
    // session's, src/lib/session/parallel.ts); the served groups go back to their stored numbers.
    const dari = running.kelompokDari;
    const lain = kelompokTambahan(grup - dari, running.jumlahKelompok, await bacaBeaconHunt()).map((g) => g + dari);
    if (lain.length === 0) return { ok: true, tambahan: [] };
    if (slotBentrok([grup, ...lain])) return { ok: false, kode: "beacon_slot_bentrok" };
    const kunci = await kunciPapanSemua(running.id);
    const tambahan: TambahanBeacon[] = [];
    for (const g of lain) {
        const k = kunci[String(g)];
        let sync: string;
        try {
            sync = syncWordFor(4, g);
        } catch {
            return { ok: false, kode: "beacon_kunci_belum_ada" };
        }
        if (!k) return { ok: false, kode: "beacon_kunci_belum_ada" };
        tambahan.push({ grup: g, sync, kunci: k });
    }
    return { ok: true, tambahan };
}
