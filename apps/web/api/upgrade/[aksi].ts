/**
 * The "Self-host upgrade" button (10 Nov 2026): deploy the newest main, or roll back, from the Server
 * page, without opening SSH on the lab PC. The Pencipta only; ZSH has the same card behind its own locks.
 *
 * GET  /api/upgrade/status      the build that runs, what main has on top of it, the job's status and
 *                               log, and the builds a rollback may go to
 * POST /api/upgrade/check       { }        fetch GitHub and list what is new
 * POST /api/upgrade/deploy      { }        build and switch to origin/main; a build that does not come
 *                                          up is replaced by the previous one by itself
 * POST /api/upgrade/rollback    { ref }    switch back to an earlier build, only one that ran through
 *                                          this button and still has it
 */
import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import { jsonBody, noStore, requireMethod } from "../_lib/http.js";
import { denganGalat } from "../_lib/galat.js";
import { muatOrang } from "../_lib/hak.js";
import { keadaanPembaruan, mintaPembaruan } from "../_lib/pembaruan.js";
import { requireRole } from "../_lib/session.js";
import { writeAudit } from "../../src/lib/auth.js";
import { isPencipta } from "../../src/lib/hak.js";
import { bolehDuduk } from "../../src/lib/recruitment/rights.js";

const tolak = (res: ApiResponse, kode: string, status: number, extra = {}) =>
  void res.status(status).json({ ok: false, kode, ...extra });

async function pencipta(req: ApiRequest, res: ApiResponse): Promise<string | null> {
  const s = requireRole(req, res, "asisten");
  if (!s) return null;
  const o = await muatOrang(s.nim);
  if (!o || !bolehDuduk(o.status) || !isPencipta(o)) {
    tolak(res, "tanpa_hak", 403, { hak: "web_upgrade" });
    return null;
  }
  return s.nim;
}

export default denganGalat("upgrade", async (req, res) => {
  noStore(res);
  const aksi = req.query.aksi;
  if (aksi === "status") {
    if (!requireMethod(req, res, "GET")) return;
    if (!(await pencipta(req, res))) return;
    return void res.status(200).json({ ok: true, ...(await keadaanPembaruan()) });
  }
  if (aksi === "check" || aksi === "deploy" || aksi === "rollback") {
    if (!requireMethod(req, res, "POST")) return;
    const nim = await pencipta(req, res);
    if (!nim) return;
    const r = await mintaPembaruan(aksi, jsonBody(req).ref, nim);
    if (!r.ok) {
      const { ok: _, kode, status, ...lain } = r;
      return tolak(res, kode, status, lain);
    }
    await writeAudit(nim, "web_upgrade", { action: aksi, ref: r.ref, id: r.id });
    return void res.status(200).json({ ok: true, id: r.id });
  }
  return tolak(res, "aksi_tidak_dikenal", 404);
});
