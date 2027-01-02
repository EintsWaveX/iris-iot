// Every page under the site's own Content-Security-Policy, which the other suites switch off: nothing may be refused.
// cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/csp.mjs
import { expect, run, start } from "./kit.mjs";

/** The rig's own live channel: not an address of the real site, so the policy rightly refuses it. */
const LIVE = "ws://127.0.0.1";

const PAGES = {
    guest: ["/", "/login", "/privacy", "/terms", "/lab-profile", "/recruitment", "/recruitment/hadir", "/recruitment/qr", "/kuis"],
    praktikanLihat: ["/", "/modules", "/session", "/tp", "/groups"],
    admin: [
        ...["/dashboard", "/preparation", "/session", "/grading", "/schedule", "/modules", "/servers", "/team", "/reports", "/account", "/tot"],
        ...["ringkasan", "kalender", "kandidat", "tes_tulis", "tubes", "penerimaan"].map((b) => `/recruitment/panel?bagian=${b}`),
    ],
};

await run(
    Object.fromEntries(
        Object.entries(PAGES).map(([role, pages]) => [
            role,
            async () => {
                const { p, close } = await start(role, "/", { csp: true });
                await p.emulateMedia({ reducedMotion: "no-preference" });
                let refused = [];
                p.on("console", (m) => /Content Security Policy/.test(m.text()) && !m.text().includes(LIVE) && refused.push(m.text().slice(0, 220)));
                for (const page of pages) {
                    refused = [];
                    const r = await p.goto(new URL(page, p.url()).href, { waitUntil: "load" });
                    await p.waitForTimeout(1500);
                    expect(`${role} ${page} (${r.status()})`, refused, []);
                }
                await close();
            },
        ]),
    ),
);
