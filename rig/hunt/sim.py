#!/usr/bin/env python3
"""Scenario driver for the hunt rig: five fake Beacon/Hunter pairs plus bot members and a bot
assistant, on top of iris-iot-modul4's tools/fake_hunt.py (imported, never edited).

Why not just run fake_hunt.py --jalur --bot:
  * fake_hunt.py lines 259 and 393 call math.pc (a typo for math.pi), so --jalur crashes the
    first time a hunter reaches a setback and a bot sweeps. This driver patches math.pc = math.pi.
  * --bot overwrites the session roster with its own D0xxx demo people and hardcodes their NIMs.
    This driver keeps the roster the rig imported (the fictional Sampel people) and plays the
    first member of each group instead.
  * --tempo only speeds the whole walk up. A rig that stays open for hours needs the opposite:
    a walk that starts part-way and advances slowly, so the scoreboard keeps showing a live hunt.

  sim.py during   slow, endless: group 1 found, group 3 claiming (claim left pending in the review
                  queue), group 5 close, groups 2 and 4 still far. Runs until killed.
  sim.py after    fast: every group is found (group 3 is rejected once first), the round freezes
                  on the podium, then the driver exits 0.

Environment: RIG_HUNT_PORT (8792), RIG_HUNT_TOKEN (RIGHUNT), RIG_HUNT_TOOLS (../iris-iot-modul4/tools).
"""
import asyncio
import json
import math
import os
import random
import sys
import time
import urllib.request

sys.dont_write_bytecode = True
PORT = int(os.environ.get("RIG_HUNT_PORT", "8792"))
TOKEN = os.environ.get("RIG_HUNT_TOKEN", "RIGHUNT")
URL = f"ws://127.0.0.1:{PORT}"
TOOLS = os.environ.get("RIG_HUNT_TOOLS") or os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "iris-iot-modul4", "tools")
sys.path.insert(0, os.path.abspath(TOOLS))

math.pc = math.pi  # fake_hunt.py:259 and :393 typo, see the header
import fake_hunt as fh  # noqa: E402  (patches websockets send to add the group's board key)

fh._KUNCI["http"] = f"http://127.0.0.1:{PORT}"

SCENARIOS = {
    # virtual seconds into the walk at start, and virtual seconds per real second
    "during": {"offset": {1: 912.0, 2: 180.0, 3: 640.0, 4: 60.0, 5: 520.0}, "rate": 0.05},
    "after": {"offset": {g: 0.0 for g in fh.GROUPS}, "rate": 45.0},
}
CFG: dict = {}
# First member of each group in session 4 (see ctl.py): 999100000061 + 4 * (group - 1)
BOT_NIM = {g: f"9991{61 + 4 * (g - 1):08d}" for g in fh.GROUPS}


class RigJalur(fh.Jalur):
    def __init__(self, gid: int, tempo: float) -> None:
        super().__init__(gid, 1.0)
        self.off = CFG["offset"].get(gid, 0.0)
        self.rate = CFG["rate"]

    def jarak(self, t: float) -> float:
        return super().jarak(self.off + t * self.rate)


fh.Jalur = RigJalur


def board_code() -> str | None:
    with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/ringkas.json", timeout=5) as r:
        return json.loads(r.read()).get("kode")


async def bot_member(gid: int, stop: asyncio.Event, scenario: str) -> None:
    """One signed-in member per group: picks a role, pings, sweeps once, claims at Membara."""
    from websockets.asyncio.client import connect

    rnd = random.Random(gid * 31)
    fast = scenario == "after"
    nim = BOT_NIM[gid]
    async with connect(URL + "/live") as ws:
        await ws.send(json.dumps({"aksi": "halo", "nim": nim, "kode_papan": board_code(), "dev": f"rigbot{gid}"}))
        await fh.tanya(ws, "halo")
        await ws.send(json.dumps({"aksi": "tim_peran", "peran": fh.PERAN_BOT[gid % len(fh.PERAN_BOT)]}))
        next_ping = (3 if fast else 8) + rnd.random() * (2 if fast else 20)
        swept, called, last_claim = False, False, -99.0
        t0 = asyncio.get_event_loop().time()
        async for raw in ws:
            if stop.is_set():
                return
            f = json.loads(raw)
            if f.get("tipe", "bingkai") != "bingkai":
                continue
            t = asyncio.get_event_loop().time() - t0
            row = next((g for g in f.get("grup", []) if g["grup"] == gid), None)
            if row is None:
                continue
            if t >= next_ping and row["status"] != "menang":
                await ws.send(json.dumps({"aksi": "ping", "kode": rnd.choice(["ke_sini", "naik", "tunggu", "naik"])}))
                next_ping = t + (6 if fast else 40 + rnd.random() * 60)
            if not swept and (row.get("kemajuan") or 0) > 0.3 and row.get("halus"):
                swept = True
                best = rnd.randrange(8)
                base = row["halus"]
                arah = [round(base - 3 - 9 * (1 - math.cos((i - best) * math.pi / 4)) / 2 + rnd.uniform(-1.5, 1.5), 1) for i in range(8)]
                await ws.send(json.dumps({"aksi": "sapuan", "arah": arah, "mode": "manual"}))
            if gid == 4 and not called and t > (8 if fast else 20):
                called = True
                await ws.send(json.dumps({"aksi": "panggil_asisten"}))
            if row["heat"] == "membara" and row["status"] in ("memburu", "ditolak") and row.get("online") and t - last_claim > 6:
                last_claim = t
                await ws.send(json.dumps({"aksi": "klaim", "grup": gid}))


