// Modular 12-game suite for PlayStrangers.
// Each game defines: id, name, hint, init(ctx), onRemote(msg, ctx), onBotTurn(ctx)

const WORDS_DB = [
  "APPLE", "EAGLE", "EARTH", "HOUSE", "SNAKE", "TIGER", "RIVER", "ROBOT",
  "TRAIN", "NIGHT", "TABLE", "CLOUD", "DREAM", "MUSIC", "OCEAN", "PIZZA",
  "KUCING", "GAJAH", "HUTAN", "NASI", "IKAN", "NANAS", "SAPI", "AWAN"
];

const TRIVIA_BANK = [
  { q: "Planet terbesar di tata surya?", opts: ["Mars", "Jupiter", "Saturnus", "Neptunus"], a: 1 },
  { q: "Ibu kota Jepang adalah...", opts: ["Osaka", "Kyoto", "Tokyo", "Sapporo"], a: 2 },
  { q: "7 x 8 + 4 = ?", opts: ["56", "60", "64", "58"], a: 1 },
  { q: "Unsur kimia dengan simbol 'O'?", opts: ["Emas", "Oksigen", "Osmium", "Perak"], a: 1 },
  { q: "Hewan tercepat di darat?", opts: ["Singa", "Cheetah", "Kuda", "Elang"], a: 1 },
  { q: "Berapa jumlah warna pelangi?", opts: ["5", "6", "7", "8"], a: 2 },
  { q: "Bahasa resmi negara Brasil?", opts: ["Spanyol", "Portugis", "Inggris", "Prancis"], a: 1 }
];

const SYNC_QUESTIONS = [
  { q: "Mie goreng atau mie kuah?", a: "Mie goreng", b: "Mie kuah" },
  { q: "Begadang atau bangun pagi?", a: "Begadang", b: "Bangun pagi" },
  { q: "Kopi atau teh?", a: "Kopi", b: "Teh" },
  { q: "Main game kompetitif atau santai?", a: "Kompetitif", b: "Santai" },
  { q: "Liburan ke pantai atau gunung?", a: "Pantai", b: "Gunung" }
];

const DRAW_PROMPTS = ["KUCING", "RUMAH", "MOBIL", "POHON", "BINTANG", "PIZZA", "IKAN", "ROKET"];

const HANGMAN_WORDS = [
  { word: "GALAXY", hint: "Space / luar angkasa" },
  { word: "GUITAR", hint: "Alat musik petik" },
  { word: "VOLCANO", hint: "Gunung berapi" },
  { word: "PENGUIN", hint: "Burung yang tidak bisa terbang" },
  { word: "KEYBOARD", hint: "Alat mengetik" },
  { word: "INDONESIA", hint: "Negara kepulauan" }
];

