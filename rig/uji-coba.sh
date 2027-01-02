#!/usr/bin/env bash
# Proves apps/web/deploy/uji.sh against the rig's own Postgres (no sudo, no systemd, a throwaway database).
#   rig/uji-coba.sh [INSTANCE]      INSTANCE (default 1) must exist: its data becomes the dump
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); I=${1:-1}; W=$(mktemp -d); BAD=0
UJI=${UJI:-$ROOT/apps/web/deploy/uji.sh} PORT=8899 PIDS=
export IRIS_UJI_DB=iris_uji_coba IRIS_UJI_ENV=$W/uji.env IRIS_UJI_CODE=$ROOT IRIS_UJI_DUMP=$W/golden.dump IRIS_UJI_SYSTEMCTL=true
# Stands for the copy's Linux user: what runs as root here would not have the mark.
export IRIS_UJI_AS="env SIAPA=copy"
export IRIS_UJI_PG="env PGHOST=127.0.0.1 PGPORT=${RIG_DB_PORT:-54329} PGUSER=iris_rig"
q() { $IRIS_UJI_PG psql -XAt -d "$IRIS_UJI_DB" -c "$1" 2>&1; }
ada() { $IRIS_UJI_PG psql -XAt -d postgres -c "select count(*) from pg_database where datname = '$IRIS_UJI_DB'"; }
cek() { if [[ $2 == $3 ]]; then echo "ok   $1"; else echo "FAIL $1: '$2' want '$3'"; BAD=1; fi; }
akhir() { [[ -n $PIDS ]] && kill $PIDS 2>/dev/null; $IRIS_UJI_PG dropdb --if-exists --force "$IRIS_UJI_DB" 2>/dev/null; $IRIS_UJI_PG psql -Xq -d postgres -c "drop role if exists $IRIS_UJI_DB" 2>/dev/null; rm -rf "$W"; }
trap akhir EXIT

"$ROOT/rig/rig" -i "$I" dump "$W/golden.dump" >/dev/null; cek "rig dump writes a file" "$([[ -s $W/golden.dump ]] && echo yes)" yes
bash "$UJI" create >"$W/1.txt" 2>&1; cek "create" $? 0
cek "the copy has the rig's people" "$(q 'select count(*) > 10 from asisten')" t
cek "they belong to the copy's own role" "$(q "select tableowner from pg_tables where tablename = 'asisten'")" "$IRIS_UJI_DB"
cek "that role is nobody special" "$(q "select rolsuper or rolcreatedb or rolcreaterole from pg_roles where rolname = '$IRIS_UJI_DB'")" f
cek "the settings file is closed to others" "$(stat -c %a "$W/uji.env")" 600
cek "nothing secret is printed" "$(grep -cE "$(grep -E '^(SESSION_SECRET|DATA_KUNCI)=' "$W/uji.env" | cut -d= -f2 | paste -sd'|')" "$W/1.txt")" 0
S1=$(sha256sum <"$W/uji.env"); q "update asisten set nama = 'x'" >/dev/null
bash "$UJI" reset >"$W/2.txt" 2>&1; cek "reset" $? 0
cek "reset undoes every change" "$(q "select count(*) from asisten where nama = 'x'")" 0
cek "and keeps the settings" "$(sha256sum <"$W/uji.env")" "$S1"

mkdir -p "$W/code/apps/web"; cp -r "$ROOT/apps/web/drizzle" "$W/code/apps/web/"; echo 'create table baru_coba (id int);' >"$W/code/apps/web/drizzle/9999_coba.sql"
IRIS_UJI_CODE=$W/code bash "$UJI" reset >"$W/2.txt" 2>&1; cek "code newer than the dump: its migration runs, as the copy's role" "$(q "select tableowner from pg_tables where tablename = 'baru_coba'") $(grep -c 'applied 9999_coba.sql' "$W/2.txt")" "$IRIS_UJI_DB 1"

