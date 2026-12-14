# GitHub download relay (Vercel)

Lets the web games download from GitHub releases (CTR Turbocharged web's disc,
Play-1's games and BIOS files) on networks that block workers.dev, like a school
filter. It runs on vercel.app, like the GD relay.

Only GitHub addresses go through it. Big files are fetched in pieces (Range
requests), so each call is short. Check it with `/?test=1`.

## Deploy
From this folder (Node.js installed):

    npx vercel login
    npx vercel --prod

Pick "create a new project" (call it gh-relay). There must be no index.js in the folder:
Vercel would serve it as a page instead of running the relay. Vercel prints the address, e.g.
https://gh-relay.vercel.app. Open https://<address>/?test=1 : "ok": true means it works.
