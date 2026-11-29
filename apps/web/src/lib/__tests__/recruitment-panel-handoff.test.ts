/** The note Cutting leaves for the next part of the panel: each part takes only the notes meant for it. */
import { describe, expect, it } from "vitest";
import { forKandidat, forLembar, type PanelHandoff } from "../recruitment/panel-handoff";

const kand: PanelHandoff = { cand: 7, from: "cutting" };
const lembar: PanelHandoff = { cand: 7, from: "cutting", to: "lembar", stage: "wawancara" };

describe("panel handoff", () => {
  it("Kandidat takes a note with no target, as it always did, and not a lembar one", () => {
    expect(forKandidat(kand)).toBe(kand);
    expect(forKandidat({ ...kand, to: "kandidat" })).toMatchObject({ cand: 7 });
    expect(forKandidat(lembar)).toBeNull();
    expect(forKandidat(null)).toBeNull();
  });
  it("a Penilaian takes only a lembar note that names its own stage", () => {
    expect(forLembar(lembar, "wawancara")).toBe(lembar);
    expect(forLembar(lembar, "mengajar")).toBeNull();
    expect(forLembar(kand, "wawancara")).toBeNull();
    expect(forLembar(null, "wawancara")).toBeNull();
  });
});
