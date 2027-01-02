# API

The file is the address. `api/session/[aksi].ts` answers `/api/session/<anything>`, and `<anything>` arrives as
`req.query.aksi`. Names that start with `_` are not reachable from outside.

| File                                        | What it answers                                                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `auth/[aksi].ts`                            | Signing in and out, passwords, who am I                                                                                          |
| `session/index.ts`, `session/[aksi].ts`     | A practicum session and everything around it: start, groups, attendance, scores, schedule, reports, SeeLabs, team                |
| `presentasi/[aksi].ts`                      | Slides, schematics and pin tables of the modules                                                                                 |
| `modul/[aksi].ts`                           | What a student does in a module, and the code editor                                                                             |
| `tp/[aksi].ts`                              | Homework before the session: questions, uploads, grading                                                                         |
| `recruitment/[aksi].ts`                     | The whole assistant selection; the exam, interviews, Tubes and admission have their tables in `_lib/recruitment/exam-actions.ts` |
| `server/`, `upgrade/[aksi].ts`, `action.ts` | The lab PC: health, services, commands to it, updating the site                                                                  |
| `agent/index.ts`                            | What the lab PC's own program reports and fetches                                                                                |
| `profil/[aksi].ts`                          | The lab profile                                                                                                                  |
| `zsh/[aksi].ts`                             | The owner's panel, behind its own three locks                                                                                    |
| `_lib/`                                     | The work itself, one folder per subject and one file per job. The files above only find the right one                            |

## The folders of `_lib/`

| Folder         | What it holds                                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/`      | What every route uses: the action tables, requests and refusals, rights, the session cookie, live updates, files, retention                                                 |
| `session/`     | A running session: starting it, the lab clock, controls, groups, attendance, scores, feedback, the Konsol home, Mode TOT                                                    |
| `schedule/`    | The weekly slots, who teaches them, substitutes, which module a slot is on                                                                                                  |
| `module/`      | The code files and their blanks, the code editor, slides, schematics, pins, uploading to a board                                                                            |
| `hunt/`        | The Module 4 hunt: its switch, Beacons, network and scoreboard                                                                                                              |
| `quiz/`        | The quiz's questions and its sign-in ticket                                                                                                                                 |
| `tp/`          | The TP: what a Praktikan hands in, grading, windows and settings, the question bank, notices, the PC's copy                                                                 |
| `reports/`     | Session reports and recaps, missing scores, incidents, documents, the audit log                                                                                             |
| `seelabs/`     | SeeLabs: sending scores, the robot, reading back, the gate                                                                                                                  |
| `team/`        | The Asisten: accounts and codes, teaching attendance, payments, the lab profile                                                                                             |
| `pc/`          | The lab PC: its bundle and install, updates, history, Konsol PC, the live streams                                                                                           |
| `recruitment/` | Open Recruitment. The name starts with the part it is about: `slots-`, `cutting-`, `bank-`, `room-`, `seat-`, `livecode-`, `interview-`, `tubes-`, `rollback-`, `practice-` |
| `zsh/`         | What the owner's panel does                                                                                                                                                 |
| `__tests__/`   | Tests over several folders; the others sit in the `__tests__/` of their own folder                                                                                          |

The tables of the database are in `src/lib/schema/`, one file per subject; import them from `src/lib/schema.js`. Rules that the
page needs too are in `src/lib/`.

## Adding an action

1. Find the file of the subject in `_lib/` and write the handler there.
2. Add one line to the `ACTIONS` table of the `[aksi].ts` above it: the name, GET or POST, and who may ask (`anyone`, `student`,
   `assistant` with a right, and so on; `_lib/shared/actions.ts`). The screen hiding a button is not a check.
3. Add the same line to `_lib/__tests__/route-gates.test.ts`. That test fails when a gate changes by accident.
4. A finer rule (the thing they name is theirs) is the first thing the handler checks.
5. Refuse with `tolak(res, "code", status)` from `_lib/shared/http.ts`, so every refusal looks the same.
6. Several writes that belong together go in one `db.transaction`.
7. Add the action to `TOPIK_TULIS` in `src/lib/live/topics.ts`: which open pages fetch again after it. A test asks for it.
8. Write a test in `__tests__/` when it touches rights, scores, money or dates.

Imports end in `.js` even though the files are `.ts`: Node needs it, and `npm run check:api` catches a missing one.
