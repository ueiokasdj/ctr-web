# CTR Turbocharged (web)

Crash Team Racing: Turbocharged in the browser. This is the CTR Android app (the
[CTR-Turbocharged-VR](https://github.com/SgtBilko76/CTR-Turbocharged-VR) source with our phone/TV patch)
compiled to WebAssembly with Emscripten.

**Play:** open the repo in the chat's 🏎️ CTR Turbocharged button (it fetches `index.html` and the game files
straight from this repo), or serve the repo folder with any static web server.

**No game data is included.** You need your own NTSC-U (USA) disc image as one raw `ctr-u.bin`
(about 578 MB). The page asks for it the first time and can keep it in the browser.

## What the page does

- **Your disc, three ways:** choose the file from your device, or load it from a GitHub release
  (paste `owner/repo`; the page lists release files that look like the CTR disc: a raw `.bin`, or a `.zip`
  with the `.bin` inside, unpacked in the browser). Like Play!, GitHub downloads go through a small
  download proxy (GitHub's file host blocks direct downloads from web pages); the default is the same proxy
  Play! uses, and you can change it under *GitHub settings*. A token there allows private repos.
- **Remembered disc:** the disc is kept in the browser (IndexedDB), so next time it is just **Play**.
- **Low memory:** the game reads the disc on demand in 1 MB pieces (a small cache of 32-64 MB),
  so the 600 MB image never has to fit in memory.
- **Graphics: Auto / Light / Full.** Auto picks Light on Chromebooks and low-end devices
  (ChromeOS, 4 GB RAM or less, or 4 CPU cores or fewer). Light renders at 854x480, 30 fps,
  no anti-aliasing and normal level of detail, and skips the first-run "experience" picker (its presets
  turn 60 fps back on). Full is 1280x720 with the game's own settings. The canvas keeps its render size and
  is only scaled up on screen, so a big or high-DPI screen costs no extra GPU time.
- **Multiplayer (2-4 players, each on their own device, no split screen):** the host starts the game and
  sees a room code at the top. Friends open the same page, type the code under *Play together* and join
  as players 2-4; they don't need the disc. The game draws every player's own full view (the Android
  app's TV mode), the host page streams it over WebRTC ([PeerJS](https://peerjs.com), MIT, with its free
  public room server), each joined player sees only their own view, and their controls go back to the
  host. Joined players get rumble on their pad; game sound plays on the host only.
- **Controllers:** DualSense, DualShock 4, Xbox, Switch Pro (USB or Bluetooth). PlayStation pads that the
  browser leaves unmapped are put into the standard layout by the page, the touchpad click is Select,
  and rumble works where the browser supports it (Chrome, Edge).
- **Keyboard (changeable):** WASD = left stick; ↓ / K = Cross, ← / J = Square, → / L = Circle,
  ↑ / I = Triangle; E or Space = R1, Q = L1, Enter = Start, Backspace = Select. *Change keys* (on the
  start screen, or ⌨ during play) rebinds any button, two keys each, saved in the browser.
- **Touch:** the same layout as the Android app (stick left, buttons right, L1 above the stick,
  Select/Start at the top). 🎮 top right turns touch controls on and off; ⛶ is fullscreen.
- **Saves:** kept in the browser; *Save data* exports or imports them.

What the Android app has that the web can't: the Quest VR view, and game sound for joined players.

## Relays (school and other locked-down networks)

Many networks block what a web game needs: school filters block `workers.dev`, some block
`api.github.com` or the PeerJS room server, and most stop direct (WebRTC) connections between
two networks. The page falls back by itself, step by step:

- **GitHub disc download:** the API straight, else through a relay; the disc through the
  relays in order (`gh-relay/` on Vercel first, then the older Cloudflare one), in 16 MB pieces,
  so a broken piece is asked again from the next relay and nothing starts over.
- **Multiplayer:** a direct connection first; if that fails within ~8 s, the relays in order:
  `relay/` (Cloudflare Worker) and `relay-node/` (any Node host, e.g. Render via `render.yaml`).
  The host opens its room on every relay it reaches.

Deploy: `gh-relay/` with `npx vercel --prod`; `relay/` with `npx wrangler deploy`;
`relay-node/` on Render (New > Blueprint > this repo). Each has `/?test=1`.

## Build

A push to `main` that changes `patches/`, `build.sh`, `UPSTREAM_COMMIT` or `EMSDK_VERSION` builds with
GitHub Actions (`.github/workflows/build.yml`) and commits the result to the top of the repo:
`index.html`, `ctr-native.js`, `ctr-native.wasm`, `ctr-native.data`, plus licence files. No GitHub Pages.

Local build (needs [emsdk](https://emscripten.org) with the version in `EMSDK_VERSION`, cmake, ninja):

```
./build.sh site            # then: python3 -m http.server -d site 8000
```

`build.sh` fetches the upstream source at `UPSTREAM_COMMIT` and applies `patches/`:

- `0001-android-phone-tv.patch`: the Android phone/Quest TV-mode patch (same as the Android app).
- `0002-web.patch`: the web port: the page (`web/shell.html`), disc reads from the page's Blob on demand
  (`platform/native_disc_image.c`, Asyncify), render size chosen by the page (`main.c`),
  a fixed-size canvas (no resizing to the screen's pixels), the native 3D renderer turned on for WebGL 2,
  a bigger Asyncify stack; the phone layer (`ctr_flat_android.c`) drawing the 2x2 view atlas, the
  browser TV mode (`platform/quest/tv/ctr_tv_web.c`: joined players' pads and rumble), PeerJS.

## Licence

GPL-3.0 (see `LICENSE`), like the upstream source. Crash Team Racing is a trademark of its owners; this
project contains none of the game's data.
