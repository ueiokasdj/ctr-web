// CTR Turbocharged web: multiplayer relay for players whose networks block direct
// (WebRTC) connections, like school Wi-Fi. One Durable Object per room code holds
// the host's WebSocket and up to 3 joined players' WebSockets and passes messages:
//   joined player -> host: text, wrapped as {"from":id,"m":<the text>}
//   host -> player: text {"to":id,"m":{...}} (the player gets m), or binary whose
//                   first byte is the player id (the player gets the rest)
//   room -> host: {"ev":"join","id":n} / {"ev":"leave","id":n}
// Addresses: wss://<worker>/room/<CODE>?role=host|guest ; https://<worker>/?test=1 checks it.

const CODE = /^[A-Z0-9]{4,8}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = /^\/room\/([A-Za-z0-9]+)$/.exec(url.pathname);
    if (m) {
      const code = m[1].toUpperCase();
      if (!CODE.test(code)) return new Response('bad room code', { status: 400 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('needs a WebSocket', { status: 426 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    const body = url.searchParams.has('test')
      ? JSON.stringify({ ok: true, relay: 'ctr-relay', time: new Date().toISOString() })
      : 'CTR Turbocharged web relay. It is working.';
    return new Response(body, { headers: { 'content-type': url.searchParams.has('test') ? 'application/json' : 'text/plain', 'access-control-allow-origin': '*' } });
  },
};

export class Room {
  constructor(state, env) {
    this.host = null;
    this.guests = new Map(); // id (1-3) -> WebSocket
  }

  async fetch(req) {
    const role = new URL(req.url).searchParams.get('role');
    const pair = new WebSocketPair();
    const client = pair[0], ws = pair[1];
    ws.accept();
    if (role === 'host') this.addHost(ws);
    else this.addGuest(ws);
    return new Response(null, { status: 101, webSocket: client });
  }

  addHost(ws) {
    if (this.host) { ws.close(4009, 'room code in use'); return; }
    this.host = ws;
    ws.addEventListener('message', e => {
      if (typeof e.data === 'string') {
        let msg;
        try { msg = JSON.parse(e.data); } catch (err) { return; }
        if (msg && msg.ping) { try { ws.send('{"pong":1}'); } catch (err) {} return; }
        const g = msg && this.guests.get(msg.to);
        if (g) try { g.send(JSON.stringify(msg.m)); } catch (err) {}
        if (msg && msg.close && g) try { g.close(4003, 'closed by host'); } catch (err) {}
      } else {
        const data = new Uint8Array(e.data);
        const g = this.guests.get(data[0]);
        if (g) try { g.send(data.subarray(1)); } catch (err) {}
      }
    });
    const gone = () => {
      if (this.host !== ws) return;
      this.host = null;
      for (const g of this.guests.values()) try { g.close(4001, 'the host left'); } catch (err) {}
      this.guests.clear();
    };
    ws.addEventListener('close', gone);
    ws.addEventListener('error', gone);
  }

  addGuest(ws) {
    if (!this.host) { ws.close(4004, 'no game with that code'); return; }
    let id = 1;
    while (this.guests.has(id)) id++;
    if (id > 3) { ws.close(4003, 'the game is full'); return; }
    this.guests.set(id, ws);
    this.toHost({ ev: 'join', id });
    ws.addEventListener('message', e => {
      if (typeof e.data !== 'string' || !this.host) return;
      if (e.data === '{"ping":1}') { try { ws.send('{"type":"pong"}'); } catch (err) {} return; }
      try { this.host.send(`{"from":${id},"m":${e.data}}`); } catch (err) {}
    });
    const gone = () => {
      if (this.guests.get(id) !== ws) return;
      this.guests.delete(id);
      this.toHost({ ev: 'leave', id });
    };
    ws.addEventListener('close', gone);
    ws.addEventListener('error', gone);
  }

  toHost(msg) {
    if (this.host) try { this.host.send(JSON.stringify(msg)); } catch (err) {}
  }
}
