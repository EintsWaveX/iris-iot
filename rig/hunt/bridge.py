#!/usr/bin/env python3
"""Opt-in bridge from the hunt rig to the rig web (:8787). Production does this with the PC agent:
every heartbeat the agent copies the hunt's /ringkas.json into the `server` row's `perburuan` column
(apps/web/api/agent/index.ts), and the web reads it back for the Module 4 Perburuan step and the
Server page's token card. There is no agent in the rig, so this script does the same copy by SQL.

  bridge.py once    push one summary (creates the fake PC row RIGHUNTPC if needed)
  bridge.py loop    push every 3 s; also follow Server > Jaringan Modul 4: when the web's choice
                    (pengaturan.modul4_jaringan) differs from the running hunt, restart the hunt
                    with the new --jaringan (run.sh restart NET)
  bridge.py off     delete the fake PC row

What it touches: ONE row in the rig database's `server` table (kode RIGHUNTPC) and, read-only, the
`pengaturan` row for the network choice. It refuses any database that is not 127.0.0.1 and named
iris_rig*. It never reads .env files. Not bridged: the schedule (the web's Module 4 session, groups and
members would have to exist in the rig web first; see docs/maintainers/RIG-COMPANION.md).
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

sys.dont_write_bytecode = True
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PORT = int(os.environ.get("RIG_HUNT_PORT", "8792"))
KODE = "RIGHUNTPC"


def database_url() -> str:
    url = ""
    with open(os.path.join(ROOT, ".rig", "env"), encoding="utf-8") as f:
        for line in f:
            if line.startswith("DATABASE_URL="):
                url = line.strip().split("=", 1)[1]
    if not re.match(r"^postgres(ql)?://[^@/]*@(127\.0\.0\.1|localhost|\[::1\])(:[0-9]+)?/iris_rig[A-Za-z0-9_]*(\?.*)?$", url):
        raise SystemExit("bridge: refusing: DATABASE_URL must be a local iris_rig* database")
    return url


def psql(sql: str) -> str:
    out = subprocess.run(["psql", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", database_url(), "-f", "-"],
                         input=sql, capture_output=True, text=True)
    if out.returncode:
        raise SystemExit("bridge: psql failed: " + out.stderr.strip()[:300])
    return out.stdout.strip()


def ringkas() -> dict:
    with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/ringkas.json", timeout=5) as r:
        return json.loads(r.read())


def push() -> None:
    doc = json.dumps(ringkas(), ensure_ascii=False)
    hotspot = json.dumps({"ssid": "IRIS_IOT", "sandi": "rig-fake-wifi"})
    assert "$rig$" not in doc
    psql(f"""
insert into server (nama, kode, alamat_lan, catatan) values ('RIG hunt PC (fake)', '{KODE}', '127.0.0.1', 'created by rig/hunt/bridge.py')
  on conflict (kode) do nothing;
update server set perburuan = $rig${doc}$rig$::jsonb, perburuan_pada = now(), hotspot = $rig${hotspot}$rig$::jsonb
  where kode = '{KODE}';
""")


def web_jaringan() -> str:
    v = psql("select coalesce(nilai->>'jaringan', '') from pengaturan where kunci = 'modul4_jaringan'")
    return v if v in ("internet", "iris_iot") else "internet"


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "once":
        push(); print("bridge: pushed one summary")
    elif cmd == "off":
        psql(f"delete from server where kode = '{KODE}'")
    elif cmd == "loop":
        while True:
            try:
                push()
                want = web_jaringan()
                if want != ringkas().get("jaringan"):
                    print(f"bridge: the web chose {want}; restarting the hunt", flush=True)
                    subprocess.Popen([os.path.join(ROOT, "rig", "hunt", "run.sh"), "restart", want],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
                    time.sleep(20)
            except Exception as err:  # the hunt may be restarting; keep going
                print("bridge:", err, flush=True)
            time.sleep(3)
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
