import { expect, it, vi } from "vitest";
import { catatanLog, pasangLog } from "../log";

it("keeps the last lines, still prints them, and leaves out the values of a failed query", () => {
    const cetak = vi.spyOn(console, "error").mockImplementation(() => {});
    pasangLog();
    console.error(
        "[api] failed:",
        new Error("Failed query: update asisten set password_hash = $1\nparams: a2id$rahasia"),
    );
    console.error("x".repeat(5000));
    for (let i = 0; i < 400; i++) console.error(`baris ${i}`);
    const isi = catatanLog();
    expect(cetak).toHaveBeenCalledTimes(402);
    expect(isi).toHaveLength(300);
    expect(isi.at(-1)).toMatchObject({ tingkat: "error", isi: "baris 399" });
    console.error(
        "[api] failed:",
        new Error("Failed query: update asisten set password_hash = $1\nparams: a2id$rahasia"),
    );
    console.error("y".repeat(5000));
    expect(catatanLog().at(-2)!.isi).toContain("Failed query: update asisten");
    expect(JSON.stringify(catatanLog())).not.toContain("a2id$");
    expect(catatanLog().at(-1)!.isi.length).toBeLessThanOrEqual(1000);
});
