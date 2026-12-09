# wedding-minifig-reveal

## What it is
An offline iPad app for Jordan and Leigh's wedding reception (Friday 11 December 2026). Each guest finds their sealed blind bag on the home screen, taps it, and the bag shakes, tears open and reveals their LEGO minifig, with their name and a burst of confetti. Bags that have been opened get a tick and stay opened (they can be replayed).

It is a plain static web app (HTML, CSS and JavaScript, no build step) that installs to the iPad home screen and then works with no connection. Nothing is sent anywhere: no analytics, no fonts or scripts from other sites.

What is in the folder:

| Path | What it is |
| --- | --- |
| `index.html`, `css/`, `js/` | The app |
| `renders/` | Your fig renders, one PNG per guest (the image script reads these) |
| `figs/` | The cut-out figs the app shows (the image script writes these) |
| `guests.json` | Names and order (the script writes it, you edit it) |
| `tools/process-figs.mjs` | The image script |
| `sw.js`, `manifest.webmanifest`, `icons/` | What makes it installable and offline |
| `fonts/` | Playfair Display and Prata, self-hosted (licence in `fonts/OFL.txt`) |
| `img/` | The floral corners and the app icon artwork |

Every guest is in `renders/` with their real fig, shown in one alphabetical grid sized to fit a landscape iPad without scrolling. To swap a fig, save the new render over that guest's file (same name, e.g. `renders/Matt.png`) and run the script.

## Add or rename a guest
- **Add:** export the render as a PNG named with the guest's name, for example `Matt.png` or `Dan Stoodley.png`, on the flat light grey background (#EDEDED), and put it in `renders/`. Then run the image script. The guest slots into the grid alphabetically. No render yet? Copy `tools/placeholder-render.png` to `renders/<Name>.png`.
- **Rename on screen:** change `name` for that guest in `guests.json`. The file name can stay as it is.
- **Rename the file:** the script treats a renamed file as a new guest, so copy any `group` or `order` you set across in `guests.json` after the run (it reports the old file as gone).
- **Remove:** delete their PNG from `renders/` and run the script. It removes them from `guests.json` and deletes their old figs.

Use full names where first names clash (there are three Dans). The script warns when two guests share a display name.

## Edit names and order in guests.json
Each guest is one entry:

```json
{ "id": "dan-stoodley", "file": "Dan Stoodley.png", "name": "Dan Stoodley", "group": "", "order": 1 }
```

- `name`: what the guest sees under their bag and on the reveal.
- `group`: leave it `""` for the plain alphabetical grid. If you ever want headings back, guests with the same `group` text sit together under it.
- `order`: everyone is `1`, so the grid is alphabetical by `name`. A lower number puts a guest (or group) earlier.
- `keepEnclosed` (optional): set to `true` if the script cut a hole in a guest's outfit that should not be there (see the next section).
- Leave `id` and `file` alone: the script sets them from the file name.

The script keeps everything you change here when it runs again.

## Run the image script
You need Node.js 18 or newer. From this folder:

```sh
npm i
node tools/process-figs.mjs
```

`npm i` is needed once; it installs `sharp`, the image library the script uses (only the script uses it, not the app).

For each render the script:
- removes the grey background, including grey gaps fully enclosed by the fig (like the space inside a camera strap) when they are bigger than about 400 pixels. Small grey islands and grey that is not the exact background shade (printing on clothes) stay. If a fig still loses part of its outfit, set `"keepEnclosed": true` for that guest and run it again;
- softens the cut edge by one pixel so no grey halo is left, trims, adds a small margin and resizes to 1000 pixels tall;
- saves `figs/<id>.webp` and a `figs/<id>.png` fallback.

It also updates `guests.json`, renders the app icons from `img/icon.svg`, and stamps a new version into `sw.js` so the iPad knows to fetch the changes. Then it prints a report: each render's size, any render under 800 pixels tall (it will look soft when scaled up; re-export it bigger if you can), duplicate names, files that have gone, and the total size of `figs/` (it should stay under 30 MB).

## Install on the iPad
1. Deploy the folder to an HTTPS static host (see the last section), then open the address in Safari on the iPad while it is online.
2. Wait a few seconds on the home screen: on that first visit it saves every fig, font and file for offline use.
3. Tap Share, then **Add to Home Screen**, then open the app from its new icon.
4. Press and hold the "Jordan & Leigh" header for 3 seconds to open the settings. Check the line says **All N figs ready offline**, where N is your guest count. If it says fewer, stay online, close the app and open it again until it does.
5. Turn on airplane mode and tap a few bags to check.

Landscape is the main layout; portrait works too.

## Hidden settings
Press and hold the header for 3 seconds (a shorter press does nothing):
- **Status line:** how many figs are saved for offline use.
- **Confetti:** on or off (on by default). The iPad remembers the choice.
- **Reset all bags:** opens the reset box below.

## Reset all bags
The small **Reset** in the bottom-right corner (or **Reset all bags** in settings) turns every opened bag back to sealed, for example after testing and before the reception. It asks for the code **1907**, so a guest can't reset it by accident; a wrong code does nothing. Change the code with `RESET_CODE` in `js/config.js`.

## Idle screen
After 30 seconds with no touch on the home screen, the grid dims and a big bag plays a small demo reveal beside the three steps of the game. Any tap or key press ends it and returns to the grid without opening a bag. It never starts during a reveal or with the settings or reset box open. Change the wait with `IDLE_MS` in `js/config.js`. To test quickly, add `?idle=3000` to the address (3 seconds; for testing only).

## Ceremony music
A separate music page for the ceremony lives in `ceremony/`: see [ceremony/README.md](ceremony/README.md).

## Updating after a change
After any change (new renders, `guests.json` edits, or code changes):
1. Run `node tools/process-figs.mjs` again. It stamps a new version into `sw.js`, which is how the installed app knows there is something new.
2. Deploy again.
3. Open the app on the iPad once while online, close it and open it again, then check the status line in settings before going offline.

## Deploying
Deploying is the owner's job; nothing here deploys itself. Any static host that serves HTTPS works (the owner's usual is Cloudflare Pages: no build command, output folder is the repo root). Leave out `node_modules/` and `renders/` if the host lets you choose; the app only needs the other files. The service worker needs HTTPS (or `localhost` when testing on a computer).

To try it on a computer first: from this folder run any static server, for example `python3 -m http.server 8000`, and open `http://localhost:8000`.
