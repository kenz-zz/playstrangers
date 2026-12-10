import { GAMES } from "./games/registry.js";

const $ = (id) => document.getElementById(id);

const views = {
  landing: $("landingView"),
  search: $("searchView"),
  room: $("roomView")
};

function showView(name) {
  Object.entries(views).forEach(([k, el]) => el.classList.toggle("active", k === name));
}

// Populate game catalog & room switcher
const catalogList = $("catalogList");
const switchSelect = $("switchGameSelect");
GAMES.forEach((g) => {
  const li = document.createElement("li");
  li.innerHTML = `<strong>${g.name}</strong><span>${g.hint}</span>`;
  catalogList.appendChild(li);

  const opt = document.createElement("option");
  opt.value = g.id;
  opt.textContent = g.name;
  switchSelect.appendChild(opt);
});

// Transport layer:
// 1) If window.PLAYSTRANGERS_WS is configured, connects to Cloudflare Worker WebSocket.
// 2) Otherwise uses BroadcastChannel (pairs two open browser tabs instantly!) + Stranger Bot fallback.
class Transport {
  constructor(onEvent) {
    this.onEvent = onEvent;
    this.ws = null;
    this.bc = null;
    this.myId = Math.random().toString(36).slice(2, 10);
    this.roomId = null;
    this.isHost = false;
    this.isBot = false;
    this.botTimer = null;
  }

  connectSocket() {
    const url = (window.PLAYSTRANGERS_WS || "").trim();
    if (!url) {
      $("modeBadge").textContent = "p2p tabs + bot";
      $("onlineStat").textContent = "ready";
      return;
    }
    try {
      this.ws = new WebSocket(url);
      this.ws.onopen = () => {
        $("modeBadge").textContent = "live ws";
        $("connDot").classList.remove("offline");
      };
      this.ws.onmessage = (ev) => {
        const data = JSON.parse(ev.data);
        if (data.type === "stats") $("onlineStat").textContent = `${data.online} online`;
        if (data.type === "matched") {
          this.roomId = data.roomId;
          this.isHost = data.isHost;
          this.isBot = false;
          this.onEvent("matched", data);
        }
        if (data.type === "relay") this.onEvent("msg", data.payload);
        if (data.type === "peer_left") this.onEvent("left");
      };
      this.ws.onclose = () => {
        $("connDot").classList.add("offline");
        $("modeBadge").textContent = "offline fallback";
        this.ws = null;
      };
    } catch {
      this.ws = null;
    }
  }

  findMatch({ gameId, lang, forceBot = false }) {
    this.leave(false);
    if (forceBot) {
      this.isHost = true;
      this.isBot = true;
      this.onEvent("matched", { gameId: this.resolveGameId(gameId), isHost: true, isBot: true });
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "queue", gameId, lang }));
      return;
    }

    // Local cross-tab matchmaking via BroadcastChannel (great for testing & local play)
    this.bc = new BroadcastChannel("playstrangers_lobby_v1");
    const chosenGame = this.resolveGameId(gameId);
    this.bc.onmessage = (e) => {
      const m = e.data;
      if (!m || m.from === this.myId) return;
      if (m.type === "seeking" && !this.roomId) {
        this.roomId = `${this.myId}-${m.from}`;
        this.isHost = true;
        this.isBot = false;
        this.bc.postMessage({ type: "accept", from: this.myId, to: m.from, roomId: this.roomId, gameId: chosenGame });
        this.onEvent("matched", { gameId: chosenGame, isHost: true, isBot: false });
      } else if (m.type === "accept" && m.to === this.myId && !this.roomId) {
        this.roomId = m.roomId;
        this.isHost = false;
        this.isBot = false;
        this.onEvent("matched", { gameId: m.gameId, isHost: false, isBot: false });
      } else if (m.type === "relay" && m.roomId === this.roomId) {
        this.onEvent("msg", m.payload);
      } else if (m.type === "leave" && m.roomId === this.roomId) {
        this.onEvent("left");
      }
    };
    this.bc.postMessage({ type: "seeking", from: this.myId, gameId: chosenGame, lang });
  }

  resolveGameId(filter) {
    if (filter && filter !== "all") return filter;
    return GAMES[Math.floor(Math.random() * GAMES.length)].id;
  }

  send(payload) {
    if (this.isBot) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "relay", payload }));
    } else if (this.bc && this.roomId) {
      this.bc.postMessage({ type: "relay", from: this.myId, roomId: this.roomId, payload });
    }
  }

  leave(notify = true) {
    clearTimeout(this.botTimer);
    if (notify) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: "leave" }));
      } else if (this.bc && this.roomId) {
        this.bc.postMessage({ type: "leave", from: this.myId, roomId: this.roomId });
      }
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    this.roomId = null;
    this.isBot = false;
  }
}

// App State
let myScore = 0;
let peerScore = 0;
let activeGame = null;
let searchFallbackTimer = null;

