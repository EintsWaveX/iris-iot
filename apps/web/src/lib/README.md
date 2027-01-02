# src/lib: logic without a screen

Used by the pages and by `api/` alike, so nothing here may assume a browser or a server without saying so. Look here before you write a helper: most of them exist.

## One folder per feature

| Folder         | What it knows                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `schema/`      | Every table of the database, one file per subject. Import them from `schema.ts`                            |
| `session/`     | A practicum session: when it may start, group numbers, parallel sessions, Mode TOT                         |
| `console/`     | What the Konsol says: each desk, the tasks that wait, the class's history                                  |
| `schedule/`    | The timetable: dates, weeks, seats per module, substitutes, the pasted sheet                               |
| `module/`      | The modules: blanks, boards, pins, schematics, which module is open                                        |
| `tp/`          | Tugas Pendahuluan: windows, questions, notices, the PDF                                                    |
| `scores/`      | The parts of a practicum score, and typing them in                                                         |
| `reports/`     | Reports and the scores that are still missing                                                              |
| `seelabs/`     | SeeLabs: the robot, reading back, the gate                                                                 |
| `team/`        | The Asisten: codes, teaching attendance, pay, last year's graduates                                        |
| `recruitment/` | Open Recruitment: the edition, and a folder each for `admission`, `exam`, `interview`, `livecode`, `tubes` |
| `quiz/`        | Kuis: its rules, rooms and question bank                                                                   |
| `hunt/`        | Perburuan LoRa: beacons and the network                                                                    |
| `pc/`          | The lab's computers: what the server page reads, and remote control                                        |
| `live/`        | How a page hears that something changed, and the serial port                                               |

## Helpers every feature uses

| You need                                               | Take                                                                      |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| to call the API, who is signed in, a word per language | `app.ts` (`postJson`, `getJson`, `useMe`, `dict`)                         |
| to poll, or react to the screen's width                | `hooks.ts`                                                                |
| to hear of a change at once                            | `live/` (and add what you write to `live/topics.ts`)                      |
| to check what came in                                  | `guards.ts` (`isObj`, `wholeIn`, `textIn`, `DATE_RE`, `TIME_RE`, …)       |
| to ask what somebody may do                            | `rights.ts`                                                               |
| who is signed in, on the server                        | `auth.ts`                                                                 |
| the database                                           | `db.ts` (`getDb`, types `Db` and `Tx`)                                    |
| the time on the page, ticking with the server's        | `clock.ts`                                                                |
| "Modul 3", "Kelompok 2" in both languages              | `labels.ts`                                                               |
| to save CSV, XLSX, DOCX, PDF or ZIP                    | `csv.ts`, `xlsx.ts`, `docx.ts`, `pdf.ts`, `zip.ts`, all on `save-file.ts` |
| to send a file up                                      | `send-file.ts` (through the site), `put-file.ts` (to a ticket's address)  |
| to stop somebody from leaving unsaved work             | `unsaved.ts`                                                              |
| a list entry a person may put aside (Abaikan)          | `ignored.ts`                                                              |
| a QR code                                              | `qr.ts`                                                                   |
| a value many requests ask for at once                  | `single-cache.ts`                                                         |
| maintenance, the announcement, closed parts            | `site-state.ts`                                                           |
| the site's addresses                                   | `hosts.ts`                                                                |
| the version and "Yang baru"                            | `versi.ts` and `components/shell/WhatsNew.tsx`                            |

Tests lie beside the code in `__tests__`. A rule that changes changes there first.
