#!/usr/bin/env python3
"""Control channel for the hunt rig (Module 4 scoreboard, iris-iot-modul4/server.py).

Everything here talks to the LOCAL rig server only (127.0.0.1) with the FAKE assistant token the
rig starts it with. It never reads secrets and never touches apps/.

  ctl.py jadwal FILE            write the fictional schedule the server imports (sessions 1 to 4)
  ctl.py phase STATE            put the running server in a state: idle | before | during | after
                                (idle = no session; before = session open, no boards;
                                 during and after are produced by sim.py on top of "before")
  ctl.py info                   print state, board code, token and key summary as JSON

Environment: RIG_HUNT_PORT (default 8792), RIG_HUNT_TOKEN (default RIGHUNT).
"""
import asyncio
import json
import os
import sys
import urllib.request

sys.dont_write_bytecode = True

PORT = int(os.environ.get("RIG_HUNT_PORT", "8792"))
TOKEN = os.environ.get("RIG_HUNT_TOKEN", "RIGHUNT")
URL = f"ws://127.0.0.1:{PORT}"
HTTP = f"http://127.0.0.1:{PORT}"
# The rig runs session 4 (see run.sh: the clock is collapsed so no session ends behind your back).
RIG_SESI = 4

# Fictional people. NIMs 999100000001 to 080 are the rig web's own fictional Praktikan; session 4
# holds 061 to 080 (the web rig's Tuesday slot 2, so the same people can sign in on both).
FIRST = ["Aldi", "Bella", "Cahya", "Dewi", "Evan", "Farah", "Galih", "Hana", "Ivan", "Jihan",
         "Kevin", "Lutfi", "Maya", "Nando", "Olla", "Panji", "Qori", "Rafi", "Sinta", "Tegar"]
REGU_NAMA = {1: "Vela", 2: "Lyra", 3: "Cygnus", 4: "Orion", 5: "Carina"}
SESI_JAM = ["06:30", "09:30", "12:30", "15:30"]
SESI_NIM_AWAL = {1: 1, 2: 21, 3: 41, 4: 61}


def jadwal() -> dict:
    sesi = []
    for sid, jam in enumerate(SESI_JAM, start=1):
        awal = SESI_NIM_AWAL[sid]
        regu = {}
        for g in range(1, 6):
            anggota = []
            for k in range(4):
                n = awal + (g - 1) * 4 + k
                anggota.append({"nim": f"9991{n:08d}", "nama": f"{FIRST[(n - 1) % 20]} Sampel"})
            regu[str(g)] = {"nama": REGU_NAMA[g], "aktif": True, "anggota": anggota}
        sesi.append({"id": sid, "mulai": jam, "regu": regu})
    return {"sesi": sesi}


def http_json(path: str) -> dict:
    with urllib.request.urlopen(HTTP + path, timeout=5) as resp:
        return json.loads(resp.read())


async def ask(ws, aksi: str, timeout: float = 5.0, **fields) -> dict | None:
    await ws.send(json.dumps({"aksi": aksi, **fields}))

    async def find():
        async for raw in ws:
            msg = json.loads(raw)
            if msg.get("tipe") in ("balas", "halo") and (msg.get("aksi") == aksi or msg.get("tipe") == aksi):
                return msg
        return None

    try:
        return await asyncio.wait_for(find(), timeout)
    except asyncio.TimeoutError:
        return None


async def phase(state: str) -> None:
    from websockets.asyncio.client import connect

    async with connect(URL + "/live") as ws:
        r = await ask(ws, "halo", token=TOKEN)
        if not r or r.get("peran") != "asisten":
            raise SystemExit("ctl: the server refused the rig token (is it the rig server?)")
        base = http_json("/ringkas.json")
        if base.get("sesi") is not None:
            await ask(ws, "sesi_akhiri")
        if state == "idle":
            return
        r = await ask(ws, "sesi_mulai", sesi=RIG_SESI)
        if not r or not r.get("ok"):
            raise SystemExit(f"ctl: sesi_mulai refused: {(r or {}).get('alasan')}")


def info() -> dict:
    r = http_json("/ringkas.json")
    if r.get("sesi") is None:
        state = "idle"
    elif r.get("selesai"):
        state = "after"
    elif r.get("mulai"):
        state = "during"
    else:
        state = "before"
    online = sum(1 for g in r.get("grup", []) if g.get("status") not in (None, "offline"))
    return {
        "state": state, "sesi": r.get("sesi"), "jaringan": r.get("jaringan"),
        "kode_papan": r.get("kode"), "token": r.get("token"),
        "kunci": r.get("kunci"), "grup": len(r.get("grup", [])), "grup_aktif": online,
        "statuses": {str(g["grup"]): [g.get("status"), g.get("heat")] for g in r.get("grup", [])},
    }


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "jadwal" and len(sys.argv) == 3:
        with open(sys.argv[2], "w", encoding="utf-8") as f:
            json.dump(jadwal(), f, ensure_ascii=False, indent=1)
    elif cmd == "phase" and len(sys.argv) == 3 and sys.argv[2] in ("idle", "before", "during", "after"):
        asyncio.run(phase(sys.argv[2]))
    elif cmd == "info":
        print(json.dumps(info(), ensure_ascii=False))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
