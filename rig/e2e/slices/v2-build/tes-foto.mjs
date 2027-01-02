// Captures of the test room's two messages added by the last fixes: out of full screen in the waiting room, and answers that did not arrive.
import { click, run, sleep } from "./kit.mjs";
import { kursi, malamTes } from "./tes-kit.mjs";
import { shot } from "../../lib.mjs";
await run({
  async lobi() { const m = await malamTes(1); const { p, close } = await kursi(m.caas[0]); await sleep(500); await shot(p, "v2-build", "tes-lobi-layar", { full: false }); await p.setViewportSize({ width: 390, height: 844 }); await sleep(400); await shot(p, "v2-build", "tes-lobi-layar-hp", { full: false }); await close(); },
});
