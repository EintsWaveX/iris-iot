# IRIS

The web of the IRIS Laboratory (IoT Runtime and Integration System), Telkom University. Assistants run practicum
sessions with it, students follow their modules and hand in work, and the lab selects its new assistants in it.

Live: <https://irisiotlab.com>

## What is where

| Folder | What it is | Runs on |
|---|---|---|
| [`apps/web`](apps/web) | The site and its API. Nearly everything is here. | The lab PC |
| [`apps/modul4`](apps/modul4) | The LoRa hunt of Module 4: score board and game server | The lab PC |
| [`apps/relay`](apps/relay) | Connects a browser to the lab PC's screen, and carries large uploads | Cloudflare Worker |
| [`apps/ws`](apps/ws) | Lets the boards of Modules 2 and 3 reach the lab PC over the internet | Cloudflare Worker |
| [`packages/kosmik`](packages/kosmik) | Colours, fonts and spacing that the apps share | Built into the apps |
| [`apps/games`](apps/games) | The old Arena bracket. Not used any more; the live quiz is part of `apps/web` | Nowhere |

**[`FLOWS.md`](FLOWS.md) draws how it all works together:** the system, the pages, a session, homework, recruitment, a release.

Each folder has its own README. There is no shared `package.json`: install inside the app you work on.

## Start here

```sh
cd apps/web
npm ci             # Node 24
npm test           # the unit tests
npm run check      # types
npm run lint
```

## From a change to the live site

1. Work on a branch and open a pull request to `main`. The checks in `.github/workflows` must be green.
2. Merge. **Merging does not change the live site.**
3. On the site, open **Server**, press **Cek Pembaruan**, then hold **Tahan untuk Upgrade**. The lab PC builds the new
   version next to the old one and swaps them. If the new one does not answer, the old one comes back by itself.

If that button ever fails, [`apps/web/deploy/DEPLOY.md`](apps/web/deploy/DEPLOY.md) has the same steps by hand.

## Rules that keep it maintainable

- Code, comments and commits are English. The texts on the screen are Indonesian with an English copy.
- Reuse what exists before writing something new. A part that one page uses stays in that page's file.
- Never commit a password, key or `.env` file. The `secret scan` check stops it, but do not rely on that.
