import { afterEach, expect, it } from "vitest";
import { H } from "../../components/module/huntStrings";

const TZ = process.env.TZ;
afterEach(() => {
  process.env.TZ = TZ;
});

it("names the key's change by the lab's clock, wherever the device stands", () => {
  process.env.TZ = "America/New_York";
  expect(H.id.keyRound(1, 1780000000)).toContain("03.26"); // 28 May 2026, 20:26 UTC
});

it("a failed copy does not speak of a link: it also serves names, passwords and keys", () => {
  expect(H.zh.copyFail).not.toContain("链接");
});
