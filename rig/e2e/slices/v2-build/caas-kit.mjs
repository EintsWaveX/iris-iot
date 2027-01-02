// What the recruitment suites share: CaAs in the LIVE edition (the rig has only the practice one filled), made and signed in through the API.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { request } from "node:http";
import { BASE, INSTANCE } from "../../lib.mjs";
import { sleep, sql, start } from "./kit.mjs";

export const EDISI = 1;
/** One request with a cookie of its own; answers { s: status, ...body, cookie }. */
export const api = async (aksi, body, cookie = "", h = {}) => {
  const r = await fetch(`${BASE}/api/recruitment/${aksi}`, { method: body ? "POST" : "GET", headers: { origin: BASE, cookie, ...(body && { "content-type": "application/json" }), ...h }, body: body && JSON.stringify(body) });
  return { s: r.status, ...(await r.json().catch(() => ({}))), cookie: r.headers.get("set-cookie")?.split(";")[0] ?? "" };
};
/** A sign-in from another address of this machine (127.0.0.x): the server believes the socket, not a header. */
export const masukDari = (ip, nim, kode) => new Promise((ok, gagal) => {
  const q = request({ host: "127.0.0.1", port: new URL(BASE).port, path: "/api/recruitment/account-signin", method: "POST", localAddress: ip, headers: { origin: BASE, host: new URL(BASE).host, "content-type": "application/json" } }, (r) => { let t = ""; r.on("data", (d) => (t += d)).on("end", () => ok({ s: r.statusCode, ...JSON.parse(t || "{}") })); });
  q.on("error", gagal).end(JSON.stringify({ nim, kode }));
});
/** An Asisten's own requests: (aksi, body?) => answer. */
export const sebagai = async (role) => {
  const { p, close } = await start(role, "/404-tidak-ada"); const c = (await p.context().cookies()).map((x) => `${x.name}=${x.value}`).join("; "); await close();
  return Object.assign((aksi, body) => api(aksi, body, c), { cookie: c });
};
export const biodata = (prodi = "te") => ({ angkatan: 2025, prodi, kelas: "TT-49-01", phone: "081200000000", lineId: "contoh", mkIot: false, ...(prodi === "te" && { praktikumIot: false }) });
/** A new CaAs, approved unless `status` says otherwise, signed in: { id, nim, kode, ke: (aksi, body?) => answer }. */
export const caasBaru = async (admin, nim, { nama = "Calon Contoh", prodi = "te", status = "approved" } = {}) => {
  const t = await admin("candidate-add", { nim, nama, biodata: biodata(prodi) }); if (t.s !== 200) throw new Error(`candidate-add ${nim}: ${JSON.stringify(t)}`);
  sql(`update rec_candidate set status='${status}' where id=${t.candidate.id}`);
  const m = await api("account-signin", { nim, kode: t.candidate.kode }); if (!m.cookie) throw new Error(`account-signin ${nim}: ${JSON.stringify(m)}`);
  return { ...t.candidate, cookie: m.cookie, ke: (aksi, body) => api(aksi, body, m.cookie) };
};
/** A locked result, announced on 1 December at noon; `dibuka` when the CaAs opened it. */
export const hasil = (id, stage, proposal, dibuka = false) => sql(`insert into rec_stage_result (candidate_id,stage,proposal,locked,reveal_at,opened_at) values (${id},'${stage}','${proposal}',true,'2026-12-01T12:00:00+07',${dibuka ? "'2026-12-01T13:00:00+07'" : "null"})`);
/** A slot of the live edition, hours after 1 December 20.00 (the database runs on the real clock); its id. */
const jamKe = (h) => `timestamptz '2026-12-01T20:00:00+07' + interval '${h} hours'`;
export const slotBaru = (stage, jam, acara = "null", kap = 5) => Number(sql(`insert into rec_slot (edition_id,stage,event_id,room,starts_at,ends_at,capacity) values (${EDISI},'${stage}',${acara},'P3${jam}',${jamKe(jam)},${jamKe(jam + 2)},${kap}) returning id`).split("\n")[0]);
export const duduk = (id, slot, stage) => sql(`insert into rec_slot_assignment (slot_id,candidate_id,stage,via) values (${slot},${id},'${stage}','auto')`);
/** Sends one small PDF through ticket, PUT and document; the last answer. */
export const kirimPdf = async (ke, kind, isi, x = {}, langkah = ["ticket", "document"]) => {
  const b = Buffer.from(`%PDF-1.4\n% ${isi}\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`);
  const t = await ke(langkah[0], { kind, ukuran: b.length, sha256: createHash("sha256").update(b).digest("hex"), halaman: 1, ...x }); if (!t.url) return t;
  const put = await fetch(new URL(t.url, BASE), { method: "PUT", headers: { "content-type": "application/pdf", origin: BASE }, body: b }); if (!put.ok) return { s: put.status, kode: `put ${await put.text()}` };
  return ke(langkah[1], { kind, tiket: t.tiket, ...x });
};
/** Runs `q` in a transaction that stays open two seconds, and `f` meanwhile: what a request does when somebody else is just ahead of it. */
export const sementara = async (q, f) => {
  const jalan = new Promise((r) => execFile("../../rig/rig", ["-i", String(INSTANCE), "psql", "-c", "begin", "-c", q, "-c", "select pg_sleep(2)", "-c", "commit"], r)); await sleep(900);
  const x = await f(); await jalan; return x;
};
