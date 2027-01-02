# Running IRIS web on the PC Server (Part B)

Status: **live.** `irisiotlab.com` has been served from this PC (one Node process, local Postgres, behind a
Cloudflare tunnel) since the cutover on 9 Nov 2026 02:12 WIB (section 6). A merge to `main` no longer updates
the site: run `deploy.sh` (section 4). Rolling back to Vercel and Neon is described in section 6.

Everything runs on this PC plus Cloudflare (tunnel, relay Worker, R2, domain). Vercel and Neon were used before the
cutover and are gone; where they still appear below, it is history.

## What runs

`server/supervisor.ts` starts several workers (`server/main.ts`, section 8a); each one is a Node process that serves
`dist/` (the built site) and the `api/` handlers,
applying `vercel.json`'s redirects, rewrites and headers itself (`server/rules.ts`), so the site answers
as it does on Vercel. It listens on `127.0.0.1:8787` only; `cloudflared` is the way in.
`GET /api/sehat` answers the host, the build and the number of background jobs (`?db=1` also checks
Neon, 503 when it does not answer).

Check any copy of the site against the live one (read-only): `node scripts/parity.mjs https://irisiotlab.com <url>`.
It compares every page, redirect, rewrite and header; the last run against the local server was 150 paths, 0 differences.

## 1. The PC (once)

```sh
# Node 24 (package.json wants 24.x; the PC has none and its dnf state file is unhappy, so use the
# official tarball, checked against nodejs.org's checksum). x86_64 Fedora 44.
cd /tmp && curl -fsSLO https://nodejs.org/dist/v24.19.0/node-v24.19.0-linux-x64.tar.xz
curl -fsSL https://nodejs.org/dist/v24.19.0/SHASUMS256.txt | grep node-v24.19.0-linux-x64.tar.xz | sha256sum -c -
sudo tar -xJf node-v24.19.0-linux-x64.tar.xz -C /opt && sudo ln -sfn /opt/node-v24.19.0-linux-x64 /opt/node24
/opt/node24/bin/node --version      # v24.19.0

# A user that owns the code and runs the server, with a read-only deploy key for GitHub.
sudo useradd --system --create-home --home-dir /var/lib/iris-web --shell /sbin/nologin iris-web
sudo install -d -o iris-web -g iris-web /opt/iris-web
sudo -u iris-web ssh-keygen -t ed25519 -N '' -C iris-web@pc -f /var/lib/iris-web/.ssh/id_ed25519
sudo -u iris-web sh -c 'ssh-keyscan github.com >> /var/lib/iris-web/.ssh/known_hosts'
sudo cat /var/lib/iris-web/.ssh/id_ed25519.pub
#   -> GitHub, EintsWaveX/iris-iot, Settings, Deploy keys, Add deploy key (leave "write access" off)
#   If the network blocks outbound port 22 ("ssh: connect to host github.com port 22: Connection refused"),
#   send GitHub traffic over port 443 instead (same deploy key). Run this before the clone, or any time later to fix a fetch.
sudo -u iris-web tee -a /var/lib/iris-web/.ssh/config >/dev/null <<'EOF'
Host github.com
  Hostname ssh.github.com
  Port 443
  User git
EOF
sudo -u iris-web chmod 600 /var/lib/iris-web/.ssh/config
sudo -u iris-web ssh -T -p 443 -o StrictHostKeyChecking=accept-new git@ssh.github.com   # "Hi EintsWaveX/iris-iot!"
sudo -u iris-web git clone git@github.com:EintsWaveX/iris-iot.git /opt/iris-web

# The secrets file. Fill every value from Vercel's Production env (Settings, Environment Variables).
sudo install -d -m 750 -o root -g iris-web /etc/iris-web
sudo install -m 640 -o root -g iris-web /opt/iris-web/apps/web/deploy/iris-web.env.example /etc/iris-web/env
sudo $EDITOR /etc/iris-web/env

# The service, and the one command the deploy script may run as root.
sudo cp /opt/iris-web/apps/web/deploy/iris-web.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable iris-web
echo 'iris-web ALL=(root) NOPASSWD: /usr/bin/systemctl restart iris-web' | sudo tee /etc/sudoers.d/iris-web
sudo visudo -cf /etc/sudoers.d/iris-web

# Until the branch is merged, name it; the default (origin/main) has no server yet.
sudo -u iris-web /opt/iris-web/apps/web/deploy/deploy.sh origin/part-b-self-host
curl -s 'http://127.0.0.1:8787/api/sehat?db=1'
```

Until the branch is merged, clone it with `git clone -b part-b-self-host ...` and deploy with
`deploy.sh origin/part-b-self-host`. Run these on the PC itself, over SSH on the lab network or in a
terminal from the Konsol in the Server tab.

SELinux is enforcing on this PC. If the service will not start, `sudo ausearch -m avc -ts recent` shows what it denied.
Do this on a day with no practicum session; it does not touch the live site.

## 2. The tunnel (once)

`cloudflared` is not installed on the PC; one binary is enough. The login prints a link: open it in a
browser that is signed in to Cloudflare and pick `irisiotlab.com`.

```sh
sudo curl -fsSL -o /usr/local/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
sudo chmod 755 /usr/local/bin/cloudflared && cloudflared --version
cloudflared tunnel login
```

Then, as one paste (it computes the tunnel id itself):

```sh
cloudflared tunnel create iris-pc
cloudflared tunnel route dns iris-pc pc.irisiotlab.com
ID=$(cloudflared tunnel list -o json | python3 -c 'import sys,json; print([t["id"] for t in json.load(sys.stdin) if t["name"]=="iris-pc"][0])')
sudo install -d /etc/cloudflared
sudo cp ~/.cloudflared/$ID.json /etc/cloudflared/
sudo tee /etc/cloudflared/config.yml >/dev/null <<EOF
tunnel: $ID
credentials-file: /etc/cloudflared/$ID.json
ingress:
  - hostname: irisiotlab.com
    service: http://127.0.0.1:8787
  - hostname: pc.irisiotlab.com
    service: http://127.0.0.1:8787
  - service: http_status:404
EOF
sudo cloudflared service install
sudo systemctl enable --now cloudflared
```

Check from anywhere: `curl -s https://pc.irisiotlab.com/api/sehat` names the PC (`"host":"fedora"`).

## 2a. The Module 4 hunt scoreboard (hunt.irisiotlab.com)

Since 2026-11-10 the LoRa hunt runs on the internet instead of the PC's own hotspot: phones use their own
mobile data, and each group's phone makes the hotspot for its Beacon and Hunter. `modul4.service` listens on
`127.0.0.1:8080` only; the tunnel is the way in. Add one ingress entry **above** the catch-all and route DNS:

