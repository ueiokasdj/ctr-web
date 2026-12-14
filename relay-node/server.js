// CTR Turbocharged web relay for Node hosts (Render, Koyeb, any VPS): the same rooms as
// relay/ (the Cloudflare Worker), for networks that block workers.dev, plus the GitHub
// download relay of gh-relay/ at /?url=. One process keeps every room in memory.
//   wss://<host>/room/<CODE>?role=host|guest     rooms (same messages as relay/src/index.js)
//   https://<host>/?url=<GitHub URL>              GitHub downloads (Range, streaming)
//   https://<host>/?test=1                        {"ok":true}
const http = require('http');
const { WebSocketServer } = require('ws');
const github = require('../gh-relay/api/proxy.js');

const CODE = /^[A-Z0-9]{4,8}$/;
const rooms = new Map(); // code -> { host, guests: Map(id -> ws) }

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.searchParams.has('url')) return github(req, res);
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  res.end(JSON.stringify({ ok: true, relay: 'ctr-relay-node', rooms: rooms.size }));
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4 << 20 });
server.on('upgrade', (req, socket, head) => {
  const m = /^\/room\/([A-Za-z0-9]+)(\?|$)/.exec(req.url);
  const code = m && m[1].toUpperCase();
  if (!code || !CODE.test(code)) { socket.destroy(); return; }
  const role = new URL(req.url, 'http://x').searchParams.get('role');
  wss.handleUpgrade(req, socket, head, ws => (role === 'host' ? addHost(code, ws) : addGuest(code, ws)));
});

const send = (ws, data) => { try { if (ws.readyState === 1) ws.send(data); } catch (e) {} };

function addHost(code, ws) {
  let room = rooms.get(code);
  if (room && room.host) { ws.close(4009, 'room code in use'); return; }
  room = { host: ws, guests: new Map() };
  rooms.set(code, room);
  ws.on('message', (data, isBinary) => {
    if (!isBinary) {
      let msg;
      try { msg = JSON.parse(data.toString()); } catch (e) { return; }
      if (msg && msg.ping) { send(ws, '{"pong":1}'); return; }
      const g = msg && room.guests.get(msg.to);
      if (g) send(g, JSON.stringify(msg.m));
      if (msg && msg.close && g) g.close(4003, 'closed by host');
    } else {
      const g = room.guests.get(data[0]);
      if (g) send(g, data.subarray(1));
    }
  });
  const gone = () => {
    if (rooms.get(code) !== room) return;
    rooms.delete(code);
    for (const g of room.guests.values()) try { g.close(4001, 'the host left'); } catch (e) {}
  };
  ws.on('close', gone);
  ws.on('error', gone);
}

function addGuest(code, ws) {
  const room = rooms.get(code);
  if (!room) { ws.close(4004, 'no game with that code'); return; }
  let id = 1;
  while (room.guests.has(id)) id++;
  if (id > 3) { ws.close(4003, 'the game is full'); return; }
  room.guests.set(id, ws);
  send(room.host, JSON.stringify({ ev: 'join', id }));
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    const text = data.toString();
    if (text === '{"ping":1}') { send(ws, '{"type":"pong"}'); return; }
    send(room.host, `{"from":${id},"m":${text}}`);
  });
  const gone = () => {
    if (room.guests.get(id) !== ws) return;
    room.guests.delete(id);
    send(room.host, JSON.stringify({ ev: 'leave', id }));
  };
  ws.on('close', gone);
  ws.on('error', gone);
}

server.listen(process.env.PORT || 10000, () => console.log('ctr relay on', server.address().port));
