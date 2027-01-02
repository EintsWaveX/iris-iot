# IRIS web

The site and its API. Pages are built once as plain files (Astro), the parts that react are React, and a Node server
serves both together with the API. The data is in PostgreSQL.

## Folders

| Folder                 | What is in it                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `src/pages`            | One file per address. `/schedule` is `src/pages/schedule.astro`; `en/` is the same page in English                  |
| `src/components`       | One folder per feature: `console` (running a session), `grading`, `schedule`, `team`, `reports`, `recruitment`, ... |
| `src/components/ui`    | The shared parts: dialog, tabs, dropdown, table pages, fields. **Look here before you make one**                    |
| `src/components/shell` | The header, menus, bottom bar and the notices that appear on every page                                             |
| `src/lib`              | Logic without a screen, used by pages and API alike, with tests. Its README lists every helper there is             |
| `src/lib/schema.ts`    | Every table of the database                                                                                         |
| `src/styles`           | `theme.css` and `palette.css` are the colours and sizes; `v2/` has one sheet per feature                            |
| [`api`](api)           | The API. The file name is the address                                                                               |
| [`server`](server)     | The Node server that answers every request                                                                          |
| [`deploy`](deploy)     | How it is installed, updated and backed up on the lab PC                                                            |
| `drizzle`              | The database changes, applied by hand in order: see [`MIGRATIONS.md`](MIGRATIONS.md)                                |
| `scripts`              | Small tools that are run by hand                                                                                    |

## Commands

| Command                                | What it does                                                                                        |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run build`                        | Builds the pages into `dist/`                                                                       |
| `npm run server`                       | Starts the site on <http://localhost:8787>. Needs `DATABASE_URL`; see `deploy/iris-web.env.example` |
| `npm test`                             | The unit tests. `npx vitest run name` runs the files with that name                                 |
| `npm run check`                        | Types: pages, API and tests                                                                         |
| `npm run lint`, `npm run format:check` | Style. `npx prettier --write <file>` fixes the format                                               |
| `npm run db:generate`                  | Writes the next file in `drizzle/` after a change in `schema.ts`                                    |

## How one click travels

1. A component calls `postJson("/api/session/mulai", {...})` (`src/lib/app.ts`).
2. `server/app.ts` finds `api/session/[aksi].ts`; `aksi` is `mulai`.
3. The handler checks who asks and what they may do (`src/lib/rights.ts`), then reads or writes through Drizzle.
4. It answers `{ ok: true, ... }` or `{ ok: false, kode, pesan }`. `pesan` is what the person reads.
5. Everybody who has the same page open hears of it over a socket (`src/lib/live/broadcast.ts`) and loads again.

## Where do I change...

| ...                                      | Look in                                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| a text on the screen                     | `strings.ts` or `...Strings.ts` in the feature's folder: Indonesian and English side by side |
| who may do something                     | `src/lib/rights.ts`, and `api/_lib/recruitment/rights-settings.ts` for recruitment                          |
| the shape of every dialog, tab or button | `src/components/ui` and `src/styles/v2/primitives.css`                                       |
| the version number and "Yang baru"       | `src/lib/versi.ts`                                                                           |
| redirects and security headers           | `vercel.json`. The name is old; `server/rules.ts` reads it                                   |

## Checks on the live site

`node scripts/rehearse.mjs` looks at the live site without changing anything; `.github/workflows/smoke.yml` runs it every
morning. Backups and how to restore one are in `deploy/DEPLOY.md`, section 2c.