```sh
cloudflared tunnel route dns iris-pc hunt.irisiotlab.com
sudo sed -i '/- service: http_status:404/i\  - hostname: hunt.irisiotlab.com\n    service: http://127.0.0.1:8080' /etc/cloudflared/config.yml
sudo systemctl restart cloudflared
```

Do this only after the PC runs the bundle with the join-code hardening (`/roster.json` answers 403 without
`?k=`): the older scoreboard trusted the closed hotspot and would be open to the internet. Check from anywhere:

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://hunt.irisiotlab.com/roster.json    # 403
curl -s -o /dev/null -w '%{http_code}\n' https://hunt.irisiotlab.com/ringkas.json   # 403
curl -s -o /dev/null -w '%{http_code}\n' https://hunt.irisiotlab.com/               # 200
```

The scoreboard reads the real client address from `CF-Connecting-IP` (only when the socket itself is loopback),
and refuses the agent-only routes to anything that came through the tunnel.

## 2b. Postgres on the PC

Fedora 44 ships PostgreSQL 18.6, the version Neon runs, so a plain install is the newest one and a dump
restores cleanly. It listens on localhost only. First the install:

```sh
sudo dnf install -y postgresql-server postgresql-contrib age
sudo postgresql-setup --initdb
sudo systemctl enable --now postgresql
sudo grep -vE '^\s*(#|$)' /var/lib/pgsql/data/pg_hba.conf     # the 127.0.0.1 lines should say scram-sha-256
```

Then, as one paste, the app's role and database. The password is made here and written to a root-only file; it
is never typed or shown:

```sh
PASS=$(openssl rand -hex 24)
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
create role iris login password '$PASS';
create database iris owner iris encoding 'UTF8';
SQL
echo "postgresql://iris:$PASS@127.0.0.1:5432/iris" | sudo tee /etc/iris-web/database-url.local >/dev/null
sudo chown root:iris-web /etc/iris-web/database-url.local && sudo chmod 640 /etc/iris-web/database-url.local
unset PASS
```

A trial copy of the live data (reads Neon, touches nothing that serves the site). `pg_dump` needs the
unpooled address, so the script drops `-pooler`:

```sh
NEON=$(sudo grep '^DATABASE_URL=' /etc/iris-web/env | cut -d= -f2- | sed 's/-pooler//')
pg_dump -Fc --no-owner --no-acl "$NEON" -f /tmp/iris.dump
sudo -u postgres pg_restore --no-owner --no-acl --role=iris -d iris < /tmp/iris.dump
sudo -u postgres psql iris -tAc "select count(*) from audit"      # about what Neon has
rm -f /tmp/iris.dump
```

The server talks to `DATABASE_URL` with plain node-postgres (`src/lib/db.ts`; the Neon WebSocket driver was
removed once Neon was gone). Rehearsed on 8 Nov against a restored copy of
production on PostgreSQL 18.4: 119 tables, the same row counts, the lab clock answering in 6 to 9 ms
(8 queries per call) where Neon from this PC would take about 0.65 s.

## 2c. Nightly backups

A dump at 02:00 WIB, kept 14 days on the PC (`/var/lib/iris-backup`), and the same dump encrypted with the
existing age key and uploaded to R2. Without the R2 half, losing the PC's disk loses everything, so do not
cut over before one upload has been seen. In Cloudflare: R2, create the bucket `iris-backups`, create an API
token with Object Read & Write on that bucket only, and add a lifecycle rule deleting objects after 30 days. That token lies
on this PC and may delete, so also add a **bucket lock** of 30 days (the bucket, Settings, Bucket lock rules): then nobody
who takes over the PC can remove the copies.

```sh
sudo cp /opt/iris-web/apps/web/deploy/iris-backup.service /opt/iris-web/apps/web/deploy/iris-backup.timer /etc/systemd/system/
sudo install -m 600 -o root -g root /opt/iris-web/apps/web/deploy/backup.env.example /etc/iris-web/backup.env
sudo $EDITOR /etc/iris-web/backup.env        # R2_ACCOUNT_ID, R2_KEY_ID, R2_SECRET (see its comments)
sudo systemctl daemon-reload && sudo systemctl enable --now iris-backup.timer
sudo systemctl start iris-backup.service && sudo journalctl -u iris-backup -n 5 --no-pager   # "backup ok"
```

`backup.sh` refuses a dump with fewer than 50 tables of data or under 50 KB (the service then shows as
failed), writes under a `.partial` name and renames only when it checks out, and keeps the newest 14. Neither the database's
password nor the R2 key appears on a command line, where every user of the PC could read it.
Tested locally (success, refusal on an empty database, retention, restore matching row for row); the R2
upload works (a dump every night since 8 Nov). To restore, on any machine with the age key:

```sh
age -d -i ~/.iris-backup/age-key.txt iris-2026-11-09T1900Z.dump.age > iris.dump
createdb iris_restored && pg_restore --no-owner --no-acl -d iris_restored iris.dump
```

`restore-drill.sh` does the same into a throwaway database, prints what came back (tables, indexes, foreign keys,
row counts, the audit sequence) and deletes everything it made: `bash restore-drill.sh iris-<stamp>.dump.age`.
Run it on a machine that has the key, not on the PC. First run on 9 Nov 2026 with the 02:01 backup: restored with
no errors, 119 tables, 261 indexes, 132 foreign keys, 14,336 audit rows. Run it again before deleting Neon.

### Who is told when something fails

Two watchers outside the PC, since a PC that is off tells nobody:

| Watcher                                           | Sees                                                                                                            | Tells                                                      |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| GitHub, `.github/workflows/smoke.yml`, every hour | the site or its database does not answer, last night's backup is missing (30 hours), the disk is over 90 % full | an email to whoever last changed the schedule in that file |
| Cloudflare, Tunnel Health Alert                   | the tunnel loses its connections: the PC is off or has no internet                                              | an email to the address given there                        |

GitHub may start a check late, by hours at times, so it is for backups and the disk; Cloudflare's is for an outage. Turn it on once:
Cloudflare dashboard, Alerts, Platform Notifications, Create a Notification, Tunnel Health Alert, tunnel `iris-pc`, email.
The same facts, with numbers, are in ZSH (Ringkas and Sistem). What GitHub asks: `/api/sehat?db=1&jaga=1`.

## 2d. The Module 4 quiz game (games.irisiotlab.com)

The Kahoot-style Tes Awal quiz for Module 4 runs inside this same server (`server/kuis.ts`, a WebSocket at
`/kuis/ws`), so it needs no new service and no new port: `games.irisiotlab.com` is just a second tunnel
hostname pointing at the same `127.0.0.1:8787`. Add one ingress entry **above** the catch-all and route DNS:

```sh
cloudflared tunnel route dns iris-pc games.irisiotlab.com
sudo sed -i '/- service: http_status:404/i\  - hostname: games.irisiotlab.com\n    service: http://127.0.0.1:8787' /etc/cloudflared/config.yml
sudo systemctl restart cloudflared
```

Then the Website Upgrade (or `deploy.sh`) as usual: the page, the socket and the sign-in hand-over all ship in
the one build. Check from anywhere:

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://games.irisiotlab.com/                       # 200, the game page
curl -s -o /dev/null -w '%{http_code}\n' https://games.irisiotlab.com/dashboard              # 302, back to /
curl -s -o /dev/null -w '%{http_code}\n' -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==' https://games.irisiotlab.com/kuis/ws   # 403: a socket needs a browser's Origin and a session
```

