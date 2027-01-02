import { describe, expect, it } from "vitest";
import { GET } from "../../pages/robots.txt";
import { SITE_URL } from "../contact";

describe("robots.txt", () => {
    it("points at the sitemap on the canonical host and keeps signed-in pages out", async () => {
        const text = await (GET({} as never) as Response).text();
        expect(text).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
        expect(text).toContain("Disallow: /api/");
        expect(text).toContain("Disallow: /en/groups/");
    });
});
