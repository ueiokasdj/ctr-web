# ctr-relay

The multiplayer relay for the CTR web port. Players whose networks block a direct
(WebRTC) connection, like school Wi-Fi or mobile data, join through it automatically:
the host's page sends each of them their own view (WebCodecs video) and gets their
controls back, all over one WebSocket each. Runs free on Cloudflare Workers
(a Durable Object per room).

Deploy (needs a free Cloudflare account and Node.js):

```
npm install
npx wrangler login
npx wrangler deploy
```

It prints the address, like `https://ctr-relay.<you>.workers.dev`. Open it with
`/?test=1` on the end: it should say `"ok":true`. Put the address in the page's
*Relay server* box (or as `DEFAULT_RELAY` in `web/shell.html` via the patch).