- The games host has its **own cookie** (`__Host-iris_session` is host-only, so the main site's is not sent). A person
  opening the link from the Konsol or the Module 4 page arrives signed in through a one-minute, single-use
  ticket in the link; anyone typing the address signs in on the site's own sign-in page, served on that host.
- The game exists only while a **Module 4** session is running. A room is kept in memory and saved to
  `pengaturan` (`kuis_<sesiId>`, no migration) a moment after each change, so a restart (a Website Upgrade, say)
  brings the room back **paused** and the host presses Lanjutkan. A deploy mid-game is therefore safe but visible.
- `IRIS_HOST_KUIS=<host>` names one more host that behaves as the games host (only for tests or a second domain).
- Cloudflare keeps an idle WebSocket open for about 100 seconds; the page pings every 15 seconds.

## 3. Gates before the cutover

All against `https://pc.irisiotlab.com`, while the real site is still on Vercel:

1. `node scripts/parity.mjs https://irisiotlab.com https://pc.irisiotlab.com` shows 0 differences.
2. Sign in as an Asisten and as a Praktikan, open a live page: the live-update socket reaches
   `konsol.irisiotlab.com`, no CSP errors in the console. (Sign-in cookies are tied to the host, so test
   on `pc.irisiotlab.com` itself.)
3. **Speed.** Measured on the PC on 8 Nov 2026, one `select 1` to Neon takes about 75 to 90 ms (the first
   connection 0.3 s), against about 1 ms from Vercel and well under 1 ms to a Postgres on this PC. A page that
   runs ten queries one after the other would cost about a second more over Neon. Decided: the database moves
   onto the PC (section 2b) in the same window as the site, so the gate is passed by not crossing the network.
   After the move, time the busy endpoints (session view, Dasbor, live session, sign-in) against Vercel's.
4. The PC agent's heartbeat and the relay's minute call both go to `irisiotlab.com`, so they follow the
   record you move in step 6. Nothing to change on the agent.
5. Re-run the leak audit (`leak_api`, `idor_probe`, `leak_pages`, the bundle scan) on this commit.

## 4. Deploying a new commit

`sudo -u iris-web /opt/iris-web/apps/web/deploy/deploy.sh [git-ref]` fetches, builds next to the live
copy, swaps it in and then replaces the workers one at a time (section 8a), so the site keeps answering. A failed
build stops before touching the running site. Roll back by deploying the previous ref. A worker lets background
jobs finish for up to 60 s before it leaves. While the unit still starts the old single process (before section
8a's one-time step), the last step is a plain `systemctl restart` as before.

Since 10 Nov 2026 the same thing is a button: the Pencipta's **Website Upgrade** card on the Server page
(section 7). Use it instead of SSH once it is installed.

## 5. Differences from Vercel to know about

- **No edge caching.** Vercel cached the few API answers that send `s-maxage`; here every request reaches
  the process (and Neon). If a hot endpoint shows up in the speed gate, add a Cloudflare Cache Rule for its path.
- **No compression at the origin.** Cloudflare compresses at its edge.
- **Request bodies stop at 4.5 MB**, the same limit as Vercel, so a handler sees the same thing.
- The client IP is taken from `cf-connecting-ip` (`IRIS_PERCAYA_CF=1`, set in the unit). That is safe only
  because the server listens on 127.0.0.1 and nothing but `cloudflared` can reach it.
- A restart or a crash takes the site down until systemd brings it back (about 3 s). A PC outage takes
  the site and the robot down together; the laptop standby (not built yet) covers the site only.

## 6. Cutover (done 9 Nov 2026 02:12 WIB; kept for a redo or a second site)

State before: gates 1 to 5 pass; one backup has reached R2; PR #127 is deployed and the SeeLabs seals read
`g1 0 | g2 23`. `/etc/iris-web/env` on the PC holds the same `DATA_KUNCI`, its own `SESSION_SECRET` (everyone
signs in once), `KONSOL_RELAY_SECRET`, `BUNDEL_TERBIT`, and a `DATABASE_URL` that points at the **local**
database. The Neon address is kept in `/etc/iris-web/env.neon`; check which is which before copying anything:
`sudo sed -n 's/^DATABASE_URL=.*@\([^/:?]*\).*/\1/p' /etc/iris-web/env /etc/iris-web/env.neon` prints only host names.

What the first attempt (8 Nov, rolled back) taught:

- Until the data copy is fresh, the PC answers from its own old snapshot, while the agent keeps talking to
  whatever the apex points at. Konsol commands queued on the PC's copy never reach the agent.
- The Konsol stores a transcript of everything it shows (up to 64 KB). Never print a secret there; set one with
  a silent paste (`read -rs`) and compare fingerprints (`sha256sum | cut -c1-12`) instead.
- The Konsol drops whenever `cloudflared` restarts and closes after 10 idle minutes. Run multi-step PC work as
  a detached `systemd-run` job and read it with `journalctl -u <unit>`.
- The tunnel's `ingress` must list the apex (section 2), or the apex answers 404.

The order that worked:

1. **Share the secrets while the old host still serves.** Make each value on the laptop straight into the
   clipboard (PowerShell: `$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $K = ($b | % { $_.ToString('x2') }) -join ''; Set-Clipboard $K`).
   `KONSOL_RELAY_SECRET`: the `iris-konsol` Worker (Rotate, Deploy), Vercel (edit, redeploy; needs the owner's
   2FA), then the PC. `BUNDEL_TERBIT`: both GitHub repos and the PC (Vercel only if you may roll back to it).
   The PC step is silent: `sudo bash -c 'read -rsp "paste: " S; echo; [ "${#S}" -eq 64 ] && sed -i "s|^NAME=.*|NAME=$S|" /etc/iris-web/env && systemctl restart iris-web'`.
2. **Take a fresh copy** as a detached job: stop the site, `pg_dump -Fc` Neon (address from `env.neon`, minus
   `-pooler`), restore into a new database `iris_new`, compare the table count and `select count(*) from audit`
   with Neon, and only then rename `iris` to `iris_old` and `iris_new` to `iris`; start the site. A failure at
   any step leaves the old local copy in place.
3. **Move the address.** Edit the `irisiotlab.com` record from A to a **proxied** CNAME to
   `<tunnel-id>.cfargotunnel.com`. Leave `www` until a Cloudflare redirect rule replaces Vercel's.
4. **Check:** `curl https://irisiotlab.com/api/sehat?db=1` names the PC; the agent's heartbeat in
   `/api/server/<id>` is seconds old; the PC Server Console opens; `scripts/check-seals.ts` reads 23 of 23.

**Rolling back.** Writes now go to the local database, so first `pg_dump -Fc` the local `iris`, `pg_restore
--clean --if-exists` into Neon, put the Neon `DATABASE_URL` back in the env of whatever serves, then edit the
apex record back to A `76.76.21.21` (DNS only). Leave Neon untouched until after the first real test day.

After a clean week: delete the Neon project, drop `iris_old`, delete `env.neon` and `env.before-secrets`, move
Blob files to R2, stop Vercel deploying on push, cancel Vercel Pro. `.github/workflows/backup.yml` (it dumps
Neon) is disabled since 9 Nov. From now on a merge to `main` does not update the site: run `deploy.sh` (section 4).

## 7. The Website Upgrade button (once)

The Server page has a card, for the Pencipta only, with **Check for Updates**, **Hold to Upgrade**
and a list of earlier builds to **Go Back to**. It replaces typing section 4 over SSH or in the Konsol.

How it works, and why it is built this way. The web process is sandboxed (`ProtectSystem=strict`,
`NoNewPrivileges`), so it cannot run git, npm or sudo, and it should not be able to. It only writes one request
file into `/var/lib/iris-web/upgrade/`. `iris-upgrade.path` sees the file and starts `iris-upgrade.service`, which
runs `upgrade-job.mjs` as `iris-web` outside the sandbox. The job moves the request away first (so it runs once),
runs `deploy.sh`, waits for `/api/sehat` to answer with the new commit, and writes `status.json`, `log.txt`,
`latest.json` and `releases.json` for the card to read. The only privilege involved is the one sudoers line
section 1 already added (`systemctl restart iris-web`).

- **A bad build undoes itself.** If the new build fails to build, or does not answer with its commit within 40 s,
  the job deploys the build that was running and says so on the card.
- **Rollback only goes to builds that ran through the button, and that still have it.** The history starts
  when the first upgrade through the button seeds the build it replaced, so rolling back can never remove the
  button or the API it talks to (the check is that `apps/web/deploy/upgrade-job.mjs` exists in that commit).
  A rollback rebuilds that commit, so it takes the same two to four minutes as an upgrade; the broken build keeps
  serving until the old one is ready.
- **No upgrade during an exam or a practicum session.** The build uses the PC hard for a few minutes, so the card
  refuses while a real exam room is in `prep`, `parts` or `spin`, or a practicum session is running. A rollback and
  a check are never refused for that reason, because a rollback is needed most when something broke.
- **Database changes are not rolled back.** A build that came with a migration keeps its migration applied;
  migrations here are applied by hand and are additive, so the older build runs on the newer schema. Check
  that before going back across one.
- **Versions have names.** `apps/web/src/lib/versi.ts` holds the site's version; raise it with every release and tag the
  merge commit the same (`v2.1.0`). The job reads that file out of each commit, so the card lists versions and shows the
  commit only as small print. A commit from before v2 is called v1.
- Every request is audited (`web_upgrade`: who, which action, which build).

Install once on the PC, in the Konsol or over SSH, after the commit that adds the button has been deployed the old
way (section 4). It needs a quiet moment because it restarts the site (about 3 s) to apply the new unit:

```sh
sudo install -d -m 755 -o iris-web -g iris-web /var/lib/iris-web/upgrade
cd /opt/iris-web/apps/web/deploy
sudo cp iris-web.service iris-upgrade.service iris-upgrade.path /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now iris-upgrade.path
sudo systemctl restart iris-web
systemctl is-active iris-upgrade.path           # active
curl -s 'http://127.0.0.1:8787/api/sehat'       # the site is back
```

Then open the Server page, press **Check for Updates** and read the log underneath: `Up to date.` or a list of
newer commits means the whole chain works (card, request file, path unit, job). The first **Hold to Upgrade**
adds the running build to the history so there is something to go back to. If the card says it is not set up, the
folder is missing or the site was not restarted after the new unit was copied (`ReadWritePaths`).

Nothing here needs a new secret. To remove it: `sudo systemctl disable --now iris-upgrade.path`, and delete the
unit files and `/var/lib/iris-web/upgrade`.

## 8. Measuring (real-time upgrade)

Every change to speed is judged against numbers taken before it. Four tools, all read-only on the live site.

**What the server says about itself.** `GET /api/sehat` (public) shows the build, uptime, background jobs, the
database pool (`kolam`: total, idle, waiting), open sockets per live hub (`soket`) and the event-loop delay
(`jedaLoopMs`, p99 over 100 ms means something held the process). With a token it also shows, per route, how many
requests, how many failed, p50/p95/p99 in ms, and how many database queries each one ran and how long they took:

```sh
# once: put a token in /etc/iris-web/env as IRIS_METRIK_TOKEN (16+ characters, silent prompt), restart the site
curl -s -H "x-metrik: $IRIS_METRIK_TOKEN" 'http://127.0.0.1:8787/api/sehat?metrik=1'            # read
curl -s -H "x-metrik: $IRIS_METRIK_TOKEN" 'http://127.0.0.1:8787/api/sehat?metrik=1&ulang=1'    # read, then start a fresh window
```

A percentile of `-1` means over 5 s. Set `IRIS_LAMBAT_MS=200` to log every answer slower than that.

**The database.** Turn on `pg_stat_statements` once (it needs a Postgres restart, so do it at a quiet moment):

```sh
sudo -u postgres psql -Atc "show shared_preload_libraries"      # note what is there, keep it and add the new name
sudo -u postgres psql -c "alter system set shared_preload_libraries = 'pg_stat_statements'"   # append to any existing list
sudo systemctl restart postgresql
sudo -u postgres psql -d iris -c "create extension if not exists pg_stat_statements"
```

(The file is piped through `cat` because the `postgres` user cannot read `/opt/iris-web`; `psql -f` would say
"permission denied". The same goes for applying a migration:
`sudo cat /opt/iris-web/apps/web/drizzle/00NN_name.sql | sudo -u postgres psql -d iris -v ON_ERROR_STOP=1`.)

Then take the baseline (cache hit ratio, connections, biggest tables, sequential-scan-heavy tables, unused indexes,
the settings that matter, top 20 statements by total time):

```sh
sudo cat /opt/iris-web/apps/web/deploy/baseline-db.sql | sudo -u postgres psql -d iris > ~/db-baseline-$(date +%F).txt
```

**The web as a visitor sees it** (from a laptop; use `http://127.0.0.1:8787` on the PC for the server alone):
`node scripts/baseline-web.mjs https://irisiotlab.com --runs 5 --out perf/web-baseline-<date>.json` records, for
eight pages, TTFB, first-load bytes, number of stylesheets and scripts, and whether a repeat visit is a 304.

**Real-time fan-out** (`scripts/fanout.mjs`): opens N listener sockets, announces unique topics, and times every
socket hearing each one (p50/p95/p99/max, missing deliveries, connect time). On a live host it needs `--allow-live`
and refuses during class hours (06:00 to 21:00 WIB, Monday to Saturday) unless `--force`. The secret only ever comes
from an environment variable:

```sh
node scripts/fanout.mjs --url ws://127.0.0.1:8787/siaran --sockets 1000 --hold 30           # connections only
FANOUT_SECRET=... node scripts/fanout.mjs --url wss://HOST/siaran --emit bearer --emit-url https://HOST/siaran/kirim   --sockets 1000 --rounds 20 --out perf/fanout-<name>.json --allow-live
```

**Rooms mode** (phase 7). The same measurement inside one session room or exam room. The script signs the room
tickets itself with `KONSOL_RELAY_SECRET` (read from the environment, never an argument), socket 0 is the sender and
puts one frame per round into the room (a `tel` board reading, or a seat's `kemajuan`), the others listen. No API route
and no database take part, so the numbers are the room hub's own. Use a room number no real session has, so no real page
joins it. `--url` is the base only; the room's path is added:

```sh
# on the PC, the server alone (no tunnel): the source of truth for the hub itself
export KONSOL_RELAY_SECRET=...   # the same value as in /etc/iris-web/env; set it by hand in your shell, not on a command line
node scripts/fanout.mjs --url ws://127.0.0.1:8787 --room aliran/sesi-999001 --sockets 1000 --rounds 20 --out perf/rooms-pc-1000.json
node scripts/fanout.mjs --url ws://127.0.0.1:8787 --room ujian/rec-999001 --sockets 300 --rounds 20 --out perf/rooms-ujian-pc-300.json
# from a laptop, through Cloudflare: what a visitor sees (outside class hours)
node scripts/fanout.mjs --url wss://irisiotlab.com --room aliran/sesi-999001 --sockets 1000 --rounds 20 --allow-live --out perf/rooms-edge-1000.json
```

An exam room takes at most 200 rounds, one every 1.6 s (a seat may send one progress frame per 1.5 s). The 1,000-page
proof is two runs together: the topic hub with 1,000 sockets (`--emit metrik`, as above) and a session room with a few
hundred, started in two terminals, with `/api/sehat?klaster=1` watched for event-loop lag and worker memory.

Baselines taken so far are in `apps/web/perf/`.

**Live rooms and the lab clock in this server** (real-time upgrade, phase 2b). The session rooms (`/aliran/sesi-<id>`,
`/aliran/pc`) and the exam rooms (`/ujian/rec-<id>`) live in the server process, with the same tickets and the same
who-sees-what rules as the Worker's rooms. A page's ticket request now answers with this server's address
(`wss://<host>/aliran/...`); three failed connects in a row make the page ask for the Worker's address (`?lama=1`)
for a while. The lab clock also runs in the server, two seconds into every minute (starts sessions at their
attendance clock, ends them at their cap with no page open, announces it).

| Variable                | Default | What it does                                                                         |
| ----------------------- | ------- | ------------------------------------------------------------------------------------ |
| `IRIS_RUANG_HUB=0`      | on      | tickets point at the Worker again (rollback, then restart the service)               |
| `IRIS_RUANG_SOKET_MAKS` | 5000    | sockets in all rooms together                                                        |
| `IRIS_JAM_LAB=0`        | on      | leaves the lab clock to the Worker's minute cron                                     |
| `IRIS_RELAY_LAMA=0`     | on      | stops every POST to the Worker (topics and rooms); do it only after a few quiet days |

The Worker's cron and the server's timer can both run: the minute is claimed in one SQL statement, so it runs once.
After a week without trouble, `IRIS_RELAY_LAMA=0` is the last step; the Worker stays for Konsol, TP files and as a
fallback. `/api/sehat` shows `soket.ruang` next to `soket.siaran`.

`IRIS_PANTAU_QR=0` turns off the server reading a QR wall's Google Form sheet every 2.5 s while a page watches it (pages are told with the `recqr` topic; with it off they ask every 20 s).

## 8a. Several workers (real-time upgrade, phase 3)

The site runs as a **supervisor** and N **workers** on this one machine. The supervisor (`server/supervisor.ts`)
is thin: it loads none of the site, so it keeps running while a deploy replaces every worker under it. Each worker
(`server/main.ts`) answers requests and holds sockets; the supervisor hands them connections round-robin.

What the supervisor keeps, so that several workers behave like one server (`server/klaster/`):

- the **order** of live-update messages (every worker applies the same numbered stream, so a page that reconnects to
  another worker, or after a deploy, is told only what it missed);
- the **roster** of the rooms (who is connected on which worker, so "Panitia online" and "2 are looking at your
  group" count everybody);
- tickets **used once** (a ticket works once on the whole site, not once per worker);
- the **leader**: one worker at a time runs what must exist once (the lab clock, the quiz game, the QR sheet
  watch). The newest code leads; the others pass what concerns it along (the quiz socket goes to the leader's own
  door on 127.0.0.1).

**One-time step** (a restart, so not during class hours; deploys stop restarting the service after it):

```sh
sudo cp /opt/iris-web/apps/web/deploy/iris-web.service /etc/systemd/system/ && sudo systemctl daemon-reload
sudo systemctl restart iris-web
journalctl -u iris-web -n 20 --no-pager        # "[supervisor] up: 4 worker(s)", then "[server] worker 1 leads"
curl -s 'http://127.0.0.1:8787/api/sehat?klaster=1'   # one line per worker: gen, pid, sockets, pool, event-loop delay, leader
```

**Copy the unit again whenever it changed in the repository.** Since 29 December 2026 it no longer has the line
`EnvironmentFile=-…/.build-sha`: systemd reads such a file as root, in a folder the site can write, so a link there could
have handed over any root-only file. The server reads the build's name itself now.

The new unit starts `server/supervisor.ts`, gives the service a `/run/iris-web` folder (the supervisor writes
`supervisor.json` there for `deploy.sh`) and raises `LimitNOFILE` to 65536. **Changing `/etc/iris-web/env` still
needs `sudo systemctl restart iris-web`**: the supervisor reads it once at start, and workers inherit it.

**A deploy now:** `deploy.sh` builds, writes `.build-sha`, and sends `SIGHUP` to the supervisor (the same user, no
sudo). For each old worker the supervisor starts a new one on the new code, waits until it is listening, moves the
leader's duties to new code, then tells the old one to drain (it closes its sockets with 1001, so pages reconnect to a
live worker at once, and finishes the requests in flight) and waits for it to leave. The site never has fewer workers
than it started with, so the `connection refused` gap is gone. A new worker that does not become ready within 90 s stops
the roll and leaves the old workers serving; `deploy.sh` then reports that the workers did not all come up. When the
supervisor's own files changed (`server/supervisor.ts` and `server/klaster/*`), `deploy.sh` restarts the whole service
that once.

| Variable        | Default                  | What it does                                                             |
| --------------- | ------------------------ | ------------------------------------------------------------------------ |
| `IRIS_PEKERJA`  | half the cores, 2 to 4   | workers; `0` runs one plain process, the way the site ran before workers |
| `IRIS_DB_TOTAL` | 40                       | database connections for all workers together (split evenly, 8 at least) |
| `IRIS_DB_POOL`  | split of `IRIS_DB_TOTAL` | one worker's own pool; setting it overrides the split                    |

During a roll there is one more worker than usual for a short time, so keep `IRIS_DB_TOTAL` (plus the lab's other
connections) well under Postgres's `max_connections` (section 9). Rollback to the old single process: `IRIS_PEKERJA=0`
in `/etc/iris-web/env`, then `sudo systemctl restart iris-web`.

**Drill** (on the PC or a laptop, no database needed, listens on 127.0.0.1:18787 only):
`cd apps/web && node --import tsx scripts/uji-klaster.mjs` starts the real supervisor with 3 real workers and checks
the stream, the rooms, a rolling restart under constant requests, and a killed leader. Run it after any change in
`server/klaster/`, `server/hub/` or `server/main.ts`. On Windows add `NODE_CLUSTER_SCHED_POLICY=rr`.

`/api/sehat?klaster=1` lists the workers; `?metrik=1` adds up all workers' route numbers (`pekerja` says how many
answered); `ulang=1` starts every worker's window over.

## 9. Tuning Postgres for this PC

A stock Postgres is set for a small machine. These values suit a PC with plenty of RAM and an SSD that runs Postgres
beside the site, `cloudflared` and the lab services. Sizes come from the RAM: take **RAM = 16 GB** here and scale the
three memory lines for another machine (the second server will have more).

| Setting                        | Value              | Why                                                                                            |
| ------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------- |
| `shared_buffers`               | 25% of RAM (4 GB)  | Postgres's own cache of table and index pages                                                  |
| `effective_cache_size`         | 60% of RAM (10 GB) | tells the planner the OS also caches; no memory is reserved                                    |
| `work_mem`                     | 16 MB              | per sort or hash in a query; the report queries sort a little                                  |
| `maintenance_work_mem`         | 512 MB             | index builds and vacuum                                                                        |
| `random_page_cost`             | 1.1                | an SSD reads a random page almost as fast as a sequential one                                  |
| `effective_io_concurrency`     | 200                | SSD                                                                                            |
| `wal_compression`              | on                 | smaller WAL for the heartbeat and telemetry writes                                             |
| `checkpoint_completion_target` | 0.9                | spreads checkpoint writes                                                                      |
| `max_wal_size`                 | 2 GB               | fewer forced checkpoints under bursts                                                          |
| `track_io_timing`              | on                 | read and write time per query in `pg_stat_statements`                                          |
| `max_connections`              | 200                | the site's workers share `IRIS_DB_TOTAL` (40 by default); leave room for a roll's extra worker |

```sh
sudo -u postgres psql <<'SQL'
alter system set shared_buffers = '4GB';
alter system set effective_cache_size = '10GB';
alter system set work_mem = '16MB';
alter system set maintenance_work_mem = '512MB';
alter system set random_page_cost = 1.1;
alter system set effective_io_concurrency = 200;
alter system set wal_compression = on;
alter system set checkpoint_completion_target = 0.9;
alter system set max_wal_size = '2GB';
alter system set track_io_timing = on;
alter system set max_connections = 200;
SQL
sudo systemctl restart postgresql      # shared_buffers and max_connections need a restart; do it at a quiet moment
```

`denyut` (a row per PC beat) and `telemetri_log` are inserted and pruned all day, so their dead rows pile up fast.
Make autovacuum visit them sooner:

```sh
sudo -u postgres psql -d iris <<'SQL'
alter table denyut set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);
alter table telemetri_log set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);
SQL
```

After a restart, check with `show shared_buffers;` and run section 8's database baseline again to compare the cache hit
ratio and the top statements. With several workers (section 8a) `IRIS_DB_TOTAL` is the number to keep under
`max_connections` minus a margin; it is split between the workers.

## 10. The test copy (uji.irisiotlab.com)

A second IRIS beside the site, for trying a change before it is installed. It has its own user (`iris-uji`), code
(`/opt/iris-web-uji`), settings (`/etc/iris-web/uji.env`), database (`iris_uji`) and port (8797), and **fictional data
only**: `uji.sh` refuses any dump that was not made by the rig. It has no relay, no storage and no publish secret, so it
has no Konsol and reaches nothing of production. The logins are the rig's (`docs/maintainers/RIG.md`), which is why it must
stay behind Cloudflare Access.

On the laptop, make the data and send it over (any rig instance will do; `golden` is the plain one):

```sh
rig/rig -i 4 up --from=golden && rig/rig -i 4 dump golden.dump && rig/rig -i 4 down
scp golden.dump <you>@<pc>:/tmp/
```

On the PC, once, with root's own copy of the code (section 12, "Root's own copy"):

```sh
sudo useradd --system --create-home --home-dir /var/lib/iris-uji --shell /sbin/nologin iris-uji
sudo install -m 640 -o root -g iris-uji /tmp/golden.dump /var/lib/iris-uji/golden.dump && rm /tmp/golden.dump
sudo install -d -o iris-uji -g iris-uji /opt/iris-web-uji
sudo -u iris-uji ssh-keygen -t ed25519 -N '' -C iris-uji@pc -f /var/lib/iris-uji/.ssh/id_ed25519
sudo cat /var/lib/iris-uji/.ssh/id_ed25519.pub     # GitHub, Settings, Deploy keys: add it, read only
sudo -u iris-uji sh -c 'ssh-keyscan -p 443 ssh.github.com >> /var/lib/iris-uji/.ssh/known_hosts'
sudo -u iris-uji git clone ssh://git@ssh.github.com:443/EintsWaveX/iris-iot.git /opt/iris-web-uji
echo 'iris-uji ALL=(root) NOPASSWD: /usr/bin/systemctl restart iris-web-uji' | sudo tee /etc/sudoers.d/iris-uji
sudo visudo -cf /etc/sudoers.d/iris-uji

sudo install -m 755 -o root -g root /root/iris-iot/apps/web/deploy/uji.sh /usr/local/sbin/iris-uji
cd /root/iris-iot/apps/web && sudo deploy/uji.sh create          # the database, the settings, the firewall rule, the service
```

**Trying a branch** (this is also the first build, so run it right after `create`; the service waits for it):

```sh
sudo -u iris-uji env IRIS_UNIT=iris-web-uji PORT=8797 /opt/iris-web-uji/apps/web/deploy/deploy.sh origin/<branch>
sudo iris-uji reset     # when the branch has a migration, or to start clean
curl -s 'http://127.0.0.1:8797/api/sehat?db=1'
```

`iris-uji` is a root-owned copy of the site's own `uji.sh` (install it again when that file changes): root never runs a
script from the copy's checkout, which the branch under test could change. The dump and the branch's migrations are opened
and run by the copy's own user and database role, so neither can act as root or as the superuser. `uji.nft` lets that user
reach only Postgres, its own port and DNS on this PC: the real site and the Hunt trust whoever asks from this PC.

`reset` puts the data back as in the dump and applies the migrations the code has and the dump lacks. `iris-uji remove` takes the
service, the database, the role and the settings away after its name is typed; the code and the dump stay.

**The way in.** First Cloudflare Zero Trust, Access, Applications: a self-hosted application on `uji.irisiotlab.com` that
allows the owner's email only. Only then the route, above the catch-all:

```sh
cloudflared tunnel route dns iris-pc uji.irisiotlab.com
sudo sed -i '/- service: http_status:404/i\  - hostname: uji.irisiotlab.com\n    service: http://127.0.0.1:8797' /etc/cloudflared/config.yml
sudo systemctl restart cloudflared
curl -s -o /dev/null -w '%{http_code}\n' https://uji.irisiotlab.com/     # 302, to the Access sign-in, never 200
```

**This PC on the copy's Server page** (optional). In the copy: Server, Daftarkan Server, name it "PC Server P313 · Uji", then:

```sh
sudo install -d -m 700 -o iris-uji -g iris-uji /var/lib/iris-uji/agent
sudo -u iris-uji env IRIS_AGENT_CONFIG=/var/lib/iris-uji/agent/config.json \
  python3 /opt/iris-agent/agent.py enroll --kode <kode> --token <token> --server http://127.0.0.1:8797
sudo cp /opt/iris-web-uji/apps/web/deploy/iris-agent-uji.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now iris-agent-uji
```

That second agent only watches: `iris-uji` has no sudo rules, so commands pressed in the copy fail instead of touching the
PC. A `reset` forgets the enrolment; register it again after one.

What was tested: `rig/uji-coba.sh` runs `create`, `reset` and `remove` against the rig's Postgres and signs in to the site on
that database; the firewall rule ran in a network of its own. The two units, the tunnel, Access and the second agent have not run on the PC yet.

## 11. The SeeLabs gate (seelabs.irisiotlab.com)

Asisten outside campus reach SeeLabs through this PC, one person at a time (DECISIONS 54). It is part of `iris-web`: the
same server answers `seelabs.irisiotlab.com` with the gate and nothing of IRIS (`server/gerbang/`). It is **off** until
somebody with the full right switches it on in Penilaian, Periksa SeeLabs, Atur.

**Only after whoever runs SeeLabs has agreed.** Tell them that sign-ins and pages pass through this PC and Cloudflare.

1. Migration `0083_seelabs_giliran.sql`, by hand like the others.
2. Can the PC reach SeeLabs, and does Node trust its certificate? On the PC:
   `sudo -u iris-web node -e "fetch('https://seelabs.telkomuniversity.ac.id/').then(r=>console.log(r.status),e=>console.log(e.cause?.code??e))"`
   prints `200`. `UNABLE_TO_VERIFY_LEAF_SIGNATURE` means SeeLabs leaves out a certificate of its chain: give that one to
   Node with `NODE_EXTRA_CA_CERTS=/etc/iris-web/seelabs-ca.pem` in the unit. Never switch the check off.
3. The tunnel, one entry **above** the catch-all:

```bash
cloudflared tunnel route dns iris-pc seelabs.irisiotlab.com
sudo sed -i '/- service: http_status:404/i\  - hostname: seelabs.irisiotlab.com\n    service: http://127.0.0.1:8787' /etc/cloudflared/config.yml
sudo systemctl restart cloudflared
```

4. In Cloudflare, one Configuration Rule for `https://seelabs.irisiotlab.com/*`: Rocket Loader, Email Obfuscation, Automatic
   HTTPS Rewrites and Fonts off, RUM and Zaraz disabled; and one Cache Rule: bypass. The gate's pages and SeeLabs' must
   arrive unchanged.
5. Check while it is still off: `https://seelabs.irisiotlab.com/` says the turn is over, and
   `https://seelabs.irisiotlab.com/api/sehat` does **not** answer as IRIS.
6. Switch it on and go through the list in `docs/design/v2/build-reports/for-the-owner.md`, section 4.

To close it at once: the same switch, which ends the running turn too. If the site itself is down, remove the tunnel entry.

`IRIS_GERBANG_HULU` names a fake SeeLabs on this computer and is for tests only; never set it here. `athena.ptrkr.moe`
stays in the code and the robot's settings until the gate is proven on the real SeeLabs.

## 12. ZSH (irisiotlab.com/zsh)

The owner's own panel: the database, accounts, the server's log, maintenance, restarts and backups. One person uses it. It
does not exist on a server without its settings: `/zsh` and `/api/zsh/*` then answer 404.

**Three locks, checked by the server on every call.** Cloudflare Access lets one email through, and the server verifies the
token Access signs, so reaching the PC another way does not help. Then a password, kept only as a hash. Then a code from
an authenticator app; each code works once. Fifteen idle minutes lock the panel, and a change needs a code of the last ten.

**What it can never do.** It has no shell. Password hashes, tokens and keys are not readable for its database logins, so no
query brings them out. Every change is written to `audit_zsh` in the same transaction as the change, and nothing in the
panel can alter that table. It keeps a year.

**Root's own copy.** `/opt/iris-web` belongs to the site's user, so whoever breaks into the site can change what lies there.
Root therefore runs setup scripts, and copies units, only from a folder of its own. From the laptop, for the commit that
is deployed, and again whenever one of these files changed:

```sh
git archive --prefix=iris-iot/ <commit> | ssh <you>@<pc> 'cat > /tmp/iris-iot.tar'
ssh -t <you>@<pc> 'sudo rm -rf /root/iris-iot && sudo tar -x -C /root -f /tmp/iris-iot.tar && rm /tmp/iris-iot.tar'
ssh -t <you>@<pc> 'sudo sh -c "cd /root/iris-iot/apps/web && PATH=/opt/node24/bin:\$PATH npm ci --ignore-scripts --no-audit --no-fund"'
```

1. Migration `0084_zsh.sql`, by hand like the others, as the site's own database role.
2. Cloudflare Zero Trust, Access controls, Applications, Create new application, Self-hosted and private. Add **two** public
   hostnames to the **same** application: `irisiotlab.com` with the path `zsh`, and `irisiotlab.com` with the path
   `api/zsh`. Without an asterisk: that covers the path and everything under it, while `zsh/*` would leave `/zsh` itself
   open. One Allow policy with your email only. Session duration 24 hours or less. Then Edit, Additional settings: copy
   the Application Audience (AUD) Tag.
3. The settings, in one go. It asks for a new password twice, shows a QR for the authenticator app once, asks for the code
   to be sure the app has it, makes the two database logins (`iris_zsh_baca`, `iris_zsh_tulis`) and adds the `ZSH_*` lines to
   `/etc/iris-web/env`. Run it again for a new password or a new phone; the old ones stop working.

   **Not in the web's text console:** its output is kept as a transcript (Laporan, Audit), QR and all. Use the PC's own
   screen (the console's screen view shows it), or ssh.

```sh
sudo sh -c 'cd /root/iris-iot/apps/web && exec /opt/node24/bin/node --import tsx scripts/zsh-siapkan.ts "$@"' zsh \
  <team>.cloudflareaccess.com <AUD tag> <your email>
```

4. The machine job, for restarts, backups and the test copy. The web process cannot start a program; it leaves a request
   in one folder, and this job, outside the web's sandbox, does it. Root is reached only through these exact lines:

```sh
sudo install -d -m 700 -o iris-web -g iris-web /var/lib/iris-web/zsh
sudo tee /etc/sudoers.d/iris-zsh >/dev/null <<'S'
iris-web ALL=(root) NOPASSWD: /usr/bin/systemctl restart iris-web
iris-web ALL=(root) NOPASSWD: /usr/bin/systemctl stop iris-web
iris-web ALL=(root) NOPASSWD: /usr/bin/systemctl restart postgresql
iris-web ALL=(root) NOPASSWD: /usr/bin/systemctl restart cloudflared
iris-web ALL=(root) NOPASSWD: /usr/bin/systemctl start iris-backup
iris-web ALL=(root) NOPASSWD: /usr/bin/systemctl start iris-uji-setel
S
sudo chmod 440 /etc/sudoers.d/iris-zsh && sudo visudo -cf /etc/sudoers.d/iris-zsh
sudo sh -c 'cd /root/iris-iot/apps/web/deploy && cp iris-web.service iris-zsh.service iris-zsh.path iris-uji-setel.service /etc/systemd/system/'
sudo systemctl daemon-reload && sudo systemctl enable --now iris-zsh.path && sudo systemctl restart iris-web
```

5. Check, in this order: `curl -s -o /dev/null -w '%{http_code}\n' https://irisiotlab.com/zsh` and the same for
   `https://irisiotlab.com/api/zsh/keadaan` both give `302` (Access), never `200`;
   `curl -s -X POST http://127.0.0.1:8787/api/zsh/keadaan` on the PC is refused; then sign in at `/zsh`, and press
   **Cadangkan Sekarang** in Sistem.

**After every migration that adds a table or a column**, run the rights again, or ZSH does not see it. As the site's own
login, never as `postgres`, because the file lies where the site can write:

```sh
sudo systemd-run --pipe --wait -q -p User=iris-web -p EnvironmentFile=/etc/iris-web/env \
  /opt/node24/bin/node /opt/iris-web/apps/web/deploy/zsh-job.mjs peran      # "ok"
```

A column that holds a secret goes into `src/lib/zsh-hidden-columns.ts` and that file first; a test fails until somebody decides.

**Restoring.** Pulihkan stops the site, makes a fresh backup, puts the chosen one back in one transaction and starts the site
again, also when something fails on the way; count on a few minutes. It leaves ZSH's own two tables and the list of people who
were signed out as they are, keeps Mode Perawatan on or off as it was, and signs every CaAs out. Passwords changed since that
backup are the old ones again. It refuses a backup whose tables have another shape than today's. For such an
older backup, by hand and with the site stopped: deploy the build of that day (section 7, Go Back to), then
`pg_restore --clean --if-exists --no-owner --no-acl --single-transaction -d iris <file>`, then the migrations made since.

**One table.** Pulihkan Satu Tabel first only counts how the table differs from a backup's. Once its name is typed, a fresh
backup is made and the missing and changed rows are put back in one transaction, with the site running. Rows that are only in
the table now stay. It refuses tables with something hidden from ZSH (`asisten` among them), the audits, `sesi_putus`, and a
backup in which the table has other columns.

**The tab Situs** closes the whole site or one part, now or at a time, and shows one announcement. The server compares those
times with its own clock, so nothing has to run at that moment and a restart changes nothing. **The tab Kesehatan** reads
`/var/lib/iris-web/zsh/health.json`, one point every five minutes, a day long. None of this needs anything new on the PC.

**If the panel says that the PC takes no request:** `systemctl status iris-zsh.path iris-zsh`, then
`sudo systemctl enable --now iris-zsh.path`. A request older than five minutes is refused, not carried out late.

**If the site or a part is closed and the panel cannot be reached:** `sudo -u postgres psql -d iris -c "delete from pengaturan
where kunci in ('perawatan', 'bagian_tutup')"`, and it is open again within five seconds.

**To switch ZSH off:** delete the `ZSH_*` lines from `/etc/iris-web/env` and restart `iris-web`. `ZSH_AKSES_KUNCI` is for tests
only, on this computer; never set it here.
