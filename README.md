# Take Care of Chiikawa!

A cozy, Pou-style virtual pet game starring **Chiikawa**, **Usagi**, and **Hachiware**.
Built with plain HTML, CSS and JavaScript — no installation or build step needed.

## How to play

1. Open `index.html` in any modern web browser (double-click it).
2. Choose your pet: Chiikawa, Usagi, or Hachiware.
3. Look after them!

### Care actions

| Action | What it does |
| --- | --- |
| 🍓 **Feed** | Buy a treat with coins to refill fullness and boost happiness. |
| 🎈 **Play** | Four minigames: **Sky Jump**, **Sky Hop**, **Cloud Pass**, and **Food Drop**. Scores earn coins, happiness and XP. Catch snacks and dodge bombs in Food Drop, and flap through cloud gaps in Cloud Pass! |
| 🏡 **Visit** | Browse other players' pets from the **Pet Neighborhood**, then open a pet's home to see their level, stats and say hi. Requires an online account. |
| 🫧 **Wash** | Tap all the dirty spots to give your pet a bubbly bath. |
| 🌙 **Sleep** | Dim the room and restore energy over time. Other actions are locked while asleep. |
| 💕 **Pat** | Tap your pet directly for little bursts of happiness. |

### Progress

- Four stats decay slowly over time: **Fullness, Happiness, Cleanliness, Energy**.
- Complete actions to earn **XP** and level up. Every level gives a coin bonus.
- Spend coins in the **Shop** on accessories (bow, hat, scarf, shades, crown) and room decorations (rug, plant, lamp, poster).
- The **Room** tab lets you place/remove decorations and change wallpaper.
- Collect a free **Daily Gift** once per calendar day.
- Progress is saved automatically in your browser's local storage.

### Settings

Use the ⚙️ button to rename your pet, toggle sound, switch characters, or reset the game.

### Online accounts

Registration and sign-in require the FastAPI backend and a running MySQL server. Install
the packages in `backend/requirements.txt`, configure the database with the `CHIIKAWA_DB_*`
environment variables if needed, then run `run_server.bat`. Open the game at
`http://127.0.0.1:8000` (or use a local preview; it will send API requests to port 8000).
Opening the page by itself does not start the backend.

**Troubleshooting "405 Method Not Allowed" when registering:** the page was served by a
static preview server (for example Live Server) instead of FastAPI, so `POST /api/auth/register`
hit the static server. The game now detects this and sends API calls to `http://127.0.0.1:8000`
automatically. Make sure `run_server.bat` is running, then open `http://127.0.0.1:8000`
(preferred) or your preview URL. If you use a different API host/port, set it once in the
browser console: `localStorage.chiikawa_api_base = 'http://127.0.0.1:8000'`.

## Files

- `index.html` — page structure
- `styles.css` — layout, character animations and visual effects
- `game.js` — game state, frame-by-frame canvas animation of the character images, minigames, shop and persistence
- `assets/` — the uploaded character images (`Chiikawa.webp`, `Usagi.png`, `Hachiware.webp`)
