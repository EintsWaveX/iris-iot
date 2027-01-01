/** The unit files of the PC (deploy/*.service). /opt/iris-web and /opt/iris-web-uji belong to the site's users, not to root. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(__dirname, "../../deploy");
const baris = readdirSync(DIR)
    .filter((n) => n.endsWith(".service"))
    .flatMap((n) =>
        readFileSync(join(DIR, n), "utf8")
            .split("\n")
            .map((b) => `${n}: ${b}`),
    );

describe("systemd does nothing as root with what the site's users can write", () => {
    it("reads no settings from their folders: a link there could name any root-only file", () => {
        expect(baris.filter((b) => /: EnvironmentFile=-?\/(opt|var)\//.test(b))).toEqual([]);
    });
    it("starts nothing of theirs as root", () => {
        expect(baris.filter((b) => /: Exec\w+=[-@:]*[+!].*\/opt\/iris/.test(b))).toEqual([]);
        const akar = readdirSync(DIR).filter(
            (n) => n.endsWith(".service") && !/^User=/m.test(readFileSync(join(DIR, n), "utf8")),
        );
        for (const n of akar) expect(readFileSync(join(DIR, n), "utf8"), n).not.toMatch(/^Exec\w+=.*\/opt\/iris/m);
    });
});
