# Parallel Sessions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Several practicum sessions (jadwal slots and Praktikum Susulan alike), each with its own module and its own roster of N groups of any size, run at the same time in v1 (`apps/web`); every session numbers its groups from 1 and shows each group's SeeLabs KLP.

**Architecture:** Every session keeps exactly one module. The rule "one running session" becomes "any number of reguler/susulan sessions, at most one of them Module 4, and never alongside a TOT". A parallel session appends its groups to the shared live roster after the groups already running (`sesi.kelompok_dari` is the offset), so the stored `kelompok.nomor` never collides; people only ever see the session's own number, `nomor − kelompok_dari` (1, 2, 3 …), with the group's KLP badge. `currentSesi()` keeps its name and its 37 callers. Inside a request it returns *the asker's* session, read from a per-request `AsyncLocalStorage` context (praktikan cookie `sesiId`, then the Konsol's `X-Sesi` header, then the Asisten's `sesi_asisten` row, then the newest). Group lists are filtered to the session's own range only while parallel sessions exist, so a lone session behaves exactly as today.

**Tech Stack:** TypeScript, Node `server/app.ts`, Drizzle + PostgreSQL (migrations applied by hand, `apps/web/MIGRATIONS.md`), React islands, vitest, Playwright on the rig.

**Spec:** Section 0 below (decided in the 2026-12-15 session with the owner, who approved Approach A and confirmed the AGENTS.md exception for this feature).

---

## 0. Spec (decisions)

