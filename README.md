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
| 🎈 **Play** | Two minigames: **Star Catch** and **Balloon Pop**. Scores earn coins, happiness and XP. Watch out for bombs in Balloon Pop! |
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

## Files

- `index.html` — page structure
- `styles.css` — layout, character animations and visual effects
- `game.js` — game state, frame-by-frame canvas animation of the character images, minigames, shop and persistence
- `assets/` — the uploaded character images (`Chiikawa.webp`, `Usagi.png`, `Hachiware.webp`)
