# Server

One Node program that serves the built pages, the API and the live sockets. `supervisor.ts` starts several copies of
`main.ts` and replaces them one by one on an update, so nobody is cut off. On a laptop `main.ts` alone is enough.

| File                                              | What it does                                                                             |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `main.ts`                                         | Starts everything; its header lists every setting                                        |
| `app.ts`                                          | One request from start to answer: rules, API, page                                       |
| `routes.ts`                                       | Finds the API file for an address                                                        |
| `address.ts`                                      | Reads an address as the router does, so no other spelling passes the guard               |
| `rules.ts`                                        | Applies the redirects and headers of `vercel.json`                                       |
| `static.ts`, `etag.ts`, `kompres.ts`, `berkas.ts` | Files: caching, compression, uploads                                                     |
| `hub/`                                            | The sockets: who listens to what                                                         |
| `klaster/`                                        | How the copies talk to each other, and which one is the leader                           |
| `kuis*.ts`                                        | The live quiz; it runs on the leader only                                                |
| `gerbang/`                                        | The door to SeeLabs for assistants outside the campus. Off unless the lab switches it on |
| `perawatan.ts`                                    | The page shown while the site, or a part of it, is closed                                |
| `zsh-jaga.ts`                                     | Closes the site or a part of it, ends sign-ins that were thrown out, knows who is online |
| `health.ts`                                       | Writes down every five minutes how the server does                                       |

`GET /api/sehat` says whether it is healthy and which version runs.
