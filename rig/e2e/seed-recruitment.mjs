#!/usr/bin/env node
/**
 * Fills the Recruitment PRACTICE edition (Mode Latihan, fake candidates) with working data through the real API,
 * so every staff screen has something to show: interview slots in three rooms, candidates placed, a crew of
 * examiners and PJs, interview sheets in every state (both examiners sent, one sent, draft), and a rehearsal exam
 * room (Gladi) with 12 seats whose first part is started. Candidate answers are NOT simulated (Penilaian of the written
 * test stays empty): that needs 12 candidate sessions.
 *
 *   node rig/e2e/seed-recruitment.mjs [interview|exam|all]      (run through: rig/rig seed-recruitment [phase]; default all)
 *
 * Idempotent: slots and crew are created only when the stage has no slots yet; sheets are topped up.
 * Local rig only. Needs the server's clock endpoint (rig preload, port RIG_CLOCK_PORT, default 8791).
 */
import { request } from "playwright-core";

const BASE = process.env.RIG_BASE ?? `http://localhost:${8787 + 10 * Number(process.env.RIG_INSTANCE ?? 0)}`;
const H = { origin: BASE, "content-type": "application/json" };
const STAGE = "wawancara";
if (!/^http:\/\/localhost(:\d+)?$/.test(BASE)) throw new Error("local rig only");

async function who(nim) {
  const c = await request.newContext();
  const r = await c.post(`${BASE}/api/auth/assistant`, { headers: H, data: { nim, password: `${nim}rig` } });
  if (!(await r.json()).ok) throw new Error(`sign-in failed for ${nim}`);
  await c.post(`${BASE}/api/recruitment/latihan-masuk`, { headers: H, data: { as: "asisten" } });
  return {
    post: async (p, d) => {
      const x = await c.post(BASE + p, { headers: H, data: d });
      return { s: x.status(), j: await x.json().catch(() => null) };
    },
    get: async (p) => {
      const x = await c.get(BASE + p, { headers: { origin: BASE } });
      return { s: x.status(), j: await x.json().catch(() => null) };
    },
    close: () => c.dispose(),
  };
}

const clock = await (await fetch(`http://127.0.0.1:${process.env.RIG_CLOCK_PORT ?? 8791 + 10 * Number(process.env.RIG_INSTANCE ?? 0)}/jam`, { method: "POST", body: "{}" })).json();
const now = new Date(clock.now);
const iso = (m) => new Date(now.getTime() + m * 60000).toISOString();

