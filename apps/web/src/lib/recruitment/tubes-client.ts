/**
 * Tubes on the page (R5): the CaAs's and the Panitia's reads, which refetch at
 * once on the `rectubes` topic (and the ones their data also shows), and the
 * upload of one submission file: ticket, PUT to the relay, save.
 */
import { usePoll } from "../hooks";
import { sha256Hex } from "../tp-r2";
import { isFail, leaf, recGet, recPost } from "./client";
import { bukaZip, buatZip } from "../zip";
import { checkFile, zipName, zipPath, type TubesPart } from "./tubes";
import type {
  TubesLembarJawab,
  TubesBoard,
  TubesBoardTeam,
  TubesFileLink,
  TubesGiliranJawab,
  TubesMine,
  TubesRekapJawab,
  TubesTicket,
} from "./tubes-api";

/** A CaAs's Tubes: their team, the invites, the evenings, the topic and the submission. */
export function useTubes(enabled = true) {
  return usePoll(
    () => leaf(recGet<TubesMine>("tubes"), true),
    300_000,
    enabled,
    ["rectubes", "recedition", "reccalendar", "reccutting", "recplotting"],
    500,
  );
}

/** The Panitia's board of the stage. */
export function useTubesBoard(enabled = true) {
  return usePoll(
    () => leaf(recGet<TubesBoard>("tubes-board"), true),
    300_000,
    enabled,
    ["rectubes", "reccalendar", "reccandidates", "recplotting", "recedition"],
    500,
  );
}

/** The evening of the Presentasi for an Asisten: the groups they examine, mentor or watch over; Panitia get all. */
export function useTubesGiliran(enabled = true) {
  return usePoll(
    () => leaf(recGet<TubesGiliranJawab>("tubes-giliran"), true),
    300_000,
    enabled,
    ["rectubes", "reccalendar", "reccandidates", "recedition"],
    500,
  );
}

/** Every group with its scores, for the seats that decide. */
export function useTubesRekap() {
  return usePoll(
    () => leaf(recGet<TubesRekapJawab>("tubes-rekap"), true),
    300_000,
    true,
    ["rectubes", "reccutting", "reccandidates", "recedition"],
    500,
  );
}

/** One examiner's sheet: the reader's own, or another's by NIM. */
export const bacaLembarTubes = (team: number, oleh: string | null) =>
  recGet<TubesLembarJawab>("tubes-lembar", { team: String(team), ...(oleh && { oleh }) });

/** A read link for one submitted part (the team, or Panitia); the page opens it. */
export const bacaFileTubes = (team: number, part: string) =>
  recGet<TubesFileLink>("tubes-file", { team: String(team), part });

/** The most entries one zip can hold (its end record counts them in 16 bits). */
const ZIP_MAKS = 65535;

/**
 * Every team's submission in one zip: a folder per team with its files, a code `.zip` unpacked into a folder of its
 * own name, and a link as a text file (`<part>-link.txt`). A zip that cannot be opened stays as it is (`kept`).
 * shortcut: the whole zip is built in the browser's memory, move it to the server if the total passes a few hundred MB.
 */
