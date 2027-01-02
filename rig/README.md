# The rig: IRIS on your own computer

A full copy of the site with made-up people, so you can try anything without touching the lab. It runs the same server
and database as the lab PC, never reaches the internet, and refuses to start against any database that is not its own.

## What you need

- Linux, Node 24, `curl`, `openssl`
- PostgreSQL 18: `sudo pacman -S postgresql` or `sudo dnf install postgresql-server` (only the programs; the rig starts its own)
- Google Chrome, for the browser tests
- About 2 GB of free memory

## First start

```sh
cd apps/web && npm ci && cd ../..
rig/rig up          # database, tables, site, server
rig/rig seed        # made-up people, schedule and groups
```

Open <http://localhost:8787>. Use `localhost`, not `127.0.0.1`, or signing in does not stick. `rig/rig down` stops it; the data stays.

For a busy lab (sessions, scores, recruitment) and the browser tests, once, about two minutes:

```sh
rig/rig snapshot golden                 # the clean start every copy is made from
(cd rig/e2e && npm ci)
rig/rig -i 1 up && rig/rig -i 1 seed-rich && rig/rig -i 1 snapshot rich
```

## Who you can be

Everybody is made up. An Asisten signs in with the NIM below and the password NIM + `rig`, so `999000000001rig`.

| Role | NIM | Code |
|---|---|---|
| Koordinator (Admin) | 999000000001 | RKO |
| Wakil, Sekretaris, Bendahara (Admin) | 999000000002, 03, 04 | DWK, SSK, BBN |
| Heads of ASO, ARD, ADS, ADC, AER, ARM | 999000000011 to 16 | KAS, KAR, KAD, KAC, KAE, KRM |
| Asisten of the six divisions | 999000000021 to 29 | NAS, EAR, LAD, GAC, MAE, SAR, WAS, BAR, CAD |
| Pencipta (every right) | 999000000030 | PCT |
| Praktikan (NIM only, while their session runs) | 999100000001 to 999100000120 | |

For recruitment, sign in as an Asisten and use Mode Latihan: 20 made-up CaAs.

## Every day

| You want to | Command |
|---|---|
| see your change in a page | `rig/rig build` (the API needs `down` and `up` instead) |
| start over with clean data | `rig/rig reset` |
| have a busy lab: sessions, scores, recruitment | `rig/rig restore rich` |
| start a practicum session | `rig/rig session 2` |
| pretend it is another moment | `rig/rig clock 2026-12-01T09:30:00+07:00`, back with `rig/rig clock reset` |
| look into the database | `rig/rig psql` |
| know what is wrong | `rig/rig doctor`, then `rig/rig logs` |

## Several copies at once

`-i N` gives you a copy of your own with its own data and address, `http://localhost:` 8787 + 10 x N:

```sh
rig/rig -i 1 up --from=rich     # http://localhost:8797
rig/rig -i 1 reset
rig/rig -i 1 down               # keep the data; "drop" throws it away
rig/rig instances
```

Four copies fit in 16 GB of memory.

## Tests in a real browser

```sh
cd rig/e2e
RIG_INSTANCE=1 node slices/v2-build/jadwal.mjs           # one part of the site
RIG_INSTANCE=1 node slices/v2-build/layar-kecil.mjs lab  # every page on small screens: what breaks, and captures
```

They click like a person and compare what the page says. Start them on a fresh `restore rich`: they change the data.

## Folders

| Path | What it is |
|---|---|
| `rig` | The command itself |
| `preload.mjs` | Loaded before the server: blocks the internet and moves the clock |
| `e2e/` | The browser tests. `lib.mjs` signs in, `slices/` has one folder per subject |
| `hunt/` | The same for the Module 4 hunt; needs `iris-iot-modul4` beside this repository |
| `compose.yaml` | The database in a container, if you cannot install PostgreSQL |

## When something does not work

| You see | Do this |
|---|---|
| "refuse" and a database name | Good: it only accepts its own database. Use `rig/rig`, never start the server by hand |
| Signed out at once | You are on `127.0.0.1`, or the clock is moved into the past. Use `localhost`, or `clock reset` |
| Your change does not show | `rig/rig build`, then reload. For the API: `down`, then `up` |
| Nothing answers after the computer slept | `rig/rig doctor`, then `rig/rig up` |
| An upload is refused | The clock is moved. Upload first, then move it |
