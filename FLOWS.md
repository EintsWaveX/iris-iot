# How IRIS flows

Each drawing answers one question. They are text: change a box in the same pull request as the code it stands for.

| Question | Drawing |
|---|---|
| What runs where, and who talks to whom? | [1. The system](#1-the-system) |
| Where does each person land, and where can they go? | [2. The pages](#2-the-pages) |
| What happens from a timetable slot to a score in SeeLabs? | [3. A practicum session](#3-a-practicum-session) |
| How does homework (TP) travel? | [4. Homework](#4-homework) |
| How does an applicant become an Asisten? | [5. Recruitment](#5-recruitment) |
| How does a change go live, and what happens to the data? | [6. Changes and data](#6-changes-and-data) |

Words: an **Asisten** teaches, a **Praktikan** is a student, a **CaAs** applies to become an Asisten, the **Panitia** is the
committee that selects them, **TP** is homework before a session, **SeeLabs** is the campus's own score system.

## 1. The system

Everything is on one PC in the lab. Nothing outside can open a connection to it: the PC dials out, and Cloudflare passes
visitors through that connection.

```mermaid
flowchart TB
    browser([Browser])
    boards([ESP32 and Pico W boards<br>on a phone's hotspot])

    subgraph cloudflare [Cloudflare]
        relay["Relay Worker<br>apps/relay"]
        tunnel[Tunnel]
        gateway["Board gateway Worker<br>apps/ws"]
    end

    subgraph pc [The lab PC]
        agent["PC agent<br>iris-iot-server"]
        web["Web: pages, API, sockets<br>apps/web"]
        hunt["Module 4 hunt<br>iris-iot-modul4"]
        kits["Module 2 and 3 servers<br>iris-iot-server"]
        db[(PostgreSQL)]
    end

    r2[("R2: homework files,<br>nightly backups")]
    seelabs[["SeeLabs, on campus"]]

    browser -->|pages| tunnel
    browser -->|"the PC's screen, large files"| relay
    boards -->|Module 4| tunnel
    boards -->|Modules 2 and 3| gateway
    tunnel -->|irisiotlab.com| web
    tunnel -->|hunt.irisiotlab.com| hunt
    gateway --> kits
    relay --- agent
    agent <-->|"health up, commands down"| web
    web --> db
    relay --> r2
    db -->|02:00| r2
    agent -->|scores| seelabs
```

## 2. The pages

One sign-in page, three homes. A page that is not for somebody sends them to their own home. Every page also exists in
English under `/en`.

```mermaid
flowchart TD
    visitor([Visitor]) --> home["/ · Beranda"]
    home --> modules["/modules"]
    home --> login["/login"]
    home --> recruitment["/recruitment"]
    reset([Reset link from the owner]) --> newpassword["/new-password"] --> login

    login -->|Praktikan| dashboard["/dashboard"]
    login -->|Asisten| session["/session · Konsol"]
    login -->|CaAs| recruitment

    dashboard --> module["/modules/1 to 4<br>TP, preparation, code, live, results"]
    dashboard --> kuis["/kuis<br>games.irisiotlab.com"]

    session -->|header| work
    session -->|Lab menu| lab
    subgraph work [Every session]
        direction TB
        preparation["/preparation"] ~~~ grading["/grading"] --> tp["/tp · questions, windows"]
        schedule["/schedule"]
    end
    subgraph lab [Now and then]
        direction TB
        servers["/servers"] ~~~ reports["/reports"]
        team["/team"] ~~~ profile["/lab-profile"]
        tot["/tot · practice mode"]
    end

    recruitment -->|CaAs| test["/recruitment/test"]
    recruitment -->|Panitia| panel["/recruitment/panel"] --> qr["/recruitment/qr<br>attendance wall"]
    qr -.->|scanned by phone| hadir["/recruitment/hadir"]
```

Not drawn, because every page leads to them: `/account`, `/privacy`, `/terms`, `/404`. `/groups/N` is an old QR address that
forwards to the group's module. `/zsh` is the owner's panel and has its own locks.

## 3. A practicum session

**Before.** The lab clock starts a slot by itself, so a session never waits for a forgotten button.

```mermaid
flowchart LR
    slot["Slot in the timetable<br>/schedule"] --> prep["Asisten prepares<br>/preparation"] --> clock{{"Five minutes before:<br>may it start?"}}
    clock -->|yes| running([The session runs])
    clock -->|"no: module closed,<br>practice mode is on"| why["The Konsol says why,<br>an Asisten starts it"] --> running
```

**During.** The Praktikan work on `/modules/N`, the Asisten on `/session`; each sees the other's side at once.

```mermaid
flowchart LR
    join["Praktikan sign in<br>with the session's code"] --> steps["Preparation"] --> code["Kode:<br>fill in the blanks"] --> build["The PC builds it, the browser<br>puts it on the board"] --> live["Live:<br>the board reports"]
    live -->|wrong| code
    code -->|asks for help| konsol["Konsol: groups,<br>help, scores"]
    live --> konsol
```

**After.** A session ends when its Asisten ends it or its time is up.

```mermaid
flowchart LR
    close([It ends]) --> results["Praktikan see their scores<br>/dashboard"]
    close --> send["Asisten: Kirim Nilai"] --> robot["The PC types them into<br>SeeLabs and reads them back"] --> same{{"The same?"}}
    same -->|yes| done([Done])
    same -->|no, or refused| told["The Asisten is told why"] --> send
```

Module 4 adds the quiz before and the LoRa hunt during the session. A late session (Susulan) is the same flow with its own list
of people.

## 4. Homework

```mermaid
flowchart LR
    window[The window opens<br>Wednesday 18:00 by default] --> answer[Praktikan answers six questions<br>and uploads a PDF]
    answer -->|straight to storage| r2[(R2)]
    answer --> until{{"Before it closes?<br>Saturday 18:00 by default"}}
    until -->|yes| grade[The group's Asisten grades it, /grading]
    until -->|no| late[Marked late] --> grade
    grade --> component[The TP part of the<br>session's score]
```

The windows, and one person's extension, are set in `/tp`.

## 5. Recruitment

Seven stages, and each one turns the same wheel. The calendar opens and closes everything; there are no separate switches.

| Stage | What a CaAs does | What decides |
|---|---|---|
| 1. Berkas | Applies and uploads documents | The documents |
| 2. First Meet | Comes, and scans the QR at the end | Nothing; attendance only |
| 3. Tes Tulis | Written test and live coding, `/recruitment/test` | The scores |
| 4. Wawancara | Interview, at a time they picked | The interview sheets |
| 5. Tubes | A project in a group, presented | The group's and their own scores |
| 6. Mengajar | Teaches part of a module | The teaching sheets |
| 7. Penerimaan | Opens the last envelope, asks for a code | The final list |

```mermaid
flowchart TD
    open[The stage's event begins] --> attend[CaAs attend by QR<br>or hand in their work]
    attend --> scores[The Panitia scores]
    scores --> propose[Cutting: the Panitia proposes<br>pass or fail for each]
    propose --> lock{{"The Ketua locks it"}}
    lock -->|somebody is still on hold| propose
    lock -->|locked| sealed[Sealed until the<br>announcement's own time]
    sealed --> reveal[Each CaAs opens<br>their own result]
    reveal -->|passed| next([The next stage])
    reveal -->|failed| stop([Thanked; the journey ends])
```

After the last stage: the list is confirmed, each new Asisten gets a three-letter code, the announcement passes, and only then
**Aktifkan Akun** makes the accounts. Asisten in their last year become alumni in the same step.

## 6. Changes and data

```mermaid
flowchart LR
    branch[Branch] --> pr{{"Pull request:<br>checks green?"}}
    pr -->|no| branch
    pr -->|yes| main[main]
    main --> check["/servers:<br>Cek Pembaruan, then<br>Tahan untuk Upgrade"]
    check --> build[The PC builds the new<br>version beside the old one]
    build --> answers{{"Does it answer?"}}
    answers -->|yes| live([Live])
    answers -->|no| old([The old one stays])
```

Merging changes nothing for visitors; somebody has to press the button.

```mermaid
flowchart LR
    db[(PostgreSQL)] -->|02:00 every night| dump[Backup on the PC<br>14 kept]
    dump -->|encrypted| r2[(R2)]
    dump -->|missing or failed| mail[GitHub emails the maintainer]
    db -->|first day of the next semester| gone([The old semester's<br>records are deleted])
    reports["/reports: export first"] -.-> gone
```

Backups, restoring and the alerts are in [`apps/web/deploy/DEPLOY.md`](apps/web/deploy/DEPLOY.md), the deletion in
`apps/web/api/_lib/shared/retention.ts`.
