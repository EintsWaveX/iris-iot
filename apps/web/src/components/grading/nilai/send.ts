/** Kirim Nilai and Kirim Ulang ke SeeLabs with what they say, for the score table and a group's page. */
import { pageLang, postJson } from "../../../lib/app";
import { BC } from "../../console/seelabs/bacaStrings";
import { RB } from "../../console/seelabs/robotStrings";
import type { Strings } from "../../console/strings";
import type { NilaiLive } from "../../console/data";

/** Sends a complete group's scores; says whether SeeLabs follows by robot or by hand, or why nothing was sent. */
export async function sendGroup(t: Strings, nilai: NilaiLive, kelompokId: number, kurang: number) {
    const r = await nilai.kirim(kelompokId);
    const rb = RB[pageLang()];
    if (r.r === "ok") {
        const alasan = r.seelabs?.alasan;
        window.Toast?.show(
            r.seelabs?.antre
                ? rb.sentFollows
                : alasan && alasan !== "robot_mati" && alasan !== "sesi_tot" && alasan !== "sudah_tersimpan"
                  ? `${rb.sentHand} ${rb.why[alasan] ?? ""}`.trim()
                  : t.kirimOk,
            "ok",
        );
    } else if (r.r === "incomplete") window.Toast?.show(t.kirimLeft(r.kurang ?? kurang), "danger");
    else if (r.r === "akun") window.Toast?.show(`${rb.notSent} ${rb.why[r.alasan ?? ""] ?? ""}`.trim(), "danger");
    else if (r.r === "owner") window.Toast?.show(t.kirimOwner, "danger");
    else window.Toast?.show(t.fail, "danger");
}

/** Queues the group's IRIS scores to SeeLabs again (after they changed there or went missing). */
export async function resendSeelabs(sesiId: number, nomor: number) {
    const b = BC[pageLang()];
    const r = await postJson<{ ok: boolean; antre?: boolean }>("/api/session/robot", {
        aksi: "kirim_ulang",
        sesiId,
        kelompok: nomor,
    }).catch(() => ({ ok: false, antre: false }));
    const ok = r.ok && r.antre !== false;
    window.Toast?.show(ok ? b.kirimUlangOk : b.gagal, ok ? "ok" : "danger");
}