1. **Who can run in parallel** (owner, 2026-12-15: jadwal-based sessions too, not only susulan). A new session runs alongside the running ones when it is `reguler` or `susulan`, every running one is `reguler` or `susulan`, and the result would hold at most one Module 4 session (one hunt, one beacon set, one scoreboard). A TOT start, or a start that would make a second Module 4, ends every running session as today (`mulai-sesi.ts:179-187`). The lab clock's automatic slot start (`jam-lab.ts`) follows the same rule, so a susulan still running at 09:30 is no longer cut off by slot 2.
2. **Group numbers: stored global, shown local.** Stored: the new session's groups are `kelompok.nomor` `kelompok_dari + 1 … kelompok_dari + jumlahKelompok`, `kelompok_dari` = the largest `kelompok_dari + jumlah_kelompok` among running sessions (0 when none). Shown: everywhere a person reads a group number of a session, it is `nomorTampil = nomor − kelompok_dari`, so susulan A shows Kelompok 1-3 and susulan B shows Kelompok 1-2. APIs keep sending the stored number (requests and answers stay unambiguous); the client turns it into the shown one with the session's `kelompokDari`, which every session payload carries.
3. **KLP badge.** Next to every shown group number, a badge with the group's SeeLabs KLP: the distinct KLPs of its members, each from the member's own weekly slot roster (`roster_slot` → `roster_kelompok.klp_seelabs`, the lookup `seelabs.ts:191-211` already does). One KLP: `KLP 12`. Members from several KLPs (common in a susulan): `KLP 12 · 15`. None known: no badge. A small note once per list explains it: id `"KLP = kelompok praktikan di SeeLabs."` (en/zh copies). `kelompok.klp_seelabs` is not written for susulan groups (SeeLabs export reads it).
4. **A NIM in two running sessions** is refused at start with `kode: "nim_bentrok"` and the NIM list in `extra.nim`. For an automatic slot start the conflict is logged as a session event and the NIM stays in the session that already runs.
5. **Changing the group count** of a running session while another runs is refused with `kode: "kelompok_bentrok"` if its new stored range would overlap another running session's range.
6. **Ending one parallel session** (Akhiri, or the lazy cap in `muatSesiBerjalan`) sets `kelompok.aktif = false` for its range when other sessions are still running, so the survivors' lists stay clean.
7. **Which session a request means**, when 2 or more run (`pilihSesi`, Task 2):
   a. a praktikan cookie whose `sesiId` is running → that one;
   b. an Asisten request with header `X-Sesi: <id>` (or query `_sesi=<id>` for sockets/streams) naming a running session → that one;
   c. an Asisten in `sesi_asisten` of a running session (the slot's pairing prefill puts them there) → the newest such;
   d. otherwise the newest running (today's behaviour).
   With 0 or 1 running, the result is exactly today's.
8. **Sign-in.** A praktikan signing in (no cookie yet) is matched to the running session whose range holds their group; that session's own 4-digit code (`kodeMasukSesi`) is the one checked.
9. **Konsol.** When 2 or more sessions run, the session bar shows a switcher (one chip per running session: "Modul N · HH:MM · k kelompok"). Pengelola/Admin also get "Sesi lain", which opens Beranda while sessions run. The choice is kept in `sessionStorage` key `iris_sesi_pilihan` and sent as `X-Sesi`.
10. **Unchanged on purpose:** grading, pay, SeeLabs, reports and journals already key on `sesi_id` (`nilai_sesi_nim_komponen`, `sesi_anggota`); they only gain the shown number (Spec 2) where they print a group.
11. **v2.** The v2 mockups (`docs/design/v2/`) get the switcher, the per-session numbering and the KLP badge, drawn from the rig captures of the built v1 (live-first rule).

## Global Constraints

- Work on a new branch `feat/sesi-paralel` in a worktree from `origin/main`, never on `design/v2-mockups` (it carries uncommitted v2 work). `main` is protected: branch + PR with the 2 required checks.
- UI strings are Indonesian, plus English and Mandarin copies in the same `*Strings.ts` files. Code comments and docs in English.
- Migration is generated with `npm run db:generate`, read, tested on the rig, and applied by hand per `apps/web/MIGRATIONS.md`. Never against production from this work.
- Rig only: own instance `rig/rig -i N up --from=rich` after claiming N on `docs/maintainers/COLLAB/BOARD.md` and checking `free -m` (> 2000 MB available). Never instance 0.
- `npm run check`, `npm run lint`, `npm test` in `apps/web` pass before the PR.
- Engineering standard: `docs/maintainers/ENGINEERING-STANDARD.md` (simplest complete change, reuse first).

## Review Focus

1. **A lone session must not change at all.** Every filter is `null`/no-op when `perluSaring` is false. Test: `pilihSesi` and `saringNomor` with one running session return today's answers (Task 2, Task 4).
2. **Stale cookie after a parallel start.** A praktikan of session A must not get `sesi_berganti` because session B started. Test in Task 3: `requireCurrentPraktikanSesi` passes when the cookie's `sesiId` is any running session.
3. **A board sends its group number.** Board telemetry (`api/agent/index.ts:237`) tags readings with the newest session. With two sessions, readings of group 5 must land on the session owning group 5. Test in Task 6 (`sesiUntukNomor`). Verify on the rig whether a board's group number comes from the live roster; if a board is flashed with a fixed kit number, record it as a finding, do not guess.
4. **The anonymous banner** (`/api/session/now` before sign-in) shows the newest session's module. Acceptable; the sign-in lands correctly (decision 7). Check it on the rig and note it.
5. **A number shown raw.** Any screen that prints `nomor` without `nomorTampil` shows "Kelompok 4" in a session that should say 1. Task 5 greps every render of a group number; the rig run in Task 9 screenshots every Konsol tab, the praktikan pages and the projector with two sessions running.
6. **Cap expiry of one of two sessions** closes only that one and frees its range (Spec 6). Test in Task 2 and on the rig.
7. **Module 4 code that asked "is Module 4 running?" through `currentSesi()`** (`jaringan-api.ts`, `beacon-api.ts`, `beacon-tambahan.ts`, `perburuan-api.ts`, `perburuan-sesi.ts`, `lab.ts`) would get the newest session, maybe a Module 2. Task 7 gives them `sesiModul4()`.

---

### Task 1: Schema column and the pure rules

**Files:**
- Modify: `apps/web/src/lib/schema.ts` (table `sesi`, after `jumlahKelompok` at line 270)
- Create: `apps/web/drizzle/0074_sesi_kelompok_dari.sql` (generated)
- Create: `apps/web/src/lib/sesi-paralel.ts`
- Test: `apps/web/src/lib/__tests__/sesi-paralel.test.ts`

**Interfaces:**
- Produces:
  - column `sesi.kelompokDari: integer("kelompok_dari").notNull().default(0)`
  - `type SesiRingkas = { id: number; jenis: "reguler" | "susulan" | "tot"; modul: number; kelompokDari: number; jumlahKelompok: number }`
  - `bolehParalel(baru: { jenis: string; modul: number }, berjalan: SesiRingkas[]): boolean` (Spec 1)
  - `nomorTampil(nomor: number, s: { kelompokDari: number }): number`
  - `kelompokDariBaru(berjalan: SesiRingkas[]): number`
  - `rentangKelompok(s: { kelompokDari: number; jumlahKelompok: number }): { dari: number; sampai: number }` (inclusive)
  - `perluSaring(s: { kelompokDari: number }, jumlahBerjalan: number): boolean` = `s.kelompokDari > 0 || jumlahBerjalan > 1`
  - `bentrokRentang(s: SesiRingkas, jumlahBaru: number, lain: SesiRingkas[]): boolean`

- [ ] **Step 1: Write the failing tests**

```ts
const s = (id: number, jenis: any, modul: number, dari: number, jml: number) =>
  ({ id, jenis, modul, kelompokDari: dari, jumlahKelompok: jml });
it("parallel for reguler and susulan, one Module 4 at most, never with TOT", () => {
  expect(bolehParalel({ jenis: "susulan", modul: 3 }, [s(1, "susulan", 2, 0, 3)])).toBe(true);
  expect(bolehParalel({ jenis: "reguler", modul: 2 }, [s(1, "susulan", 2, 0, 3)])).toBe(true);
  expect(bolehParalel({ jenis: "susulan", modul: 4 }, [s(1, "reguler", 2, 0, 3)])).toBe(true);
  expect(bolehParalel({ jenis: "reguler", modul: 4 }, [s(1, "susulan", 4, 0, 3)])).toBe(false);
  expect(bolehParalel({ jenis: "tot", modul: 2 }, [s(1, "susulan", 2, 0, 3)])).toBe(false);
  expect(bolehParalel({ jenis: "susulan", modul: 2 }, [s(1, "tot", 2, 0, 3)])).toBe(false);
  expect(bolehParalel({ jenis: "susulan", modul: 2 }, [])).toBe(false);
});
it("shown number restarts at 1 per session", () => {
  expect(nomorTampil(4, { kelompokDari: 3 })).toBe(1);
  expect(nomorTampil(2, { kelompokDari: 0 })).toBe(2);
});
it("offset is past every running range", () => {
  expect(kelompokDariBaru([])).toBe(0);
  expect(kelompokDariBaru([s(1, "susulan", 2, 0, 3), s(2, "susulan", 3, 3, 2)])).toBe(5);
});
it("range is inclusive", () => {
  expect(rentangKelompok({ kelompokDari: 3, jumlahKelompok: 2 })).toEqual({ dari: 4, sampai: 5 });
});
it("a lone session from offset 0 is never filtered", () => {
  expect(perluSaring({ kelompokDari: 0 }, 1)).toBe(false);
  expect(perluSaring({ kelompokDari: 3 }, 1)).toBe(true);
  expect(perluSaring({ kelompokDari: 0 }, 2)).toBe(true);
});
it("growing into a neighbour's range is a clash", () => {
  const a = s(1, "susulan", 2, 0, 3), b = s(2, "susulan", 3, 3, 2);
  expect(bentrokRentang(a, 4, [b])).toBe(true);
  expect(bentrokRentang(a, 2, [b])).toBe(false);
  expect(bentrokRentang(b, 3, [a])).toBe(false);
});
```

- [ ] **Step 2: Run, expect FAIL** — `cd apps/web && npx vitest run src/lib/__tests__/sesi-paralel.test.ts` → "Cannot find module".
- [ ] **Step 3: Implement** the six functions in `src/lib/sesi-paralel.ts` (module header comment: Spec 1 and 2 in two sentences). Add the column to `schema.ts` with a one-line comment ("groups of a parallel susulan start after this number; 0 for every other session").
- [ ] **Step 4: Generate the migration** — `npm run db:generate`; the file must contain exactly `ALTER TABLE "sesi" ADD COLUMN "kelompok_dari" integer DEFAULT 0 NOT NULL;`. Rename it to `0074_sesi_kelompok_dari.sql` if Drizzle chose another tag (and the journal entry with it).
- [ ] **Step 5: Run tests, expect PASS**, plus `npm run check:api`.
- [ ] **Step 6: Commit** `web: sesi.kelompok_dari and the parallel session rules`.

### Task 2: Running-session list, request context and `pilihSesi`

**Files:**
- Modify: `apps/web/src/lib/sesi.ts` (`currentSesi`, `cacheSesiBerjalan`, `muatSesiBerjalan` at lines 56-101)
- Modify: `apps/web/src/lib/sesi-paralel.ts`
- Modify: `apps/web/server/app.ts` (around `await handler(r, s)` at line 207)
- Modify: `apps/web/api/_lib/session.ts` (export used by the server wrapper only if needed)
- Test: `apps/web/src/lib/__tests__/sesi-paralel.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `interface KonteksSesi { siapa: () => { role: "asisten" | "praktikan"; nim: string; sesiId?: number | null } | null; diminta: number | null }`
  - `dalamKonteksSesi<T>(k: KonteksSesi, fn: () => T): T` and `konteksSesi(): KonteksSesi | undefined` (an `AsyncLocalStorage`, same shape as `src/lib/lingkup-query.ts`)
  - `pilihSesi<T extends { id: number }>(berjalan: T[] /* newest first */, siapa: ReturnType<KonteksSesi["siapa"]>, diminta: number | null, asistenDi: Map<number, Set<string>>): T | null` (rules 6a-6d)
  - `sesiBerjalanSemua(): Promise<SesiRow[]>` newest first, each past its cap closed (and, per Spec 5, its range deactivated when others remain)
  - `currentSesi()` keeps its signature `Promise<SesiRow | null>`; it returns `pilihSesi(await sesiBerjalanSemua(), konteks...)`

- [ ] **Step 1: Write the failing tests** for `pilihSesi`:

```ts
const A = { id: 10 }, B = { id: 11 }; // newest first: [B, A]
const kosong = new Map<number, Set<string>>();
it("one running: always it, whoever asks", () => {
  expect(pilihSesi([A], { role: "praktikan", nim: "x", sesiId: 99 }, 77, kosong)).toBe(A);
});
it("none running: null", () => expect(pilihSesi([], null, null, kosong)).toBeNull());
it("praktikan cookie wins", () => {
  expect(pilihSesi([B, A], { role: "praktikan", nim: "x", sesiId: 10 }, null, kosong)).toBe(A);
});
it("asisten header next, only if running", () => {
  expect(pilihSesi([B, A], { role: "asisten", nim: "a" }, 10, kosong)).toBe(A);
  expect(pilihSesi([B, A], { role: "asisten", nim: "a" }, 99, kosong)).toBe(B);
});
it("praktikan cannot pick by header", () => {
  expect(pilihSesi([B, A], { role: "praktikan", nim: "x", sesiId: null }, 10, kosong)).toBe(B);
});
it("asisten assignment next", () => {
  expect(pilihSesi([B, A], { role: "asisten", nim: "a" }, null, new Map([[10, new Set(["a"])]]))).toBe(A);
});
it("otherwise newest", () => expect(pilihSesi([B, A], null, null, kosong)).toBe(B));
```

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `cacheSesiBerjalan` now caches `{ rows: SesiRow[]; asistenDi: Map<number, Set<string>> }` (one extra query on `sesi_asisten` filtered by the running ids, only when `rows.length > 1`). The cap check loops over every row. `currentSesi()` reads `konteksSesi()`; outside a request (jam-lab, scripts, tests) it gets `siapa = null, diminta = null` → newest.
- [ ] **Step 4: Wire the context** in `server/app.ts`: wrap `await handler(r, s)` in `dalamKonteksSesi({ siapa: () => currentSession(r), diminta: angka(r.headers["x-sesi"] ?? r.query._sesi) }, ...)`. `siapa` is lazy so requests that never ask pay nothing.
- [ ] **Step 5: Run** `npx vitest run src/lib/__tests__/sesi-paralel.test.ts src/lib/__tests__/sesi-sekarang.test.ts api/__tests__/praktikan-sesi-now.test.ts` → PASS (the last two prove the single-session path did not move).
- [ ] **Step 6: Commit** `web: currentSesi answers the asker's session when several run`.

### Task 3: Starting in parallel (by hand and by the lab clock), and the roster merge

**Files:**
- Modify: `apps/web/api/_lib/mulai-sesi.ts` (transaction at lines 178-212; the `tutupPerburuan(demoted…)` call only for sessions actually ended)
- Modify: `apps/web/api/_lib/jam-lab.ts` (line 495-: the automatic start no longer assumes it replaces the running session)
- Modify: `apps/web/api/_lib/roster.ts` (`salinRosterKeSesi`)
- Modify: `apps/web/api/_lib/session.ts` (`requireCurrentPraktikanSesi`, `requirePraktikanBaca`)
- Test: `apps/web/api/__tests__/susulan-paralel.test.ts`

**Interfaces:**
- Consumes: `bolehParalel`, `kelompokDariBaru` (Task 1); `sesiBerjalanSemua` (Task 2).
- Produces: `salinRosterKeSesi(tx, sesiId, sumber, jumlah, dari = 0): Promise<{ disalin: number } | { bentrok: string[] }>`; `mulaiSesi` refusal `kode: "nim_bentrok"`, `extra: { nim: string[] }`; `MulaiHasil.ok` gains `paralel: boolean`.

- [ ] **Step 1: Write the failing tests** (mocked db in the style of `api/__tests__/praktikan-sesi-now.test.ts`):
  - `salinRosterKeSesi` with `dari = 3` writes `kelompok.nomor` 4 and 5, deletes only `anggota` rows outside every running range, does not set `aktif = false` on groups 1-3, and snapshots only groups 4-5 into `sesi_anggota`.
  - a source NIM already in a running range returns `{ bentrok: [nim] }` and writes nothing.
  - `requireCurrentPraktikanSesi` returns the session (not 401) when the cookie's `sesiId` is a running session other than the newest.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** In the transaction: read the running rows; if `bolehParalel(m, running)` skip the demote update, set `kelompokDari = kelompokDariBaru(running)` on the new row, and call `salinRosterKeSesi(..., dari)`; on `bentrok`, throw a sentinel caught outside the transaction that returns `nim_bentrok` (the transaction rolls back). Otherwise behave as today with `dari = 0`. `requireCurrentPraktikanSesi`: replace `session.sesiId !== running.id` with "the cookie's `sesiId` is not among `sesiBerjalanSemua()`". `requirePraktikanBaca`: same.
- [ ] **Step 4: Strings.** Add `nim_bentrok` to the Konsol's start-refusal strings (`homeStrings.ts`, the map `pesan(t, kode)` reads), id/en/zh, e.g. id: `"Ada praktikan yang sudah ada di susulan lain yang sedang berjalan."`.
- [ ] **Step 5: Run tests, expect PASS**; `npm run check:api`.
- [ ] **Step 6: Commit** `web: a session starts alongside the running ones when Spec 1 allows`.

### Task 4: Group lists and number checks follow the session's range

**Files (each one: filter its `kelompok`/`anggota` read by the range when `perluSaring`, and replace `nomor > jumlahKelompok` with the range check):**
- Modify: `apps/web/src/lib/sesi-paralel.ts` — add `saringNomor(s, jumlahBerjalan): { dari: number; sampai: number } | null` (range when `perluSaring`, else null) and `dalamRentang(nomor: number, s): boolean`.
- Modify: `api/session/[aksi].ts` (`handleCurrent` line 524, filters at 725 and 931), `api/_lib/sesi-hadir.ts` (427, 460, 505, 608), `api/_lib/wakil.ts` (49), `api/_lib/berjalan.ts`, `api/_lib/pin.ts`, `api/_lib/aliran.ts`, `api/_lib/jam-lab.ts`, `api/_lib/laporan-data.ts`, `api/_lib/phase8.ts`, `api/_lib/petunjuk.ts`, `api/_lib/lupa-nilai.ts`, `api/_lib/seelabs.ts`, `api/modul/[aksi].ts`, `api/_lib/session.ts`, `api/_lib/tangkapan.ts`, `src/lib/sesi.ts` (`resolvePraktikan`).
- Skip (state why in the PR): `api/_lib/tot.ts` (TOT is never parallel), `api/_lib/roster.ts` (Task 3). The Module 4 files are Task 7.
- Test: `apps/web/src/lib/__tests__/sesi-paralel.test.ts`, `apps/web/api/__tests__/susulan-paralel.test.ts`

**Interfaces:**
- Consumes: `rentangKelompok`, `perluSaring` (Task 1), `sesiBerjalanSemua` (Task 2).
- Produces: `saringNomor`, `dalamRentang` (above). In SQL: `between(kelompok.nomor, r.dari, r.sampai)` added to the existing `where` only when `r !== null`.

- [ ] **Step 1: Failing tests:** `saringNomor` returns null for a lone offset-0 session and `{4,5}` for `{kelompokDari:3,jumlahKelompok:2}`; `dalamRentang(5, …)` true, `dalamRentang(1, …)` false; `handleCurrent` for an Asisten with `X-Sesi` of session B returns only groups 4-5.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** file by file. For each file, read its query first; a read that is "the running session's groups" gets the range; a read of history by `sesi_id` stays. `wakil.ts:49` and `sesi-hadir.ts:427/460/505` use `dalamRentang`. `resolvePraktikan(nim)`: find the NIM's group, then the running session whose range holds it (Spec 7).
- [ ] **Step 4: Ending one of several** (Spec 5): in `handleEnd` (`api/session/[aksi].ts:569`) and in the cap path of `muatSesiBerjalan`, after the status update, if other sessions still run: `update(kelompok).set({ aktif: false }).where(between(nomor, r.dari, r.sampai))`. `handleEnd` ends the *asker's* session (it already calls `currentSesi()`, now context-aware).
- [ ] **Step 5: Group count change** (Spec 4): in `api/_lib/sesi-ubah.ts`, refuse with `kelompok_bentrok` when `bentrokRentang` is true; add the string id/en/zh.
- [ ] **Step 6: Run** `npm test` (whole suite) → PASS; `npm run check`.
- [ ] **Step 7: Commit** `web: every running-session group list keeps to its own range`.

### Task 5: Shown group numbers and the KLP badge

**Files:**
- Modify: `apps/web/api/_lib/seelabs.ts` — move the KLP-per-NIM query (lines 191-211) into an exported `klpPerNim(db, semester: string, nims: string[]): Promise<Map<string, string>>` and call it from where it was.
- Modify: `apps/web/api/session/[aksi].ts` `handleCurrent` and `handleNow`: every session object carries `kelompokDari`; every roster group carries `klp: string[]` (distinct, sorted numerically) from `klpPerNim`.
- Modify: `apps/web/src/lib/sesi-paralel.ts` — `nomorTampil` is shared by server and client (it has no server imports).
- Modify: every client render of a running session's group number. Find them with `grep -rnE "Kelompok \$\{|kelompokNomor|\.nomor\b|group\(|klp\(" apps/web/src/components` and the strings files' group-label functions; at least `components/console/*` (board, inspector, NilaiTable, NextView, RiwayatPanel), `components/live/LiveRoom.tsx` (line 305 renders 1..`jumlahKelompok`: render the session's own range instead), the praktikan dashboard/module pages (`me.kelompok`), the projector (`wakil`), and `components/reports/*` for a past session (its `sesi.kelompokDari` is on the row).
- Create: `apps/web/src/components/console/KlpBadge.tsx` — `KlpBadge({ klp }: { klp: string[] })`, renders nothing for `[]`; reuse the existing chip/badge class of the session bar.
- Modify: the strings files of those screens: `klpNote` (id `"KLP = kelompok praktikan di SeeLabs."`, en `"KLP = the student's group in SeeLabs."`, zh copy).
- Test: `apps/web/src/lib/__tests__/sesi-paralel.test.ts`, `apps/web/api/__tests__/susulan-paralel.test.ts`

**Interfaces:**
- Consumes: `nomorTampil` (Task 1), range filters (Task 4).
- Produces: `klpPerNim`; session payload field `kelompokDari: number`; roster group field `klp: string[]`; `KlpBadge`.

- [ ] **Step 1: Failing tests:** `handleCurrent` for session B (`kelompokDari` 3) returns `kelompokDari: 3` and groups with `nomor` 4 and 5; a group whose members sit in KLP 12 and 15 has `klp: ["12", "15"]`; a group with no known KLP has `klp: []`.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement** the server part, then each client render (`nomorTampil(g.nomor, sesi)` + `<KlpBadge klp={g.klp} />`, the note once per list).
- [ ] **Step 4:** `grep` again (Step "Files" pattern); every hit is either converted or listed in the PR as "stored number on purpose" (e.g. a request body).
- [ ] **Step 5: Run** `npm test && npm run check` → PASS.
- [ ] **Step 6: Commit** `web: each session numbers its groups from 1 and shows their KLP`.

### Task 6: Sign-in finds the praktikan's own session

**Files:**
- Modify: `apps/web/src/lib/auth.ts` (`verifyPraktikanLogin`, line 591)
- Modify: `apps/web/src/lib/sesi.ts` — add `sesiUntukNim(nim: string): Promise<SesiRow | null>`
- Test: `apps/web/src/lib/__tests__/auth.test.ts` (extend)

**Interfaces:**
- Consumes: `resolvePraktikan` (Task 4), `sesiBerjalanSemua` (Task 2).
- Produces: `sesiUntukNim(nim)`: the running session whose range holds the NIM's live group, else `currentSesi()`.

- [ ] **Step 1: Failing test:** with sessions A (groups 1-3) and B (4-5) running and the NIM in group 5, the code accepted is `kodeMasukSesi(B)`, the cookie's `sesiId` is B, and A's code is refused as `kode_salah`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement:** `const running = await sesiUntukNim(nim)` replaces `currentSesi()` in `verifyPraktikanLogin`; nothing else in the function changes.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `web: a praktikan signs in to the susulan that holds their group`.

### Task 7: Callers without an asker (board telemetry, Kuis, Module 4)

**Files:**
- Modify: `apps/web/src/lib/sesi.ts` — add `sesiUntukNomor(nomor: number): Promise<SesiRow | null>`
- Modify: `apps/web/api/agent/index.ts` (line 237): tag each reading with `sesiUntukNomor(r.kelompokNomor)` instead of one session for the whole beat (group the readings first; one lookup per distinct nomor).
- Modify: `apps/web/server/kuis-db.ts` (line 21): `sesiAktif(cookie?)` uses the praktikan cookie's `sesiId` when it names a running session (the WebSocket has no `server/app.ts` context).
- Modify: `apps/web/src/lib/sesi.ts` — add `sesiModul4(): Promise<SesiRow | null>` (the running Module 4 session, at most one by Spec 1); use it instead of `currentSesi()` in `api/_lib/jaringan-api.ts:24`, `beacon-api.ts:28`, `beacon-tambahan.ts:23`, `perburuan-api.ts:84`, `perburuan-sesi.ts:83` wherever the question is "the Module 4 session" (read each; a praktikan-facing read keeps `currentSesi()`).
- Test: `apps/web/src/lib/__tests__/sesi-paralel.test.ts`

**Interfaces:**
- Consumes: `sesiBerjalanSemua`, `rentangKelompok`.
- Produces: `sesiUntukNomor(nomor)`: the running session whose range holds `nomor`, else the newest.

- [ ] **Step 1: Failing test** for the pure part (pick by range from a list) and for `rekamTelemetri` receiving B's id for group 5.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement.** **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `web: board readings, the Kuis and Module 4 find their own session`.

### Task 8: Konsol switcher and "Sesi lain"

**Files:**
- Modify: `apps/web/src/lib/app.ts` (`getJson`, `postJson`, lines 57-82): send `X-Sesi` when `sessionStorage.iris_sesi_pilihan` is set; export `aturSesiPilihan(id: number | null)`.
- Modify: `apps/web/api/session/[aksi].ts` `handleCurrent`: add `berjalan: { id; modul; mulai; jumlahKelompok; kelompokDari }[]` (all running) to the answer.
- Modify: `apps/web/src/components/console/Console.tsx` (session bar; the `!sesi` branch at line 421) and its strings file: the switcher when `berjalan.length > 1`; "Sesi lain" (Pengelola/Admin, when Spec 1 would allow another start) renders `AsistenHome`; after `onStarted`, `aturSesiPilihan(newId)`.
- Modify: `apps/web/src/lib/aliran-ruang.ts` and `src/lib/siaran.ts` socket URLs: append `_sesi=<id>` when a choice is set.
- Test: `apps/web/src/lib/__tests__/app-tunggu.test.ts` (extend: header present only when set)

**Interfaces:**
- Consumes: Task 2's `X-Sesi` / `_sesi`; Task 3's `paralel` flag; Task 5's `KlpBadge` (not on the chips).
- Produces: `aturSesiPilihan(id: number | null): void`; strings `sesiLain` (id: `"Sesi lain"`), `sesiBerjalanJudul` (id: `"Sesi berjalan"`), chip label `(m, jam, k) => \`Modul ${m} · ${jam} · ${k} kelompok\``, with en/zh copies.

- [ ] **Step 1: Failing test:** `postJson` sends `X-Sesi: 11` after `aturSesiPilihan(11)` and no header after `aturSesiPilihan(null)`.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement** (reuse the existing session-bar chip styles; no new component library). **Step 4: Run, expect PASS**; `npm run check`.
- [ ] **Step 5: Commit** `web: the Konsol switches between running sessions and can start another`.

### Task 9: Rig run, docs, PR

**Files:**
- Create: `rig/e2e/slices/sesi-paralel/jalan.mjs`
- Modify: `apps/web/MIGRATIONS.md` (0074 entry), `docs/maintainers/ROADMAP.md` (log line), `docs/maintainers/DECISIONS.md` (Spec 1-2 as an owner decision of 2026-12-15)

- [ ] **Step 1:** Claim an instance on `docs/maintainers/COLLAB/BOARD.md`, `free -m`, `rig/rig -i N up --from=rich`, apply 0074 to the instance's database per `MIGRATIONS.md`.
- [ ] **Step 2:** Script, as Admin: make draft A (Modul 2, 3 groups of sizes 2/3/1) and draft B (Modul 3, 2 groups of 4/2), start A, start B. Assert: both `berjalan`; B's groups are stored 4-5 and shown as Kelompok 1-2 with KLP badges; praktikan of B's group 2 signs in with B's code and sees Modul 3 and "Kelompok 2"; praktikan of group 1 still works without signing in again; the Konsol switcher shows two chips and each shows only its own groups; Akhiri on B leaves A running with groups 1-3 only; move the rig clock to a slot start: the jadwal session starts alongside A and numbers its groups from 1; a TOT start ends everything; a second Module 4 start while one runs ends every running session (Spec 1, today's rule). Screenshots to `.rig/shots/audit/sesi-paralel/`.
- [ ] **Step 3:** Check Review Focus 3 and 4 on the rig and write down what was seen.
- [ ] **Step 4:** `npm run check && npm run lint && npm test` in `apps/web` → all PASS. `rig/rig -i N down`, release the claim.
- [ ] **Step 5:** Commit docs, push `feat/sesi-paralel`, open the PR (body: Spec 0, the migration to hand-apply, the rig evidence). Deploy and migration stay separate steps for the owner.

### Task 10: v2 mockups follow

**Files:**
- Modify: `docs/design/v2/src/konsol.tpl.html` + `docs/design/v2/src/konsol.py` (then regenerate `04-konsol.html`), `docs/design/v2/05-live.html`, `docs/design/v2/01-shell.html` (session bar), `docs/design/v2/08-dasbor.html` (praktikan group label), shared CSS only if a badge class is missing.
- Modify: `docs/design/v2/AUDIT.md` (one line: what changed and from which rig capture).

- [ ] **Step 1:** From the Task 9 captures (`.rig/shots/audit/sesi-paralel/`), list what v1 now shows: switcher, "Sesi lain", per-session numbering, KLP badge + note.
- [ ] **Step 2:** Draw them in v2's own shapes (v2 keeps v1 capabilities, not v1 shapes; calm and wide, little text per space): the switcher in the shell's session area, KLP badges on group tiles, one note per list.
- [ ] **Step 3:** Open each changed mockup at 1920 and at phone width in Chrome and screenshot it next to the capture.
- [ ] **Step 4:** Commit on `design/v2-mockups` (not on `feat/sesi-paralel`), only the files above: `docs(v2): parallel sessions, per-session group numbers and KLP badges`.