const transport = new Transport((event, data) => {
  if (event === "matched") {
    clearTimeout(searchFallbackTimer);
    myScore = 0;
    peerScore = 0;
    updateScore();
    $("chatMessages").innerHTML = "";
    $("peerLabel").textContent = data.isBot ? "Stranger (Bot)" : "Stranger";
    addMsg("sys", data.isBot
      ? "Connected to Stranger Bot. Open a second browser tab or deploy the Worker to match live humans!"
      : "You're now playing with a random stranger. Say hi!");
    showView("room");
    loadGame(data.gameId || transport.resolveGameId($("gameFilter").value));
  }

  if (event === "msg") {
    if (data.kind === "chat") {
      addMsg("stranger", data.text);
    } else if (data.kind === "switch_game") {
      addMsg("sys", `Stranger switched game to ${getGameDef(data.gameId).name}.`);
      loadGame(data.gameId);
    } else if (data.kind === "game" && activeGame) {
      activeGame.onRemote(data.body, makeGameContext());
    }
  }

  if (event === "left") {
    addMsg("sys", "Stranger disconnected. Click Skip to find someone new.");
  }
});

transport.connectSocket();

function getGameDef(id) {
  return GAMES.find((g) => g.id === id) || GAMES[0];
}

function updateScore() {
  $("scorePill").textContent = `You ${myScore} — ${peerScore} Stranger`;
}

function addMsg(type, text) {
  const box = $("chatMessages");
  const div = document.createElement("div");
  div.className = `msg ${type}`;
  if (type === "sys") {
    div.textContent = text;
  } else {
    const who = type === "you" ? "You:" : "Stranger:";
    div.innerHTML = `<span class="who">${who}</span><span class="body"></span>`;
    div.querySelector(".body").textContent = text;
  }
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function makeGameContext() {
  return {
    stage: $("stageBody"),
    isHost: transport.isHost,
    isBot: transport.isBot,
    setTurn(label) {
      const tag = $("turnTag");
      tag.textContent = label;
      tag.classList.toggle("active", /your|fire|starts/i.test(label));
    },
    send(body) {
      transport.send({ kind: "game", body });
    },
    win(note) {
      myScore++;
      updateScore();
      if (note) addMsg("sys", note);
    },
    lose(note) {
      peerScore++;
      updateScore();
      if (note) addMsg("sys", note);
    },
    sys(note) {
      if (note) addMsg("sys", note);
    },
    scheduleBot(ms = 650) {
      if (!transport.isBot || !activeGame) return;
      clearTimeout(transport.botTimer);
      transport.botTimer = setTimeout(() => {
        if (activeGame && activeGame.onBotTurn) activeGame.onBotTurn(makeGameContext());
      }, ms);
    }
  };
}

function loadGame(gameId) {
  clearTimeout(transport.botTimer);
  const def = getGameDef(gameId);
  switchSelect.value = def.id;
  $("gameTitle").textContent = def.name;
  $("gameHint").textContent = def.hint;
  activeGame = def.create();
  activeGame.init(makeGameContext());
}

// UI Bindings
function beginSearch(forceBot = false) {
  showView("search");
  $("fallbackBotBtn").hidden = true;
  $("searchTitle").textContent = "Looking for a stranger...";
  $("searchSub").textContent = "Tip: Open this page in 2 tabs to test instant 1v1 matchmaking locally.";

  transport.findMatch({
    gameId: $("gameFilter").value,
    lang: $("langFilter").value,
    forceBot
  });

  if (!forceBot) {
    clearTimeout(searchFallbackTimer);
    searchFallbackTimer = setTimeout(() => {
      $("searchTitle").textContent = "Queue is quiet right now...";
      $("fallbackBotBtn").hidden = false;
    }, 3500);
  }
}

$("startBtn").onclick = () => beginSearch(false);
$("practiceBtn").onclick = () => beginSearch(true);
$("fallbackBotBtn").onclick = () => beginSearch(true);

$("cancelSearchBtn").onclick = () => {
  clearTimeout(searchFallbackTimer);
  transport.leave(false);
  showView("landing");
};

$("homeLink").onclick = (e) => {
  e.preventDefault();
  clearTimeout(searchFallbackTimer);
  transport.leave(true);
  showView("landing");
};

$("skipBtn").onclick = () => {
  transport.leave(true);
  beginSearch(false);
};

switchSelect.onchange = () => {
  const nextId = switchSelect.value;
  addMsg("sys", `You switched game to ${getGameDef(nextId).name}.`);
  transport.send({ kind: "switch_game", gameId: nextId });
  loadGame(nextId);
};

$("chatForm").onsubmit = (e) => {
  e.preventDefault();
  const inp = $("chatInput");
  const text = inp.value.trim();
  if (!text) return;
  addMsg("you", text);
  transport.send({ kind: "chat", text });
  inp.value = "";

  if (transport.isBot) {
    const replies = ["gg!", "nice move", "rematch?", "haha seru juga", "gas game lain"];
    setTimeout(() => addMsg("stranger", replies[Math.floor(Math.random() * replies.length)]), 500);
  }
};

$("emoteBar").querySelectorAll("button").forEach((btn) => {
  btn.onclick = () => {
    const text = btn.dataset.emote;
    addMsg("you", text);
    transport.send({ kind: "chat", text });
  };
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (views.room.classList.contains("active")) $("skipBtn").click();
    else if (views.search.classList.contains("active")) $("cancelSearchBtn").click();
  }
});
