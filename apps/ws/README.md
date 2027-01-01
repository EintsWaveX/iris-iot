# Gateway for Modules 2 and 3

A Cloudflare Worker. The boards are on a phone's hotspot and the lab PC has no open port, so both dial in here and the
Worker passes the messages on. It stores nothing.

| Address | Who dials |
|---|---|
| `/grup1` to `/grup5` | An ESP32 of Module 2 |
| `/pc` | The lab PC's Module 2 server (needs the key) |
| `/mqtt` | A Pico W of Module 3 |
| `/pc-mqtt` | The lab PC's Mosquitto bridge (needs the key) |

The messages are described at the top of `src/index.ts`.

```sh
npm ci
npm run check     # types
npm test          # starts it on this computer and plays both sides
npm run deploy    # puts it live; needs the lab's Cloudflare account
```

The key is the Worker secret `PC_KEY` (`npx wrangler secret put PC_KEY`) and the same value on the lab PC. For local work
it goes in `.dev.vars`, which is never committed.
