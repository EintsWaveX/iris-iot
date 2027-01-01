# API

The file is the address. `api/session/[aksi].ts` answers `/api/session/<anything>`, and `<anything>` arrives as
`req.query.aksi`. Names that start with `_` are not reachable from outside.

| File                                    | What it answers                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| `auth/[aksi].ts`                        | Signing in and out, passwords, who am I                                        |
| `session/index.ts`, `session/[aksi].ts` | A practicum session: start, groups, attendance, scores, end                    |
| `presentasi/[aksi].ts`                  | Slides, schedule, team, reports and the lab's own settings                     |
| `modul/[aksi].ts`                       | What a student does in a module                                                |
| `tp/[aksi].ts`                          | Homework before the session: questions, uploads, grading                       |
| `recruitment/[aksi].ts`                 | The whole assistant selection                                                  |
| `server/`, `upgrade/[aksi].ts`          | The lab PC: health, services, updating the site                                |
| `agent/index.ts`                        | What the lab PC's own program reports and fetches                              |
| `profil/[aksi].ts`                      | The lab profile                                                                |
| `zsh/[aksi].ts`                         | The owner's panel, behind its own three locks                                  |
| `_lib/`                                 | The work itself, one file per subject. The files above only find the right one |

## Adding an action

1. Find the file of the subject in `_lib/` and write the handler there.
2. Add its name to the list in the `[aksi].ts` above it.
3. Check the person **first**: signed in, allowed, and the thing they name is theirs. The screen hiding a button is not a check.
4. Refuse with `tolak(res, "code", status)` from `_lib/http.ts`, so every refusal looks the same.
5. Several writes that belong together go in one `db.transaction`.
6. Tell the open pages with `siarkan(...)`, or they show the old state.
7. Write a test in `__tests__/` when it touches rights, scores, money or dates.

Imports end in `.js` even though the files are `.ts`: Node needs it, and `npm run check:api` catches a missing one.
