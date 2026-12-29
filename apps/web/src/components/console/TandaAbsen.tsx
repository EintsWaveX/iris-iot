/** The Tidak Hadir mark, for both score tables: marking sets every field to 0, unmarking removes the zeros. Both say what happened. */
import type { Strings } from "./strings";
import type { NilaiLive } from "./data";
import type { NilaiAnggota } from "./types";

/** Does marking this member Tidak Hadir overwrite real scores (so it asks first)? */
export const adaNilai = (a: NilaiAnggota) =>
  Object.values(a.skor).some((v) => v != null && v !== 0);

/** Marks or unmarks Tidak Hadir and says what happened (shared with the v2 score table). */
export async function tandaiAbsen(
  t: Strings,
  nilai: NilaiLive,
  a: NilaiAnggota,
  on: boolean,
  holder: string,
) {
  const r = await nilai.setAbsen(a.nim, on);
  if (r === "ok") window.Toast?.show(on ? t.absenOn(a.nama) : t.absenOff(a.nama), "ok");
  else if (r === "owner") window.Toast?.show(t.notOwner(holder), "danger");
  else window.Toast?.show(t.fail, "danger");
}
