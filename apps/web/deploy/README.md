# Running it on the lab PC

[`DEPLOY.md`](DEPLOY.md) is the full manual. This page says which file is for what.

| You want to                                  | Read or run                                                                      |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| update the site                              | The button on the site's Server page. By hand: `deploy.sh` (DEPLOY.md section 4) |
| go back to the version before                | The same page, "Kembali ke versi sebelumnya". By hand: `deploy.sh <commit>`      |
| set up a new PC                              | DEPLOY.md sections 1 to 3                                                        |
| check or restore a backup                    | DEPLOY.md section 2c, `backup.sh`, `restore-drill.sh`                            |
| try a version without touching the real site | DEPLOY.md section 10, `uji.sh`                                                   |
| set up the owner's panel                     | DEPLOY.md section 12                                                             |

| File                                               | What it is                                                        |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| `iris-web.service`                                 | The site itself                                                   |
| `iris-upgrade.path`, `.service`, `upgrade-job.mjs` | The update button: the site leaves a note, this job does the work |
| `iris-backup.timer`, `.service`, `backup.sh`       | The nightly backup, encrypted, stored at Cloudflare               |
| `iris-zsh.path`, `.service`, `zsh-job.mjs`         | What the owner's panel may do on the PC                           |
| `*-uji.*`                                          | The test copy of the site                                         |
| `*.env.example`                                    | Every setting, explained. The real files are on the PC only       |

**Update fails at "git fetch"?** The PC could not reach GitHub. Nothing was changed. Press Cek Pembaruan until it passes, then
hold the upgrade button straight away.
