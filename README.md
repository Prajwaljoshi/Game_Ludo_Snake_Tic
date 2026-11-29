# Classic Arcade Suite — Snake, Ludo & Cross and Circle

A self-contained, zero-dependency HTML/CSS/JavaScript multi-game web application featuring a unified main menu, pre-game setup screen, distinct per-game visual themes, and three complete classic games.

## How to Launch

Because all scripts use standard browser `<script defer>` loading and pure CSS/Canvas/SVG/Web Audio graphics, you can run the app in either of two ways:

1. **Direct Open (Instant):**
   Double-click `index.html` (or open `index.html` in Chrome, Edge, Firefox, or Safari).
2. **Local Static Server (Optional):**
   ```powershell
   # Using Python
   python -m http.server 8080
   # Or using Node.js
   npx serve .
   ```
   Then visit `http://localhost:8080`.

## Project Structure

- `index.html` — Unified application shell (Main Menu, Setup Screen, Game Stages, and Match Result Modal)
- `styles.css` — Responsive layouts and per-game visual themes (`menu`, `snake`, `ludo`, `tictactoe`)
- `js/audio.js` — Synthesized Web Audio API sound effects (with Sound On/Off toggle)
- `js/snake.js` — Snake engine with Canvas rendering, input buffering, D-pad/swipe support, and BFS-verified Hard obstacles
- `js/ludo.js` — 15×15 classic Ludo board, animated dice & hopping tokens, safe star squares, captures, bonus rolls, and Easy/Medium/Hard AI
- `js/tictactoe.js` — Interactive 3×3 Cross & Circle board, animated SVG marks & winning line, scoreboard, and Easy/Medium/Hard Minimax AI
- `js/main.js` — Menu state, setup configuration, persistent controls (`Restart`, `Change Settings`, `Back to Main Menu`), and modal orchestration
