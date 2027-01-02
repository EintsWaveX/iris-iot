#!/usr/bin/env bash
# rig hunt: run the REAL iris-iot-modul4/server.py (Perburuan LoRa IRIS scoreboard, Module 4) on FAKE data.
# See docs/maintainers/RIG-COMPANION.md.
#
#   run.sh up [STATE]      build, start the server on 127.0.0.1:$RIG_HUNT_PORT (8792), then seed STATE
#                          (idle | before | during | after; default during, or $RIG_HUNT_STATE)
#   run.sh down            stop the simulator, the bridge and the server (state in .rig/hunt is kept)
#   run.sh status          what is running, the current state, URLs, fake token and board code
#   run.sh seed STATE      move the running scoreboard to a state (see below)
#   run.sh logs            follow the server and simulator logs
#   run.sh restart [NET]   down + up; NET = internet | iris_iot sets --jaringan (kept for next time)
#   run.sh bridge on|off|once   opt-in: push the hunt's /ringkas.json into the rig web's `server` row,
#                               so the web's Module 4 pages see a PC reporting a hunt (touches the rig DB)
#
# States: idle   = no session running ("Belum ada sesi")
#         before = session open, nobody online yet, nothing found
#         during = five boards online, group 1 found, group 3 claim pending, others hunting (slow, endless)
#         after  = every group found, round frozen on the podium (the simulator exits)
#
# Safety: listens on 127.0.0.1 only, fake token (RIGHUNT) and --tetap (codes never rotate), no outbound
# traffic, everything under .rig/hunt. The server runs from a COPY of server.py so its state files
# (jadwal.json, benih.json, uploads/) never land in that repository.
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
SRC=${MODUL4:-$ROOT/../iris-iot-modul4}
HERE=$ROOT/rig/hunt
STATE=$ROOT/.rig/hunt
APP=$STATE/app
PORT=${RIG_HUNT_PORT:-8792}
TOKEN=${RIG_HUNT_TOKEN:-RIGHUNT}
export RIG_HUNT_PORT=$PORT RIG_HUNT_TOKEN=$TOKEN RIG_HUNT_TOOLS=$SRC/tools PYTHONDONTWRITEBYTECODE=1
NETFILE=$STATE/net
STATEFILE=$STATE/scenario

die() { echo "rig hunt: $*" >&2; exit 1; }
say() { echo "rig hunt: $*"; }
alive() { [[ -f $1 ]] && kill -0 "$(cat "$1")" 2>/dev/null; }
net() { [[ -f $NETFILE ]] && cat "$NETFILE" || echo internet; }

ensure_app() {
  command -v python3 >/dev/null || die "python3 is required"
  python3 -c "import websockets.asyncio.server" 2>/dev/null || die "python 'websockets' >= 13 is required (pacman -S python-websockets)"
  mkdir -p "$APP/public" "$STATE"
  # server.py and build.py are copied (HERE = the script's directory decides where state files go)
  cmp -s "$SRC/server.py" "$APP/server.py" || cp "$SRC/server.py" "$APP/server.py"
  cmp -s "$SRC/build.py" "$APP/build.py" || cp "$SRC/build.py" "$APP/build.py"
  ln -sfn "$SRC/src" "$APP/src"
  ln -sfn "$SRC/tools" "$APP/tools"
  local out=$APP/public/index.html
  if [[ ! -f $out ]] || [[ -n $(find "$SRC/src" "$APP/build.py" -newer "$out" -type f -print -quit) ]]; then
    say "building the front end into $out"
    (cd "$APP" && python3 build.py >"$STATE/build.log" 2>&1) || { tail -15 "$STATE/build.log" >&2; die "build failed"; }
  fi
}

port_busy() { ss -ltn "sport = :$PORT" 2>/dev/null | grep -q LISTEN; }

server_up() {
  if alive "$STATE/server.pid"; then say "server already running (pid $(cat "$STATE/server.pid"))"; return 1; fi
  port_busy && die "port $PORT is in use by something that is not this rig (set RIG_HUNT_PORT)"
  ensure_app
  python3 -B "$HERE/ctl.py" jadwal "$STATE/jadwal-modul4.json"
  say "starting the scoreboard on http://127.0.0.1:$PORT (jaringan $(net))"
  # --sesi-jam collapses sessions 1 to 3 to one minute each and --sesi-durasi 1440 lets session 4 run a day:
  # the rig's session 4 never ends by the clock, so a screenshot run is not wiped at the 150 minute limit.
  (cd "$APP"; HUNT_NET=$(net) setsid nohup python3 -u server.py --host 127.0.0.1 --port "$PORT" \
      --token "$TOKEN" --tetap --sesi-jam 00:00,00:01,00:02,00:03 --sesi-durasi 1440 \
      --jadwal-impor "$STATE/jadwal-modul4.json" </dev/null >"$STATE/server.log" 2>&1 & echo $! >"$STATE/server.pid")
  local i
  for i in $(seq 1 30); do
    curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$PORT/" 2>/dev/null && return 0
    alive "$STATE/server.pid" || { tail -15 "$STATE/server.log" >&2; die "server exited, see $STATE/server.log"; }
    sleep 1
  done
  die "server did not answer in 30 s"
}

sim_stop() {
  if alive "$STATE/sim.pid"; then kill "$(cat "$STATE/sim.pid")" 2>/dev/null || true; sleep 0.5; fi
  rm -f "$STATE/sim.pid"
}