# Neither the branch under test nor the dump may act as the database's superuser: both can be written by the copy's user.
echo 'reset role; create table siapa_coba as select session_user::text as u;' >"$W/code/apps/web/drizzle/9999_siapa.sql"
$IRIS_UJI_PG psql -Xq -d "$IRIS_UJI_DB" -c 'create materialized view siapa_dump as select session_user::text as u' && $IRIS_UJI_PG pg_dump -Fc "$IRIS_UJI_DB" >"$W/siapa.dump"
IRIS_UJI_DUMP=$W/siapa.dump IRIS_UJI_CODE=$W/code bash "$UJI" reset >"$W/2.txt" 2>&1; cek "a migration and a dump run as the copy's role, whatever they say" "$(q 'select u from siapa_coba') $(q 'select u from siapa_dump')" "$IRIS_UJI_DB $IRIS_UJI_DB"

# Nor as root: psql starts a shell for "\!", and a file's name must not become SQL.
echo "\\! echo \"\${SIAPA:-root}\" >$W/kulit.txt" >"$W/code/apps/web/drizzle/9998_kulit.sql"
IRIS_UJI_CODE=$W/code bash "$UJI" reset >"$W/2.txt" 2>&1; cek "a migration's shell line runs as the copy's user" "$(cat "$W/kulit.txt")" copy
echo 'select 1;' >"$W/code/apps/web/drizzle/9997'; create table nama_coba (id int); select '.sql"
IRIS_UJI_CODE=$W/code bash "$UJI" reset >"$W/2.txt" 2>&1; cek "a migration's name is not SQL" "$? $(q "select count(*) from pg_tables where tablename = 'nama_coba'")" "2 0"
bash "$UJI" reset >"$W/2.txt" 2>&1

( cd "$ROOT/apps/web"; set -a; . "$W/uji.env"; set +a; exec env HOST=127.0.0.1 PORT=$PORT IRIS_DIST="$ROOT/.rig/inst/$I/dist" node --import tsx server/main.ts ) >"$W/s.txt" 2>&1 & PIDS=$!
for _ in {1..60}; do curl -fsS -o /dev/null "http://127.0.0.1:$PORT/api/sehat?db=1" 2>/dev/null && break; sleep 0.5; done
cek "the site runs on it" "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/sehat?db=1")" 200
cek "and a fictional Admin signs in" "$(curl -s -o /dev/null -w '%{http_code}' -H 'content-type: application/json' -H "origin: http://localhost:$PORT" -d '{"nim":"999000000001","password":"999000000001rig"}' "http://localhost:$PORT/api/auth/assistant")" 200
kill $PIDS 2>/dev/null; PIDS=

$IRIS_UJI_PG psql -Xq -d "$IRIS_UJI_DB" -c 'drop schema rig cascade' 2>/dev/null; $IRIS_UJI_PG pg_dump -Fc "$IRIS_UJI_DB" >"$W/asli.dump"
bash "$UJI" reset >/dev/null 2>&1
IRIS_UJI_DUMP=$W/asli.dump bash "$UJI" reset >"$W/3.txt" 2>&1; cek "a dump that is not the rig's is refused" "$? $(grep -c 'not a dump of the rig' "$W/3.txt")" "2 1"
cek "and the copy is still there" "$(q 'select count(*) > 10 from asisten')" t
for db in iris iris_rig_1 postgres; do IRIS_UJI_DB=$db bash "$UJI" remove >"$W/4.txt" 2>&1; cek "database $db is refused" "$?" 2; done
bash "$UJI" remove </dev/null >"$W/5.txt" 2>&1; cek "remove asks first" "$? $(ada)" "1 1"
echo iris_uji_coba | bash "$UJI" remove >"$W/5.txt" 2>&1; cek "remove, with its name typed" "$? $(ada)" "0 0"
((BAD)) && tail -n 5 "$W"/*.txt; exit $BAD
