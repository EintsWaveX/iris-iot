# Module 4: the LoRa hunt

The score board and game server of the beacon hunt, live at <https://hunt.irisiotlab.com>. Python's standard library
only, so there is nothing to install.

| Path | What it is |
|---|---|
| `server.py` | The server: game state, scores, photos, and the boards' reports |
| `src/` | The page, in parts. `kit.js` holds the markup it shares with the site |
| `build.py` | Puts `src/` together into `public/index.html` |
| `public/` | The result. **Never edit it by hand** |
| `tools/` | Checks for the page |
| `SETUP.md` | Everything for the day itself: networks, roles, tokens, troubles |

After a change in `src/`:

```sh
python3 build.py
python3 server.py --help      # the settings for starting it on your own computer
```

The lab PC does not clone this repository. It gets this folder inside a bundle, which `.github/workflows/bundel.yml` makes.