seed() {
  local want=${1:-during}
  case $want in idle | before | during | after) ;; *) die "state must be idle, before, during or after" ;; esac
  alive "$STATE/server.pid" || die "the server is not running (run.sh up)"
  sim_stop
  python3 -B "$HERE/ctl.py" phase "$want"
  case $want in
    during)
      (setsid nohup python3 -B "$HERE/sim.py" during </dev/null >"$STATE/sim.log" 2>&1 & echo $! >"$STATE/sim.pid")
      ;;
    after)
      say "playing the hunt to the end (about 30 s)"
      timeout 170 python3 -B "$HERE/sim.py" after >"$STATE/sim.log" 2>&1 || { tail -5 "$STATE/sim.log" >&2; die "the fast hunt did not finish, see $STATE/sim.log"; }
      ;;
  esac
  echo "$want" >"$STATEFILE"
  if [[ $want == during ]]; then
    local i
    for i in $(seq 1 25); do
      [[ $(python3 -B "$HERE/ctl.py" info | python3 -c 'import json,sys;print(json.load(sys.stdin)["grup_aktif"])') -ge 5 ]] && break
      sleep 1
    done
    sleep 6  # let group 1 be found and the first claim reach the queue
  fi
  say "state: $want"
}

status() {
  local rc=0
  alive "$STATE/server.pid" || rc=1
  if alive "$STATE/server.pid"; then
    echo "server: up (pid $(cat "$STATE/server.pid")) http://127.0.0.1:$PORT"
    local j; j=$(python3 -B "$HERE/ctl.py" info 2>/dev/null || true)
    if [[ -n $j ]]; then
      python3 - "$j" "$PORT" <<'PY'
import json, sys
j = json.loads(sys.argv[1]); p = sys.argv[2]
print(f"state: {j['state']}   session: {j['sesi']}   jaringan: {j['jaringan']}   groups online: {j['grup_aktif']}/{j['grup']}")
print(f"praktikan: http://127.0.0.1:{p}/#k={j['kode_papan']}   (then NIM, e.g. 999100000070 = group 3)")
print(f"asisten:   http://127.0.0.1:{p}/#asisten            token {j['token']}")
print(f"projector: http://127.0.0.1:{p}/?stage=1")
PY
    fi
  else
    echo "server: down"
  fi
  if alive "$STATE/sim.pid"; then echo "simulator: up (pid $(cat "$STATE/sim.pid"))"
  elif [[ -f $STATEFILE && $(cat "$STATEFILE") == during ]]; then echo "simulator: down"; rc=1
  else echo "simulator: not needed in this state"; fi
  alive "$STATE/bridge.pid" && echo "bridge to the rig web: on (pid $(cat "$STATE/bridge.pid"))" || echo "bridge to the rig web: off"
  return $rc
}

down() {
  sim_stop
  if alive "$STATE/bridge.pid"; then kill "$(cat "$STATE/bridge.pid")" 2>/dev/null || true; rm -f "$STATE/bridge.pid"; fi
  if alive "$STATE/server.pid"; then
    kill "$(cat "$STATE/server.pid")" 2>/dev/null || true
    local i; for i in 1 2 3 4 5 6 7 8; do alive "$STATE/server.pid" || break; sleep 0.5; done
    alive "$STATE/server.pid" && kill -9 "$(cat "$STATE/server.pid")" 2>/dev/null || true
  fi
  rm -f "$STATE/server.pid"
  say "stopped"
}

bridge() {
  local envfile=$ROOT/.rig/env
  [[ -f $envfile ]] || die "the rig web has no $envfile (run rig/rig up first)"
  case ${1:-} in
    on)
      alive "$STATE/bridge.pid" && { say "bridge already on"; return; }
      (setsid nohup python3 -B "$HERE/bridge.py" loop </dev/null >"$STATE/bridge.log" 2>&1 & echo $! >"$STATE/bridge.pid")
      sleep 2; alive "$STATE/bridge.pid" || { tail -5 "$STATE/bridge.log" >&2; die "bridge failed"; }
      say "bridge on: the rig web now sees a PC reporting the hunt (see docs/maintainers/RIG-COMPANION.md)" ;;
    once) python3 -B "$HERE/bridge.py" once ;;
    off)
      if alive "$STATE/bridge.pid"; then kill "$(cat "$STATE/bridge.pid")" 2>/dev/null || true; fi
      rm -f "$STATE/bridge.pid"
      python3 -B "$HERE/bridge.py" off
      say "bridge off, the rig web's fake PC row removed" ;;
    *) die "usage: run.sh bridge on|off|once" ;;
  esac
}

cmd=${1:-help}
shift || true
case $cmd in
  up)
    mkdir -p "$STATE"
    if server_up; then seed "${1:-${RIG_HUNT_STATE:-during}}"; else
      alive "$STATE/server.pid" && { [[ -n ${1:-} ]] && seed "$1"; true; }
    fi
    status ;;
  down) down ;;
  status) status ;;
  seed) seed "${1:-}" ;;
  logs) tail -F "$STATE/server.log" "$STATE/sim.log" ;;
  restart)
    mkdir -p "$STATE"
    if [[ -n ${1:-} ]]; then
      case $1 in internet | iris_iot) echo "$1" >"$NETFILE" ;; *) die "NET must be internet or iris_iot" ;; esac
    fi
    last=$([[ -f $STATEFILE ]] && cat "$STATEFILE" || echo during)
    had_bridge=; alive "$STATE/bridge.pid" && had_bridge=1
    down; server_up || true; seed "$last"
    [[ -n $had_bridge ]] && bridge on
    status ;;
  bridge) bridge "${1:-}" ;;
  help | -h | --help) sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' ;;
  *) die "unknown command '$cmd' (try: run.sh help)" ;;
esac