export async function zipSemuaTubes(
  teams: readonly TubesBoardTeam[],
  onTeam: (n: number, of: number) => void,
): Promise<{ blob: Blob | null; failed: number; kept: number; tooMany: boolean }> {
  const isi: { nama: string; isi: Uint8Array<ArrayBuffer> }[] = [];
  const ada = teams.filter((t) => t.files.length);
  let failed = 0;
  let kept = 0;
  for (const [i, t] of ada.entries()) {
    onTeam(i + 1, ada.length);
    const dir = zipName(t.name);
    for (const f of t.files) {
      if (f.kind === "link") {
        isi.push({
          nama: `${dir}/${f.part}-link.txt`,
          isi: new TextEncoder().encode(`${f.url}\n`),
        });
        continue;
      }
      const l = await bacaFileTubes(t.id, f.part);
      const r = isFail(l) ? null : await fetch(l.url).catch(() => null);
      if (!r?.ok) {
        failed++;
        continue;
      }
      const bytes = new Uint8Array(await r.arrayBuffer());
      const name = zipName(f.name);
      if (name.toLowerCase().endsWith(".zip")) {
        try {
          for (const x of await bukaZip(bytes)) {
            const path = zipPath(x.nama);
            if (path) isi.push({ nama: `${dir}/${name.slice(0, -4)}/${path}`, isi: x.isi });
          }
          continue;
        } catch {
          kept++;
        }
      }
      isi.push({ nama: `${dir}/${name}`, isi: bytes });
    }
  }
  if (isi.length > ZIP_MAKS) return { blob: null, failed, kept, tooMany: true };
  return { blob: isi.length ? buatZip(isi) : null, failed, kept, tooMany: false };
}

export type KirimGagal =
  | "ekstensi"
  | "terlalu_besar"
  | "kosong"
  | "bagian_salah"
  | "jaringan"
  | "ditolak"
  | "tutup"
  | "belum_buka"
  | "belum_diatur"
  | "berkas_hilang"
  | "berkas_beda"
  | "lain";

function put(
  url: string,
  bytes: Uint8Array,
  mime: string,
  onPersen: (p: number) => void,
): Promise<number> {
  return new Promise((selesai) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", mime);
    x.upload.onprogress = (e) => {
      if (e.lengthComputable) onPersen(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    x.onload = () => selesai(x.status);
    x.onerror = () => selesai(0);
    x.send(new Blob([bytes as BlobPart], { type: mime }));
  });
}

/** One file for one part: checked here, ticketed, PUT to the relay, then saved. */
export async function kirimFileTubes(
  part: TubesPart,
  file: File,
  onPersen: (p: number) => void,
): Promise<{ ok: true } | { ok: false; kode: KirimGagal }> {
  const bad = checkFile(part, file.name, file.size);
  if (bad) return { ok: false, kode: bad };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = await sha256Hex(bytes);
  const tk = await recPost<TubesTicket>("tubes-file-ticket", {
    part: part.key,
    name: file.name,
    size: bytes.length,
    sha256,
  });
  if (isFail(tk)) {
    if (tk.kode === "offline") return { ok: false, kode: "jaringan" };
    const k = String(tk.kode);
    return {
      ok: false,
      kode:
        (
          [
            "ekstensi",
            "terlalu_besar",
            "kosong",
            "bagian_salah",
            "tutup",
            "belum_buka",
            "belum_diatur",
          ] as const
        ).find((x) => x === k) ?? "lain",
    };
  }
  // The same bytes are already attached to this part: nothing to send or save.
  if (tk.sama) return { ok: true };
  if (tk.url) {
    let status = 0;
    for (let coba = 0; coba < 3; coba++) {
      if (coba) await new Promise((r) => setTimeout(r, 1000 * 2 ** coba));
      onPersen(0);
      status = await put(tk.url, bytes, file.type || "application/octet-stream", onPersen);
      if (status >= 200 && status < 300) break;
      if (status >= 400 && status < 500) break;
    }
    if (status === 413) return { ok: false, kode: "terlalu_besar" };
    if (status === 0) return { ok: false, kode: "jaringan" };
    if (status < 200 || status >= 300) return { ok: false, kode: "ditolak" };
  }
  onPersen(100);
  const sv = await recPost<{ ok: true }>("tubes-file-save", {
    part: part.key,
    ticket: tk.ticket,
    name: file.name,
  });
  if (isFail(sv)) {
    if (sv.kode === "offline") return { ok: false, kode: "jaringan" };
    const k = String(sv.kode);
    return {
      ok: false,
      kode:
        (["tutup", "berkas_hilang", "berkas_beda", "belum_diatur"] as const).find((x) => x === k) ??
        "lain",
    };
  }
  return { ok: true };
}