const phase = process.argv[2] ?? "all";
const adm = await who("999000000001");
if (phase === "exam") await exam(adm);
else {
let crew = (await adm.get(`/api/recruitment/iv-crew?stage=${STAGE}`)).j;
if (!crew.slots.length) {
  const ids = [];
  for (const room of ["R1", "R2", "R3"]) {
    const r = await adm.post("/api/recruitment/slot-set", { op: "create", stage: STAGE, room, startsAt: iso(-30), endsAt: iso(150), capacity: 4 });
    if (!r.j?.ok) throw new Error(`slot ${room}: ${JSON.stringify(r)}`);
    ids.push(r.j.slot.id);
  }
  const fill = await adm.post("/api/recruitment/slot-autofill", { stage: STAGE });
  console.log("slots", ids, "autofill", JSON.stringify(fill.j));
  const set = async (role, nims) => {
    const r = await adm.post("/api/recruitment/iv-crew-set", { stage: STAGE, slotIds: ids, role, nims });
    if (!r.j?.ok) throw new Error(`crew ${role}: ${JSON.stringify(r)}`);
  };
  await set("penguji", ["999000000027", "999000000028", "999000000029", "999000000022"]);
  await set("pj_luar", ["999000000024"]);
  await set("pj_dalam", ["999000000025", "999000000023"]);
  crew = (await adm.get(`/api/recruitment/iv-crew?stage=${STAGE}`)).j;
}
console.log("crew: slots", crew.slots.length, "booths", crew.slots.reduce((n, s) => n + s.booths.length, 0));

// Sheets. Only booths 0 and 1 have an examiner pair (4 examiners, 2 per booth). Booth 0: both examiners send.
// Booth 1: the first examiner sends, the second leaves a draft. Other booths have no examiners yet.
const examiners = ["999000000027", "999000000028", "999000000029", "999000000022"];
const text = (n) => ["Jelas dan terstruktur.", "Cukup baik, perlu contoh lebih konkret.", "Antusias, jawaban singkat.", "Konsisten dengan berkas."][n % 4];
let sent = 0, drafts = 0;
for (const nim of examiners) {
  const ex = await who(nim);
  const mine = (await ex.get(`/api/recruitment/iv-mine?stage=${STAGE}`)).j;
  for (const slot of mine.slots ?? []) {
    for (const b of slot.booths ?? []) {
      if (!b.mine || !b.candidate) continue;
      if (b.mineSent) continue;
      const iAmFirst = b.pair?.[0] === mine.me.kode;
      const state = b.index === 0 ? 0 : iAmFirst ? 0 : 2; // 0 = send, 2 = leave a draft
      const sheet = (await ex.get(`/api/recruitment/iv-sheet?id=${b.candidate.id}&stage=${STAGE}`)).j;
      if (!sheet?.ok || sheet.locked) continue;
      const params = sheet.template.params;
      const levels = {};
      params.forEach((p, i) => (levels[p.key] = Math.min(p.max ?? 5, Math.max(p.min ?? 1, 2 + ((b.candidate.id + i + (iAmFirst ? 0 : 1)) % 4)))));
      const answers = {};
      sheet.template.questions.slice(0, 6).forEach((q, i) => (answers[q.id] = text(b.candidate.id + i)));
      const concl = {};
      params.forEach((p, i) => (concl[p.key] = text(b.candidate.id + i + 1)));
      const save = await ex.post("/api/recruitment/iv-sheet-save", { id: b.candidate.id, stage: STAGE, shared: { answers, concl, other: "Data contoh untuk rig." }, levels });
      if (!save.j?.ok) {
        console.log("save refused", nim, b.candidate.id, JSON.stringify(save.j));
        continue;
      }
      if (state === 2) {
        drafts++;
        continue;
      }
      const send = await ex.post("/api/recruitment/iv-sheet-send", { id: b.candidate.id, stage: STAGE });
      if (send.j?.ok) sent++;
      else console.log("send refused", nim, b.candidate.id, JSON.stringify(send.j));
    }
  }
  await ex.close();
}
console.log(`sheets: ${sent} sent, ${drafts} drafts`);
if (phase === "all") await exam(adm);
}
await adm.close();

async function exam(adm) {
  const rooms = (await adm.get("/api/recruitment/rooms")).j;
  let id = rooms.rooms?.find((r) => r.title === "Contoh Ruang Tes")?.id;
  if (!id) {
    await adm.post("/api/recruitment/bank-seed", {});
    const peserta = ["999000000001", "999000000002", "999000000003", "999000000004", "999000000011", "999000000012", "999000000013", "999000000014", "999000000015", "999000000016", "999000000021", "999000000022"];
    const r = await adm.post("/api/recruitment/room-setup", { rehearsal: true, title: "Contoh Ruang Tes", pengawas: ["999000000023", "999000000024"], peserta });
    if (!r.j?.ok) throw new Error(`room-setup: ${JSON.stringify(r)}`);
    id = r.j.room.id;
  }
  const state = async () => (await adm.get(`/api/recruitment/room?id=${id}`)).j;
  let st = await state();
  if (!st.master) await adm.post("/api/recruitment/room-master", { id, act: "claim" });
  // setup -> open (prep) -> start (first part); each action carries the room's current sequence number.
  for (const act of ["open", "start"]) {
    st = await state();
    if ((act === "open" && st.state.stage !== "setup") || (act === "start" && st.state.stage !== "prep")) continue;
    const r = await adm.post("/api/recruitment/room-act", { id, act, seq: st.state.seq });
    console.log("room", id, act, r.j?.ok ? "ok" : JSON.stringify(r.j));
  }
  console.log("exam room", id, "stage", (await state()).state.stage);
}