export const GAMES = [
  // 1. INFINITE TIC-TAC-TOE
  {
    id: "tictactoe",
    name: "Infinite Tic-Tac-Toe",
    hint: "Max 3 marks per player. Placing a 4th removes your oldest mark.",
    create() {
      let xMoves = [];
      let oMoves = [];
      let myMark = "X";
      let turn = "X";
      let over = false;

      const wins = [
        [0,1,2],[3,4,5],[6,7,8],
        [0,3,6],[1,4,7],[2,5,8],
        [0,4,8],[2,4,6]
      ];

      function checkWin(list) {
        return wins.some(line => line.every(idx => list.includes(idx)));
      }

      function render(ctx) {
        const board = Array(9).fill("");
        xMoves.forEach(i => board[i] = "X");
        oMoves.forEach(i => board[i] = "O");
        const fadingIdx = turn === "X" && xMoves.length === 3 ? xMoves[0]
                        : turn === "O" && oMoves.length === 3 ? oMoves[0] : -1;

        ctx.setTurn(over ? "Round over" : (turn === myMark ? "Your turn (" + myMark + ")" : "Stranger's turn"));
        ctx.stage.innerHTML = `<div class="ttt-grid">${board.map((v, i) => `
          <button class="ttt-cell ${i === fadingIdx ? "fading" : ""}" data-idx="${i}" ${over || v || turn !== myMark ? "disabled" : ""}>${v}</button>
        `).join("")}</div>
        <button class="btn small ghost" id="tttReset">New Round</button>`;

        ctx.stage.querySelectorAll(".ttt-cell").forEach(btn => {
          btn.onclick = () => {
            const idx = Number(btn.dataset.idx);
            applyMove(myMark, idx, ctx);
            ctx.send({ type: "move", idx });
          };
        });
        ctx.stage.querySelector("#tttReset").onclick = () => {
          reset(ctx);
          ctx.send({ type: "reset" });
        };
      }

      function applyMove(mark, idx, ctx) {
        if (over) return;
        const list = mark === "X" ? xMoves : oMoves;
        if (list.length >= 3) list.shift();
        list.push(idx);
        if (checkWin(list)) {
          over = true;
          render(ctx);
          if (mark === myMark) ctx.win("You won Infinite Tic-Tac-Toe!");
          else ctx.lose("Stranger won Infinite Tic-Tac-Toe.");
          return;
        }
        turn = mark === "X" ? "O" : "X";
        render(ctx);
        if (!over && turn !== myMark) ctx.scheduleBot();
      }

      function reset(ctx) {
        xMoves = [];
        oMoves = [];
        turn = "X";
        over = false;
        render(ctx);
        if (turn !== myMark) ctx.scheduleBot();
      }

      return {
        init(ctx) {
          myMark = ctx.isHost ? "X" : "O";
          reset(ctx);
        },
        onRemote(msg, ctx) {
          if (msg.type === "move") applyMove(myMark === "X" ? "O" : "X", msg.idx, ctx);
          if (msg.type === "reset") reset(ctx);
        },
        onBotTurn(ctx) {
          const occupied = new Set([...xMoves, ...oMoves]);
          const free = [0,1,2,3,4,5,6,7,8].filter(i => !occupied.has(i));
          if (free.length) {
            const pick = free[Math.floor(Math.random() * free.length)];
            applyMove(myMark === "X" ? "O" : "X", pick, ctx);
          }
        }
      };
    }
  },

  // 2. CONNECT 4
  {
    id: "connect4",
    name: "Connect 4",
    hint: "Drop discs into columns. First to connect 4 in a row wins.",
    create() {
      const ROWS = 6, COLS = 7;
      let grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
      let myId = 1;
      let turn = 1;
      let over = false;

      function checkWin(p) {
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (c + 3 < COLS && [0,1,2,3].every(k => grid[r][c+k] === p)) return true;
            if (r + 3 < ROWS && [0,1,2,3].every(k => grid[r+k][c] === p)) return true;
            if (r + 3 < ROWS && c + 3 < COLS && [0,1,2,3].every(k => grid[r+k][c+k] === p)) return true;
            if (r - 3 >= 0 && c + 3 < COLS && [0,1,2,3].every(k => grid[r-k][c+k] === p)) return true;
          }
        }
        return false;
      }

      function drop(col, player, ctx) {
        if (over) return false;
        for (let r = ROWS - 1; r >= 0; r--) {
          if (grid[r][col] === 0) {
            grid[r][col] = player;
            if (checkWin(player)) {
              over = true;
              render(ctx);
              player === myId ? ctx.win("Connect 4! You win.") : ctx.lose("Stranger connected 4.");
              return true;
            }
            turn = player === 1 ? 2 : 1;
            render(ctx);
            if (!over && turn !== myId) ctx.scheduleBot();
            return true;
          }
        }
        return false;
      }

      function render(ctx) {
        ctx.setTurn(over ? "Finished" : (turn === myId ? "Your turn" : "Stranger's turn"));
        let html = `<div class="c4-grid">`;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const v = grid[r][c];
            const cls = v === 1 ? "p1" : v === 2 ? "p2" : "";
            html += `<button class="c4-cell ${cls}" data-col="${c}" ${over || turn !== myId ? "disabled" : ""}></button>`;
          }
        }
        html += `</div><button class="btn small ghost" id="c4Reset">Reset Board</button>`;
        ctx.stage.innerHTML = html;
        ctx.stage.querySelectorAll(".c4-cell").forEach(b => {
          b.onclick = () => {
            const col = Number(b.dataset.col);
            if (drop(col, myId, ctx)) ctx.send({ type: "drop", col });
          };
        });
        ctx.stage.querySelector("#c4Reset").onclick = () => {
          reset(ctx);
          ctx.send({ type: "reset" });
        };
      }

      function reset(ctx) {
        grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
        turn = 1;
        over = false;
        render(ctx);
        if (turn !== myId) ctx.scheduleBot();
      }

      return {
        init(ctx) {
          myId = ctx.isHost ? 1 : 2;
          reset(ctx);
        },
        onRemote(msg, ctx) {
          if (msg.type === "drop") drop(msg.col, myId === 1 ? 2 : 1, ctx);
          if (msg.type === "reset") reset(ctx);
        },
        onBotTurn(ctx) {
          const valid = [0,1,2,3,4,5,6].filter(c => grid[0][c] === 0);
          if (valid.length) drop(valid[Math.floor(Math.random() * valid.length)], myId === 1 ? 2 : 1, ctx);
        }
      };
    }
  },

  // 3. ROCK PAPER SCISSORS (BEST OF 5)
  {
    id: "rps",
    name: "Rock Paper Scissors (Bo5)",
    hint: "Pick secretly. First to 3 points wins the match.",
    create() {
      let myPick = null;
      let peerPick = null;
      let myPts = 0;
      let peerPts = 0;
      let status = "Choose your move";

      function resolve(ctx) {
        if (!myPick || !peerPick) return;
        const beats = { rock: "scissors", paper: "rock", scissors: "paper" };
        if (myPick === peerPick) {
          status = `Both picked ${myPick} — draw!`;
        } else if (beats[myPick] === peerPick) {
          myPts++;
          status = `Your ${myPick} beats ${peerPick}!`;
        } else {
          peerPts++;
          status = `Stranger's ${peerPick} beats ${myPick}.`;
        }
        myPick = null;
        peerPick = null;

        if (myPts >= 3) {
          ctx.win(`Won RPS ${myPts}–${peerPts}!`);
          myPts = 0; peerPts = 0;
        } else if (peerPts >= 3) {
          ctx.lose(`Lost RPS ${myPts}–${peerPts}.`);
          myPts = 0; peerPts = 0;
        }
        render(ctx);
      }

      function render(ctx) {
        ctx.setTurn(`${myPts} : ${peerPts}`);
        ctx.stage.innerHTML = `
          <p class="quiz-q">${status}</p>
          <div class="choice-row">
            ${["rock", "paper", "scissors"].map(m => `
              <button class="btn ${myPick === m ? "primary" : ""}" data-move="${m}" ${myPick ? "disabled" : ""}>${m.toUpperCase()}</button>
            `).join("")}
          </div>
          <p class="status-sub">${myPick ? "Waiting for stranger..." : "Both players reveal simultaneously"}</p>
        `;
        ctx.stage.querySelectorAll("[data-move]").forEach(btn => {
          btn.onclick = () => {
            myPick = btn.dataset.move;
            status = `Locked in ${myPick}...`;
            render(ctx);
            ctx.send({ type: "pick", move: myPick });
            if (peerPick) resolve(ctx);
            else ctx.scheduleBot();
          };
        });
      }

      return {
        init(ctx) { render(ctx); },
        onRemote(msg, ctx) {
          if (msg.type === "pick") {
            peerPick = msg.move;
            resolve(ctx);
          }
        },
        onBotTurn(ctx) {
          if (!peerPick) {
            const opts = ["rock", "paper", "scissors"];
            peerPick = opts[Math.floor(Math.random() * opts.length)];
            resolve(ctx);
          }
        }
      };
    }
  },

  // 4. COWBOY REACTION DUEL
  {
    id: "reaction",
    name: "Cowboy Reaction Duel",
    hint: "Wait for GREEN, then tap immediately. Tapping early loses!",
    create() {
      let state = "idle"; // idle | wait | go | done
      let goAt = 0;
      let timer = null;

      function startRound(ctx, delay) {
        clearTimeout(timer);
        state = "wait";
        render(ctx, "WAIT FOR GREEN...");
        timer = setTimeout(() => {
          state = "go";
          goAt = performance.now();
          render(ctx, "TAP NOW!");
          ctx.scheduleBot(260 + Math.random() * 240);
        }, delay);
      }

      function render(ctx, label) {
        ctx.setTurn(state === "go" ? "FIRE!" : "Reflexes");
        ctx.stage.innerHTML = `
          <button class="reaction-pad ${state}" id="reactPad">${label}</button>
          <button class="btn small ghost" id="reactStart">Start / Next Duel</button>
        `;
        const pad = ctx.stage.querySelector("#reactPad");
        pad.onclick = () => {
          if (state === "wait") {
            clearTimeout(timer);
            state = "done";
            render(ctx, "FALSE START! You tapped too early.");
            ctx.send({ type: "false_start" });
            ctx.lose("False start in Reaction Duel.");
          } else if (state === "go") {
            const ms = Math.round(performance.now() - goAt);
            state = "done";
            render(ctx, `YOU SHOT IN ${ms} ms!`);
            ctx.send({ type: "shot", ms });
            ctx.win(`Fastest draw (${ms} ms)!`);
          }
        };
        ctx.stage.querySelector("#reactStart").onclick = () => {
          const delay = 1500 + Math.floor(Math.random() * 2500);
          ctx.send({ type: "arm", delay });
          startRound(ctx, delay);
        };
      }

      return {
        init(ctx) {
          render(ctx, "Press Start Duel below");
        },
        onRemote(msg, ctx) {
          if (msg.type === "arm") startRound(ctx, msg.delay);
          if (msg.type === "false_start" && state !== "done") {
            clearTimeout(timer);
            state = "done";
            render(ctx, "Stranger false-started! You win.");
            ctx.win("Stranger flinched early!");
          }
          if (msg.type === "shot" && state !== "done") {
            state = "done";
            render(ctx, `Stranger shot first (${msg.ms} ms)!`);
            ctx.lose(`Stranger beat you (${msg.ms} ms).`);
          }
        },
        onBotTurn(ctx) {
          if (state === "go") {
            state = "done";
            render(ctx, "Stranger shot first (310 ms)!");
            ctx.lose("Stranger shot first.");
          }
        }
      };
    }
  },

  // 5. TAP WAR (10 SECONDS)
  {
    id: "tapwar",
    name: "Tap War (10s)",
    hint: "Mash the button (or Spacebar) for 10 seconds to push the bar!",
    create() {
      let myTaps = 0;
      let peerTaps = 0;
      let running = false;
      let left = 10;
      let interval = null;

      function start(ctx) {
        clearInterval(interval);
        myTaps = 0;
        peerTaps = 0;
        left = 10;
        running = true;
        render(ctx);
        interval = setInterval(() => {
          left--;
          if (running) ctx.scheduleBot(120);
          if (left <= 0) {
            clearInterval(interval);
            running = false;
            if (myTaps > peerTaps) ctx.win(`Tap War ${myTaps} vs ${peerTaps}!`);
            else if (peerTaps > myTaps) ctx.lose(`Tap War ${myTaps} vs ${peerTaps}.`);
            else ctx.sys("Tap War tied!");
          }
          render(ctx);
        }, 1000);
      }

      function render(ctx) {
        const total = myTaps + peerTaps;
        const pct = total === 0 ? 50 : Math.min(95, Math.max(5, Math.round((myTaps / total) * 100)));
        ctx.setTurn(running ? `${left}s left` : "Ready");
        ctx.stage.innerHTML = `
          <div class="tug-bar"><div class="tug-fill" style="width:${pct}%"></div></div>
          <p class="status-sub">You: ${myTaps} &mdash; Stranger: ${peerTaps}</p>
          <button class="btn primary" id="tapBtn" ${!running ? "disabled" : ""}>TAP FAST!</button>
          <button class="btn small ghost" id="tapStart">${running ? "Restart" : "Start 10s War"}</button>
        `;
        ctx.stage.querySelector("#tapBtn").onclick = () => {
          if (!running) return;
          myTaps++;
          ctx.send({ type: "tap" });
          render(ctx);
        };
        ctx.stage.querySelector("#tapStart").onclick = () => {
          ctx.send({ type: "start" });
          start(ctx);
        };
      }

      return {
        init(ctx) { render(ctx); },
        onRemote(msg, ctx) {
          if (msg.type === "start") start(ctx);
          if (msg.type === "tap" && running) {
            peerTaps++;
            render(ctx);
          }
        },
        onBotTurn(ctx) {
          if (running) {
            peerTaps += 3 + Math.floor(Math.random() * 3);
            render(ctx);
          }
        }
      };
    }
  },

  // 6. WORD CHAIN
  {
    id: "wordchain",
    name: "Word Chain",
    hint: "Enter a word starting with the last letter of the previous word.",
    create() {
      let chain = ["START"];
      let myTurn = true;

      function submitWord(raw, fromMe, ctx) {
        const w = raw.trim().toUpperCase().replace(/[^A-Z]/g, "");
        const lastWord = chain[chain.length - 1];
        const needed = lastWord[lastWord.length - 1];
        if (w.length < 2) return "Word too short.";
        if (w[0] !== needed) return `Must start with "${needed}".`;
        if (chain.includes(w)) return `"${w}" already used.`;

        chain.push(w);
        myTurn = !fromMe;
        render(ctx);
        if (!myTurn) ctx.scheduleBot();
        return null;
      }

      function render(ctx, err = "") {
        const last = chain[chain.length - 1];
        const nextLetter = last[last.length - 1];
        ctx.setTurn(myTurn ? `Starts with "${nextLetter}"` : "Stranger typing...");
        ctx.stage.innerHTML = `
          <div class="word-chain-box">
            <div class="chain-history">${chain.slice(-8).map(w => `<span>${w} &rarr;</span>`).join(" ")}</div>
            <form class="chat-form" id="wcForm" style="padding:0;border:0">
              <input type="text" id="wcInput" placeholder="Word starting with ${nextLetter}..." ${!myTurn ? "disabled" : ""} />
              <button class="btn primary small" ${!myTurn ? "disabled" : ""}>Play</button>
            </form>
            <p class="status-sub" style="margin:0;color:var(--red)">${err}</p>
          </div>
        `;
        const form = ctx.stage.querySelector("#wcForm");
        const inp = ctx.stage.querySelector("#wcInput");
        if (myTurn && inp) inp.focus();
        form.onsubmit = (e) => {
          e.preventDefault();
          const problem = submitWord(inp.value, true, ctx);
          if (problem) render(ctx, problem);
          else ctx.send({ type: "word", word: inp.value });
        };
      }

      return {
        init(ctx) {
          chain = ["PLAY"];
          myTurn = ctx.isHost;
          render(ctx);
          if (!myTurn) ctx.scheduleBot();
        },
        onRemote(msg, ctx) {
          if (msg.type === "word") submitWord(msg.word, false, ctx);
        },
        onBotTurn(ctx) {
          const last = chain[chain.length - 1];
          const need = last[last.length - 1];
          const match = WORDS_DB.find(w => w[0] === need && !chain.includes(w));
          if (match) {
            submitWord(match, false, ctx);
          } else {
            ctx.win("Stranger ran out of words! You win.");
            chain = ["NEW"];
            myTurn = true;
            render(ctx);
          }
        }
      };
    }
  },

  // 7. QUICK DRAW & GUESS
  {
    id: "quickdraw",
    name: "Quick Draw & Guess",
    hint: "Drawer sketches the secret word; guesser types it below!",
    create() {
      let iAmDrawer = true;
      let secret = DRAW_PROMPTS[0];
      let drawing = false;
      let canvas, ctx2d;

      function pickPrompt() {
        secret = DRAW_PROMPTS[Math.floor(Math.random() * DRAW_PROMPTS.length)];
      }

      function stroke(x0, y0, x1, y1) {
        if (!ctx2d) return;
        ctx2d.strokeStyle = "#ededf0";
        ctx2d.lineWidth = 3;
        ctx2d.lineCap = "round";
        ctx2d.beginPath();
        ctx2d.moveTo(x0, y0);
        ctx2d.lineTo(x1, y1);
        ctx2d.stroke();
      }

      function render(ctx) {
        ctx.setTurn(iAmDrawer ? `Draw: ${secret}` : "Guess the drawing");
        ctx.stage.innerHTML = `
          <canvas class="draw-canvas" id="drawCanvas" width="300" height="210"></canvas>
          ${iAmDrawer
            ? `<div class="cta-row">
                 <button class="btn small ghost" id="clearCanvas">Clear</button>
                 <button class="btn small" id="swapRole">Swap Roles</button>
               </div>`
            : `<form class="chat-form" id="guessForm" style="padding:0;border:0;width:300px">
                 <input type="text" id="guessInput" placeholder="Type your guess..." />
                 <button class="btn primary small">Guess</button>
               </form>`
          }
        `;
        canvas = ctx.stage.querySelector("#drawCanvas");
        ctx2d = canvas.getContext("2d");

        if (iAmDrawer) {
          let lx = 0, ly = 0;
          const pos = (e) => {
            const rect = canvas.getBoundingClientRect();
            const t = e.touches ? e.touches[0] : e;
            return [Math.round(t.clientX - rect.left), Math.round(t.clientY - rect.top)];
          };
          const start = (e) => { drawing = true; [lx, ly] = pos(e); };
          const move = (e) => {
            if (!drawing) return;
            e.preventDefault();
            const [nx, ny] = pos(e);
            stroke(lx, ly, nx, ny);
            ctx.send({ type: "line", x0: lx, y0: ly, x1: nx, y1: ny });
            [lx, ly] = [nx, ny];
          };
          const stop = () => { drawing = false; };
          canvas.onmousedown = start;
          canvas.onmousemove = move;
          window.addEventListener("mouseup", stop);
          canvas.ontouchstart = start;
          canvas.ontouchmove = move;
          canvas.ontouchend = stop;

          ctx.stage.querySelector("#clearCanvas").onclick = () => {
            ctx2d.clearRect(0, 0, canvas.width, canvas.height);
            ctx.send({ type: "clear" });
          };
          ctx.stage.querySelector("#swapRole").onclick = () => {
            iAmDrawer = false;
            pickPrompt();
            ctx.send({ type: "role", drawerIsHost: !ctx.isHost, secret });
            render(ctx);
          };
        } else {
          const form = ctx.stage.querySelector("#guessForm");
          const inp = ctx.stage.querySelector("#guessInput");
          form.onsubmit = (e) => {
            e.preventDefault();
            const g = inp.value.trim().toUpperCase();
            if (!g) return;
            if (g === secret) {
              ctx.win(`Correct! The word was ${secret}.`);
              ctx.send({ type: "guessed", word: secret });
              iAmDrawer = true;
              pickPrompt();
              ctx.send({ type: "role", drawerIsHost: ctx.isHost, secret });
              render(ctx);
            } else {
              ctx.sys(`"${g}" is not it — keep guessing!`);
              inp.value = "";
            }
          };
        }
      }

      return {
        init(ctx) {
          iAmDrawer = ctx.isHost;
          pickPrompt();
          if (ctx.isHost) ctx.send({ type: "role", drawerIsHost: true, secret });
          render(ctx);
          if (!iAmDrawer) ctx.scheduleBot();
        },
        onRemote(msg, ctx) {
          if (msg.type === "line") stroke(msg.x0, msg.y0, msg.x1, msg.y1);
          if (msg.type === "clear" && ctx2d) ctx2d.clearRect(0, 0, canvas.width, canvas.height);
          if (msg.type === "role") {
            secret = msg.secret;
            iAmDrawer = ctx.isHost ? msg.drawerIsHost : !msg.drawerIsHost;
            render(ctx);
          }
          if (msg.type === "guessed") {
            ctx.win(`Stranger guessed "${msg.word}"!`);
          }
        },
        onBotTurn(ctx) {
          if (!iAmDrawer && ctx2d) {
            // Bot sketches a simple house/star shape so solo testing works too
            stroke(90, 120, 150, 60);
            stroke(150, 60, 210, 120);
            stroke(90, 120, 210, 120);
            stroke(105, 120, 105, 180);
            stroke(195, 120, 195, 180);
            stroke(105, 180, 195, 180);
            secret = "RUMAH";
            ctx.sys("Hint: Indonesian word for house (5 letters)");
          }
        }
      };
    }
  },

  // 8. MEMORY MATCH 4x4
  {
    id: "memory",
    name: "Memory Match 4x4",
    hint: "Flip two cards to find matching pairs.",
    create() {
      const SYMBOLS = ["A","A","B","B","C","C","D","D","E","E","F","F","G","G","H","H"];
      let deck = [...SYMBOLS];
      let open = [];
      let matched = new Set();
      let myPairs = 0;
      let peerPairs = 0;
      let myTurn = true;

      function shuffle() {
        deck = [...SYMBOLS].sort(() => Math.random() - 0.5);
      }

      function flip(idx, fromMe, ctx) {
        if (open.length >= 2 || open.includes(idx) || matched.has(idx)) return;
        open.push(idx);
        render(ctx);
        if (open.length === 2) {
          const [a, b] = open;
          setTimeout(() => {
            if (deck[a] === deck[b]) {
              matched.add(a);
              matched.add(b);
              if (fromMe) myPairs++; else peerPairs++;
            } else {
              myTurn = !fromMe;
            }
            open = [];
            render(ctx);
            if (matched.size === 16) {
              if (myPairs >= peerPairs) ctx.win(`Memory Match ${myPairs}–${peerPairs}!`);
              else ctx.lose(`Memory Match ${myPairs}–${peerPairs}.`);
            } else if (!myTurn) {
              ctx.scheduleBot();
            }
          }, 550);
        }
      }

      function render(ctx) {
        ctx.setTurn(myTurn ? `Your turn (${myPairs}-${peerPairs})` : `Stranger (${myPairs}-${peerPairs})`);
        ctx.stage.innerHTML = `<div class="mem-grid">${deck.map((sym, i) => {
          const isOpen = open.includes(i);
          const isDone = matched.has(i);
          return `<button class="mem-card ${isOpen ? "open" : ""} ${isDone ? "done" : ""}" data-i="${i}" ${!myTurn || isOpen || isDone ? "disabled" : ""}>${isOpen || isDone ? sym : "?"}</button>`;
        }).join("")}</div>`;
        ctx.stage.querySelectorAll(".mem-card").forEach(btn => {
          btn.onclick = () => {
            const i = Number(btn.dataset.i);
            ctx.send({ type: "flip", i });
            flip(i, true, ctx);
          };
        });
      }

      return {
        init(ctx) {
          myTurn = ctx.isHost;
          if (ctx.isHost) {
            shuffle();
            ctx.send({ type: "deck", deck });
          }
          render(ctx);
          if (!myTurn) ctx.scheduleBot();
        },
        onRemote(msg, ctx) {
          if (msg.type === "deck") { deck = msg.deck; render(ctx); }
          if (msg.type === "flip") flip(msg.i, false, ctx);
        },
        onBotTurn(ctx) {
          const avail = deck.map((_, i) => i).filter(i => !matched.has(i) && !open.includes(i));
          if (avail.length >= 2) {
            const first = avail[Math.floor(Math.random() * avail.length)];
            flip(first, false, ctx);
            const rest = avail.filter(i => i !== first);
            setTimeout(() => flip(rest[Math.floor(Math.random() * rest.length)], false, ctx), 300);
          }
        }
      };
    }
  },

  // 9. DOTS & BOXES (2x2 boxes / 3x3 dots)
  {
    id: "dots",
    name: "Dots & Boxes",
    hint: "Connect adjacent dots. Completing a square scores +1 and grants another turn.",
    create() {
      // 3x3 dots => 6 horizontal edges, 6 vertical edges, 4 boxes
      let hEdges = Array(6).fill(0);
      let vEdges = Array(6).fill(0);
      let boxes = Array(4).fill(0);
      let myId = 1;
      let turn = 1;

      function checkBoxes(player) {
        let scored = 0;
        const map = [
          { b: 0, h: [0, 2], v: [0, 1] },
          { b: 1, h: [1, 3], v: [1, 2] },
          { b: 2, h: [2, 4], v: [3, 4] },
          { b: 3, h: [3, 5], v: [4, 5] }
        ];
        map.forEach(({ b, h, v }) => {
          if (boxes[b] === 0 && hEdges[h[0]] && hEdges[h[1]] && vEdges[v[0]] && vEdges[v[1]]) {
            boxes[b] = player;
            scored++;
          }
        });
        return scored;
      }

      function claim(kind, idx, player, ctx) {
        if (kind === "h" && hEdges[idx]) return;
        if (kind === "v" && vEdges[idx]) return;
        if (kind === "h") hEdges[idx] = player; else vEdges[idx] = player;
        const gained = checkBoxes(player);
        if (!gained) turn = player === 1 ? 2 : 1;
        render(ctx);
        if (boxes.every(b => b !== 0)) {
          const mine = boxes.filter(b => b === myId).length;
          const theirs = 4 - mine;
          if (mine > theirs) ctx.win(`Dots & Boxes ${mine}–${theirs}!`);
          else if (theirs > mine) ctx.lose(`Dots & Boxes ${mine}–${theirs}.`);
          else ctx.sys("Dots & Boxes tied 2–2!");
        } else if (turn !== myId) {
          ctx.scheduleBot();
        }
      }

      function render(ctx) {
        ctx.setTurn(turn === myId ? "Your turn" : "Stranger's turn");
        const dis = turn !== myId ? "disabled" : "";
        const hBtn = (i) => `<button class="edge-h ${hEdges[i] ? "taken-" + hEdges[i] : ""}" data-k="h" data-i="${i}" ${hEdges[i] ? "disabled" : dis}></button>`;
        const vBtn = (i) => `<button class="edge-v ${vEdges[i] ? "taken-" + vEdges[i] : ""}" data-k="v" data-i="${i}" ${vEdges[i] ? "disabled" : dis}></button>`;
        const boxDiv = (i) => `<div class="box-cell ${boxes[i] ? "b" + boxes[i] : ""}">${boxes[i] === myId ? "YOU" : boxes[i] ? "STR" : ""}</div>`;

        ctx.stage.innerHTML = `<div class="dots-wrap">
          <span class="dot-node"></span>${hBtn(0)}<span class="dot-node"></span>${hBtn(1)}<span class="dot-node"></span>
          ${vBtn(0)}${boxDiv(0)}${vBtn(1)}${boxDiv(1)}${vBtn(2)}
          <span class="dot-node"></span>${hBtn(2)}<span class="dot-node"></span>${hBtn(3)}<span class="dot-node"></span>
          ${vBtn(3)}${boxDiv(2)}${vBtn(4)}${boxDiv(3)}${vBtn(5)}
          <span class="dot-node"></span>${hBtn(4)}<span class="dot-node"></span>${hBtn(5)}<span class="dot-node"></span>
        </div>`;

        ctx.stage.querySelectorAll("[data-k]").forEach(btn => {
          btn.onclick = () => {
            const k = btn.dataset.k, i = Number(btn.dataset.i);
            claim(k, i, myId, ctx);
            ctx.send({ type: "edge", k, i });
          };
        });
      }

      return {
        init(ctx) {
          myId = ctx.isHost ? 1 : 2;
          render(ctx);
          if (turn !== myId) ctx.scheduleBot();
        },
        onRemote(msg, ctx) {
          if (msg.type === "edge") claim(msg.k, msg.i, myId === 1 ? 2 : 1, ctx);
        },
        onBotTurn(ctx) {
          const moves = [];
          hEdges.forEach((v, i) => { if (!v) moves.push(["h", i]); });
          vEdges.forEach((v, i) => { if (!v) moves.push(["v", i]); });
          if (moves.length) {
            const [k, i] = moves[Math.floor(Math.random() * moves.length)];
            claim(k, i, myId === 1 ? 2 : 1, ctx);
          }
        }
      };
    }
  },

  // 10. SYNC METER (5 QUESTIONS)
  {
    id: "sync",
    name: "Sync Meter (5 Qs)",
    hint: "Answer 5 quick either/or questions to see how alike you two think.",
    create() {
      let step = 0;
      let myAns = [];
      let peerAns = [];

      function render(ctx) {
        if (step >= SYNC_QUESTIONS.length) {
          if (peerAns.length < SYNC_QUESTIONS.length) {
            ctx.setTurn("Waiting...");
            ctx.stage.innerHTML = `<p class="status-sub">Waiting for stranger to finish...</p>`;
            return;
          }
          let same = 0;
          for (let i = 0; i < SYNC_QUESTIONS.length; i++) if (myAns[i] === peerAns[i]) same++;
          const pct = Math.round((same / SYNC_QUESTIONS.length) * 100);
          ctx.setTurn(`${pct}% Sync`);
          ctx.stage.innerHTML = `
            <p class="quiz-q">Compatibility: ${pct}% (${same}/5 matched)</p>
            <button class="btn small ghost" id="syncAgain">Play Again</button>
          `;
          ctx.stage.querySelector("#syncAgain").onclick = () => {
            step = 0; myAns = []; peerAns = [];
            ctx.send({ type: "reset" });
            render(ctx);
          };
          return;
        }
        const item = SYNC_QUESTIONS[step];
        ctx.setTurn(`Q ${step + 1}/5`);
        ctx.stage.innerHTML = `
          <div class="quiz-card">
            <p class="quiz-q">${item.q}</p>
            <div class="quiz-opts">
              <button class="btn" data-c="0">${item.a}</button>
              <button class="btn" data-c="1">${item.b}</button>
            </div>
          </div>
        `;
        ctx.stage.querySelectorAll("[data-c]").forEach(btn => {
          btn.onclick = () => {
            const choice = Number(btn.dataset.c);
            myAns.push(choice);
            step++;
            ctx.send({ type: "ans", choice });
            render(ctx);
            ctx.scheduleBot();
          };
        });
      }

      return {
        init(ctx) { render(ctx); },
        onRemote(msg, ctx) {
          if (msg.type === "ans") { peerAns.push(msg.choice); render(ctx); }
          if (msg.type === "reset") { step = 0; myAns = []; peerAns = []; render(ctx); }
        },
        onBotTurn(ctx) {
          while (peerAns.length < myAns.length) {
            peerAns.push(Math.random() > 0.5 ? 1 : 0);
          }
          render(ctx);
        }
      };
    }
  },

  // 11. SPEED TRIVIA
  {
    id: "trivia",
    name: "Speed Trivia",
    hint: "First player to click the right answer scores the point.",
    create() {
      let qIdx = 0;
      let locked = false;

      function render(ctx) {
        const item = TRIVIA_BANK[qIdx % TRIVIA_BANK.length];
        ctx.setTurn(`Round ${qIdx + 1}`);
        ctx.stage.innerHTML = `
          <div class="quiz-card">
            <p class="quiz-q">${item.q}</p>
            <div class="quiz-opts">
              ${item.opts.map((o, i) => `<button class="btn" data-i="${i}" ${locked ? "disabled" : ""}>${o}</button>`).join("")}
            </div>
          </div>
        `;
        ctx.stage.querySelectorAll("[data-i]").forEach(btn => {
          btn.onclick = () => {
            if (locked) return;
            const pick = Number(btn.dataset.i);
            if (pick === item.a) {
              locked = true;
              ctx.win(`Correct! "${item.opts[item.a]}"`);
              ctx.send({ type: "solved", qIdx });
              setTimeout(() => { qIdx++; locked = false; render(ctx); ctx.scheduleBot(2600); }, 1100);
            } else {
              btn.disabled = true;
              ctx.sys("Wrong option!");
            }
          };
        });
      }

      return {
        init(ctx) { render(ctx); ctx.scheduleBot(2800); },
        onRemote(msg, ctx) {
          if (msg.type === "solved" && !locked) {
            locked = true;
            ctx.lose("Stranger answered first!");
            setTimeout(() => { qIdx = msg.qIdx + 1; locked = false; render(ctx); }, 1100);
          }
        },
        onBotTurn(ctx) {
          if (!locked) {
            locked = true;
            ctx.lose("Stranger answered first!");
            setTimeout(() => { qIdx++; locked = false; render(ctx); ctx.scheduleBot(2800); }, 1100);
          }
        }
      };
    }
  },

  // 12. HANGMAN DUEL
  {
    id: "hangman",
    name: "Hangman Duel",
    hint: "Guess letters together before 6 wrong attempts.",
    create() {
      let item = HANGMAN_WORDS[0];
      let guessed = new Set();
      let wrong = 0;

      function pickWord() {
        item = HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)];
        guessed = new Set();
        wrong = 0;
      }

      function tryLetter(ch, fromMe, ctx) {
        if (guessed.has(ch) || wrong >= 6) return;
        guessed.add(ch);
        if (!item.word.includes(ch)) wrong++;
        const solved = [...item.word].every(c => guessed.has(c));
        render(ctx);
        if (solved) {
          if (fromMe) ctx.win(`Solved "${item.word}"!`);
          else ctx.sys(`Stranger finished "${item.word}"!`);
          setTimeout(() => { pickWord(); ctx.send({ type: "word", item }); render(ctx); }, 1200);
        } else if (wrong >= 6) {
          ctx.lose(`Out of lives! Word was "${item.word}".`);
          setTimeout(() => { pickWord(); ctx.send({ type: "word", item }); render(ctx); }, 1200);
        }
      }

      function render(ctx) {
        const masked = [...item.word].map(c => guessed.has(c) ? c : "_").join(" ");
        const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
        ctx.setTurn(`Lives: ${6 - wrong}/6`);
        ctx.stage.innerHTML = `
          <p class="status-sub" style="margin:0">Hint: ${item.hint}</p>
          <p style="font-family:var(--mono);font-size:24px;letter-spacing:4px;margin:6px 0">${masked}</p>
          <div class="letter-grid">
            ${alpha.map(ch => `<button class="letter-btn" data-ch="${ch}" ${guessed.has(ch) ? "disabled" : ""}>${ch}</button>`).join("")}
          </div>
        `;
        ctx.stage.querySelectorAll("[data-ch]").forEach(btn => {
          btn.onclick = () => {
            const ch = btn.dataset.ch;
            ctx.send({ type: "char", ch });
            tryLetter(ch, true, ctx);
          };
        });
      }

      return {
        init(ctx) {
          if (ctx.isHost) {
            pickWord();
            ctx.send({ type: "word", item });
          }
          render(ctx);
        },
        onRemote(msg, ctx) {
          if (msg.type === "word") { item = msg.item; guessed = new Set(); wrong = 0; render(ctx); }
          if (msg.type === "char") tryLetter(msg.ch, false, ctx);
        },
        onBotTurn() {}
      };
    }
  }
];
