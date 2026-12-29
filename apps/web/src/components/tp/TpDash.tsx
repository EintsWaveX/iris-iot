/**
 * The Praktikan Dasbor's TP additions (Phase 13, mockup p13-dash): a TP
 * card while a window is open, about to open or just closed (countdown,
 * compact track, status, Buka TP), with the semester's TP trail beside it.
 * Nilaiku's TP score opens each question's mark (TpRincian), still only
 * after the group's scores are sent.
 */
import { jamServer } from "../../lib/jam";
import { type TpSaya, type TpSayaModul } from "./shared";

const HARI = 86_400_000;

/** The module the card is about: open now, else opening within a week,
 *  else closed in the last three days. */
export function modulKartu(d: TpSaya | null): TpSayaModul | null {
  if (!d) return null;
  const now = jamServer();
  const m = d.modul;
  return (
    m.find((x) => x.keadaan === "buka") ??
    m.find(
      (x) => x.keadaan === "belum" && x.jendela && Date.parse(x.jendela.buka) - now < 7 * HARI,
    ) ??
    m.find(
      (x) => x.keadaan === "tutup" && x.jendela && now - Date.parse(x.jendela.tutup) < 3 * HARI,
    ) ??
    null
  );
}
