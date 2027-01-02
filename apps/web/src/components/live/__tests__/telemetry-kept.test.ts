// @vitest-environment jsdom
/** A group's rows come back when the view returns to it, but never into the next session. */
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const baris = [{ id: 1, seq: 1, tx: null, rx: null, delayMs: 40, rssi: null, snr: null, nilai: null }];
let kirim = baris;
vi.mock("../../../lib/live/telemetry-live", () => ({
    fetchLiveReadings: async () => ({ readings: kirim, lastId: 1 }),
}));
vi.mock("../../../lib/live/session-room", () => ({
    useAliran: () => "live",
    useLihat: () => {},
    useCadangan: () => {},
}));
import { useTelemetry, type Telemetry } from "../useTelemetry";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function lihat(sesi: number): Promise<Telemetry> {
    let t!: Telemetry;
    const root = createRoot(document.createElement("div"));
    const Uji = () => ((t = useTelemetry(2, 3, false, 60_000, null, false, sesi)), null);
    await act(async () => root.render(h(Uji)));
    await act(async () => root.unmount());
    return t;
}

it("keeps rows within a session and drops them for the next", async () => {
    expect((await lihat(10)).history).toHaveLength(1);
    kirim = [];
    expect(await lihat(10)).toMatchObject({ live: true, history: [{ lama: true }] });
    expect(await lihat(11)).toMatchObject({ live: false, history: [] });
});
