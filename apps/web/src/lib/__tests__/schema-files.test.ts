/** Drizzle only knows a table that src/lib/schema.ts exports: one left out would read as a table to drop. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LIB = join(__dirname, "..");
const index = readFileSync(join(LIB, "schema.ts"), "utf8");

describe("the schema's files", () => {
    for (const file of readdirSync(join(LIB, "schema")))
        it(file, () => {
            expect(index).toContain(`export * from "./schema/${file.replace(/\.ts$/, ".js")}";`);
            expect(readFileSync(join(LIB, "schema", file), "utf8")).not.toMatch(/^const \w+ = pgTable\(/m);
        });
});
