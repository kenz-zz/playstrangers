# PlayStrangers

Anonymous 1v1 mini-games and text chat with random strangers — inspired by `twostrangers.pages.dev` / `twostrangers.xyz`.

## Included Mini-Games (12 Games)
1. **Infinite Tic-Tac-Toe** (max 3 marks per player; oldest disappears on the 4th)
2. **Connect 4**
3. **Rock Paper Scissors (Best of 5)**
4. **Cowboy Reaction Duel**
5. **Tap War (10s)**
6. **Word Chain**
7. **Quick Draw & Guess**
8. **Memory Match 4x4**
9. **Dots & Boxes**
10. **Sync Meter (5 Questions)**
11. **Speed Trivia**
12. **Hangman Duel**

## Deploy Frontend (GitHub Pages / Cloudflare Pages)
1. Upload all files in this folder to a GitHub repository.
2. Connect the repository to **Cloudflare Pages** or enable **GitHub Pages** (root `/` directory, no build command needed).
3. Out of the box, the site supports:
   - **Instant 2-Tab Local Multiplayer** via `BroadcastChannel` (open the site in two tabs to test 1v1).
   - **Stranger Bot Fallback** when the queue is empty.

## Enable Global Internet Matchmaking (Optional, Free Tier)
1. Deploy the included Cloudflare Worker:
   ```bash
   npx wrangler deploy
   ```
2. Copy your Worker WebSocket URL (`wss://playstrangers-relay.<subdomain>.workers.dev/ws`) into `config.js`:
   ```js
   window.PLAYSTRANGERS_WS = "wss://playstrangers-relay.<subdomain>.workers.dev/ws";
   ```
