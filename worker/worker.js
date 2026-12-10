// Cloudflare Worker + Durable Object real-time matchmaking & relay server for PlayStrangers.
// Deploy with: npx wrangler deploy

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return new Response("Expected WebSocket", { status: 426 });
      }
      const id = env.MATCHMAKER.idFromName("global-lobby");
      return env.MATCHMAKER.get(id).fetch(request);
    }
    return new Response("PlayStrangers Relay OK", { status: 200 });
  }
};

export class Matchmaker {
  constructor(state) {
    this.state = state;
    this.clients = new Map(); // ws -> { peer, roomId, gameId, lang }
    this.waiting = [];
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    this.clients.set(server, { peer: null, roomId: null, gameId: "all", lang: "any" });
    this.broadcastStats();

    server.addEventListener("message", (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      const info = this.clients.get(server);
      if (!info) return;

      if (msg.type === "queue") {
        this.unpair(server, false);
        info.gameId = msg.gameId || "all";
        info.lang = msg.lang || "any";
        this.tryMatch(server);
      } else if (msg.type === "relay" && info.peer) {
        this.safeSend(info.peer, { type: "relay", payload: msg.payload });
      } else if (msg.type === "leave") {
        this.unpair(server, true);
      }
    });

    server.addEventListener("close", () => {
      this.unpair(server, true);
      this.clients.delete(server);
      this.broadcastStats();
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  tryMatch(ws) {
    const me = this.clients.get(ws);
    this.waiting = this.waiting.filter((w) => w !== ws && this.clients.has(w));

    const idx = this.waiting.findIndex((otherWs) => {
      const other = this.clients.get(otherWs);
      if (!other || other.peer) return false;
      const langOk = me.lang === "any" || other.lang === "any" || me.lang === other.lang;
      const gameOk = me.gameId === "all" || other.gameId === "all" || me.gameId === other.gameId;
      return langOk && gameOk;
    });

    if (idx === -1) {
      this.waiting.push(ws);
      return;
    }

    const partner = this.waiting.splice(idx, 1)[0];
    const partnerInfo = this.clients.get(partner);
    const roomId = crypto.randomUUID();
    const chosenGame = me.gameId !== "all" ? me.gameId : (partnerInfo.gameId !== "all" ? partnerInfo.gameId : null);

    me.peer = partner;
    me.roomId = roomId;
    partnerInfo.peer = ws;
    partnerInfo.roomId = roomId;

    this.safeSend(ws, { type: "matched", roomId, isHost: true, gameId: chosenGame });
    this.safeSend(partner, { type: "matched", roomId, isHost: false, gameId: chosenGame });
  }

  unpair(ws, notifyPeer) {
    this.waiting = this.waiting.filter((w) => w !== ws);
    const info = this.clients.get(ws);
    if (!info || !info.peer) return;
    const peer = info.peer;
    const peerInfo = this.clients.get(peer);
    info.peer = null;
    info.roomId = null;
    if (peerInfo) {
      peerInfo.peer = null;
      peerInfo.roomId = null;
      if (notifyPeer) this.safeSend(peer, { type: "peer_left" });
    }
  }

  broadcastStats() {
    const payload = JSON.stringify({ type: "stats", online: this.clients.size });
    for (const ws of this.clients.keys()) {
      try { ws.send(payload); } catch {}
    }
  }

  safeSend(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch {}
  }
}
