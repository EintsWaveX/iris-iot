# Kosmik

The look that the IRIS apps share. No build step and no package: the apps import the files by their path.

| File | What it holds |
|---|---|
| `style/tokens.css` | Colours, spacing, radius, type sizes. **Change a colour here, not in a component** |
| `style/base.css` | The plain elements: body, headings, links |
| `style/motion.css`, `js/motion.core.js` | Short movements, all off for people who ask for less motion |
| `style/fonts-google.css` | The fonts for the apps that load them from Google |
| `style/cosmos.css`, `js/cosmos.core.js` | The star field of the old Arena page |

`apps/web` adds its own layer on top in `apps/web/src/styles/theme.css`.
