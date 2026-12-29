#!/usr/bin/env bash
# The test copy of IRIS on the lab PC: its own database, settings and service, fictional data only (DEPLOY.md section 10).
#
#   sudo uji.sh create     the role, the database from the dump, the settings file, the service
#   sudo uji.sh reset      the database again as in the dump (settings stay)
#   sudo uji.sh remove     the service, the database, the role and the settings (asks for the name first)
#
# The dump comes from the laptop: `rig/rig -i N dump golden.dump`. Anything else is refused: a dump without the rig's own
# record of migrations could be production's. The database's name has to start with iris_uji for the same reason.
# Tested against the rig's Postgres by rig/uji-coba.sh, which sets the IRIS_UJI_* values below.
set -euo pipefail

DB=${IRIS_UJI_DB:-iris_uji}
CODE=${IRIS_UJI_CODE:-/opt/iris-web-uji}
DUMP=${IRIS_UJI_DUMP:-/var/lib/iris-uji/golden.dump}
ENVFILE=${IRIS_UJI_ENV:-/etc/iris-web/uji.env}
UNIT=iris-web-uji
SYSTEMCTL=${IRIS_UJI_SYSTEMCTL:-systemctl}
HERE=$(cd "$(dirname "$0")" && pwd)

die() { echo "uji: $*" >&2; exit 2; }
pg() { ${IRIS_UJI_PG:-sudo -u postgres} "$@"; }
sql() { pg psql -X -q -v ON_ERROR_STOP=1 "$@"; }

# As the copy's Linux user, without this terminal. The dump and the migrations can be written by that user, so root never
# opens or runs them: psql starts a shell for a line with "\!", and a path can become a link to a file only root may read.
copy() { ${IRIS_UJI_AS:-runuser -u iris-uji -- setsid -w} "$@"; }

# And as the copy's own role, never as postgres: SQL that starts as postgres can always get back to it ("reset role").
# The password goes through the environment.
sendiri() {
  local url rest
  url=$(sed -n 's/^DATABASE_URL=//p' "$ENVFILE")
  [[ $url == "postgresql://$DB:"*"/$DB" ]] || die "$ENVFILE does not name the database $DB"
  rest=${url#"postgresql://$DB:"}
  local host=${rest#*@}
  host=${host%%/*}
  PGPASSWORD=${rest%%@*} PGHOST=${host%:*} PGPORT=${host##*:} PGUSER=$DB PGDATABASE=$DB copy "$@"
}

[[ $DB =~ ^iris_uji[a-z0-9_]*$ ]] || die "refusing the database '$DB': its name must start with iris_uji"

check_dump() {
  copy test -r "$DUMP" || die "the copy's user cannot read $DUMP (make it on the laptop: rig/rig -i N dump golden.dump)"
  local list
  list=$(copy pg_restore --list "$DUMP") || die "$DUMP is not a database dump"
  grep -q 'TABLE DATA rig migration' <<<"$list" || die "$DUMP is not a dump of the rig: refusing, it could hold real people"
}

load() {
  $SYSTEMCTL stop "$UNIT" 2>/dev/null || true
  pg dropdb --if-exists --force "$DB"
  pg createdb -O "$DB" "$DB"
  sendiri pg_restore --no-owner --no-acl --exit-on-error -d "$DB" "$DUMP"
  # The code here may be newer than the dump: apply what it does not have yet, each in its own transaction.
  local f name
  for f in "$CODE"/apps/web/drizzle/*.sql; do
    name=$(basename "$f")
    [[ $name =~ ^[0-9]{4}_[a-z0-9_]+\.sql$ ]] || die "a migration with an odd name: refusing"
    [[ -z $(sendiri psql -XAt -c "select 1 from rig.migration where name = '$name'") ]] || continue
    sendiri psql -X -q -1 -v ON_ERROR_STOP=1 -f "$f" -c "insert into rig.migration (name) values ('$name')" >/dev/null
    echo "applied $name"
  done
}

case ${1:-} in
  create)
    check_dump
    [[ ! -e $ENVFILE ]] || die "$ENVFILE exists: the copy is already there (use reset, or remove first)"
    pass=$(openssl rand -hex 24)
    # Through standard input, so the password is never on a command line.
    echo "drop role if exists $DB; create role $DB login password '$pass' connection limit 20;" | sql -d postgres
    host=127.0.0.1:${PGPORT:-$(sql -At -d postgres -c 'show port')}
    (
      umask 077
      sed -e "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://$DB:$pass@$host/$DB|" \
        -e "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -hex 32)|" \
        -e "s|^DATA_KUNCI=.*|DATA_KUNCI=$(openssl rand -base64 32)|" \
        -e "s|^REC_QR_SECRET=.*|REC_QR_SECRET=$(openssl rand -hex 32)|" \
        "$HERE/iris-web-uji.env.example" >"$ENVFILE"
    )
    load
    if [[ $SYSTEMCTL == systemctl ]]; then
      cp "$HERE/$UNIT.service" /etc/systemd/system/
      cp "$HERE/iris-uji.nft" /etc/iris-web/uji.nft
    fi
    $SYSTEMCTL daemon-reload
    $SYSTEMCTL enable --now "$UNIT"
    echo "the test copy is up on 127.0.0.1:8797"
    ;;
  reset)
    check_dump
    [[ -e $ENVFILE ]] || die "there is no test copy yet: uji.sh create"
    load
    $SYSTEMCTL start "$UNIT"
    echo "the test copy is as in the dump again"
    ;;
  remove)
    read -r -p "Removes the test copy's service, settings and database. Type $DB to go on: " answer || true
    [[ ${answer:-} == "$DB" ]] || { echo "nothing removed" >&2; exit 1; }
    $SYSTEMCTL disable --now "$UNIT" 2>/dev/null || true
    if [[ $SYSTEMCTL == systemctl ]]; then
      rm -f "/etc/systemd/system/$UNIT.service" /etc/iris-web/uji.nft
      nft delete table inet iris_uji 2>/dev/null || true
    fi
    $SYSTEMCTL daemon-reload
    pg dropdb --if-exists --force "$DB"
    sql -d postgres -c "drop role if exists $DB"
    rm -f "$ENVFILE"
    echo "removed; the code in $CODE and the dump are still there"
    ;;
  *) sed -n '2,8p' "$0"; exit 2 ;;
esac