async def bot_assistant(stop: asyncio.Event, scenario: str) -> None:
    """Rules on claims in order. 'during' leaves group 3's claim pending (so the review queue is
    populated); both scenarios reject group 3 once with a reason, then 'after' accepts it."""
    from websockets.asyncio.client import connect

    fast = scenario == "after"
    rejected: set[int] = set()
    since: dict[int, float] = {}
    announced = False
    async with connect(URL + "/live") as ws:
        await ws.send(json.dumps({"aksi": "halo", "token": TOKEN}))
        await fh.tanya(ws, "halo")
        t0 = asyncio.get_event_loop().time()
        async for raw in ws:
            if stop.is_set():
                return
            f = json.loads(raw)
            if f.get("tipe", "bingkai") != "bingkai":
                continue
            now = asyncio.get_event_loop().time()
            if not announced and now - t0 > (2 if fast else 12):
                announced = True
                await ws.send(json.dumps({"aksi": "pengumuman", "teks": "Foto beacon dengan jelas saat mengklaim."}))
            for klaim in f.get("antrian", []):
                g = klaim["grup"]
                since.setdefault(g, now)
                if now - since[g] < (1.5 if fast else 6):
                    continue
                if not fast and g == 3 and 3 in rejected:
                    continue  # leave it pending on purpose
                since.pop(g, None)
                if g == 3 and g not in rejected:
                    rejected.add(g)
                    await ws.send(json.dumps({"aksi": "tolak", "grup": g, "alasan": "Foto buram, beacon tidak terlihat."}))
                else:
                    await ws.send(json.dumps({"aksi": "konfirmasi", "grup": g}))
                break
            for g, lama in (f.get("panggil") or {}).items():
                if fast or lama > 90:
                    await ws.send(json.dumps({"aksi": "panggil_selesai", "grup": int(g)}))


async def watch_done(stop: asyncio.Event, timeout: float) -> None:
    t0 = time.monotonic()
    while time.monotonic() - t0 < timeout:
        await asyncio.sleep(1.0)
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/ringkas.json", timeout=5) as r:
                if json.loads(r.read()).get("selesai"):
                    await asyncio.sleep(1.5)
                    stop.set()
                    return
        except OSError:
            pass
    stop.set()
    print("sim: timed out before every group was found", file=sys.stderr)


async def main(scenario: str) -> int:
    CFG.update(SCENARIOS[scenario])
    stop = asyncio.Event()
    beacons = {g: fh.Beacon(g) for g in fh.GROUPS}
    tasks = [asyncio.create_task(b.run(URL, stop)) for b in beacons.values()]
    await asyncio.sleep(0.4)
    for g in fh.GROUPS:
        tasks.append(asyncio.create_task(fh.hunter_jalur(URL, g, beacons[g], stop, 1.0)))
        tasks.append(asyncio.create_task(bot_member(g, stop, scenario)))
    tasks.append(asyncio.create_task(bot_assistant(stop, scenario)))
    if scenario == "after":
        await watch_done(stop, 150.0)
        for t in tasks:
            t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        return 0
    await asyncio.gather(*tasks, return_exceptions=True)
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in SCENARIOS:
        raise SystemExit(__doc__)
    try:
        sys.exit(asyncio.run(main(sys.argv[1])))
    except KeyboardInterrupt:
        pass
