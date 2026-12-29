import { afterEach, describe, expect, it } from "vitest";
import { SC } from "../scoreStrings";
import { aturKelompokDari } from "../../../../lib/nomor-tampil";

describe("score table group labels", () => {
  afterEach(() => aturKelompokDari(0));
  it("a parallel session's groups read from 1 (main #265)", () => {
    aturKelompokDari(5); // this session's groups are stored as 6 to 10
    expect([SC.id.groupN(6), SC.en.groupN(7), SC.zh.groupN(10)]).toEqual([
      "Kelompok 1",
      "Group 2",
      "第 5 组",
    ]);
  });
});
