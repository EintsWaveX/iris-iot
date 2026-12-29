import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The hunt runs on a phone's hotspot: Module 4's page may not send a group to the lab's own Wi-Fi. */
describe("Module 4's text", () => {
  it.each(["id", "en", "zh"])("%s names the group's hotspot, never IRIS_IOT", (lang) => {
    const teks = readFileSync(
      new URL(`../../content/modules/${lang}/4.json`, import.meta.url),
      "utf8",
    );
    expect(teks).toContain("IRIS-G<n>");
    expect(teks).not.toContain("IRIS_IOT");
  });
});
