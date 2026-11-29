/**
 * "Open this CaAs in Kandidat" (or in a stage's Penilaian) from another part of the panel (Cutting's
 * candidate drawer), with a way back. The panel swaps parts in place, so the
 * part that opens next cannot read the one that closed: the caller leaves a
 * note here and the next part picks it up when it mounts. Kept in memory only;
 * a refresh forgets it, which is fine for a shortcut.
 */
import type { IvStage } from "./interview";
import type { PanelTab } from "./panel-tab";

export interface PanelHandoff {
  /** The candidate (rec_candidate id) to open */
  cand: number;
  /** The part to go back to */
  from: PanelTab;
  /**
   * Where it lands: "kandidat" (the default) opens the CaAs in Kandidat; "lembar" opens that CaAs's sheet,
   * read only, in the Penilaian of `stage` (Wawancara, Mengajar or Tubes).
   */
  to?: "kandidat" | "lembar";
  stage?: IvStage;
}

/** The note for Kandidat: only a handoff meant for it (the default target). */
export const forKandidat = (h: PanelHandoff | null): PanelHandoff | null =>
  h && (h.to ?? "kandidat") === "kandidat" ? h : null;

/** The note for the Penilaian of one stage: only a "lembar" handoff naming that stage. */
export const forLembar = (h: PanelHandoff | null, stage: IvStage): PanelHandoff | null =>
  h && h.to === "lembar" && h.stage === stage ? h : null;

let pending: PanelHandoff | null = null;

export const giveHandoff = (h: PanelHandoff): void => {
  pending = h;
};
/** Read without clearing, so a double render sees the same note. */
export const peekHandoff = (): PanelHandoff | null => pending;
export const clearHandoff = (): void => {
  pending = null;
};
