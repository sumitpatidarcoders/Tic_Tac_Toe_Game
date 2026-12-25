# Tic Tac Toe — Classic & Infinite

A clean, tactile Tic Tac Toe game built with vanilla HTML, CSS, and JavaScript. Designed with a warm editorial tabletop aesthetic (plus a dark slate theme), synthesized sound effects, and zero external dependencies.

## Features

- **Game Modes**:
  - **Vs AI** with 3 difficulty levels:
    - **Easy** — casual play with occasional smart blocks
    - **Medium** — tactical heuristic play
    - **Impossible** — true **Minimax with Alpha-Beta pruning** (unbeatable in Classic mode)
  - **2 Players** — local pass-and-play with custom player names
- **Board Rules**:
  - **Classic 3×3** — standard Tic Tac Toe rules
  - **Infinite (Vanishing) Mode** — each player keeps at most 3 marks on the board; the oldest mark fades and warns you before vanishing on your next turn, eliminating draws
- **Polished UX**:
  - Hand-drawn SVG `X` / `O` stroke animations & hover ghost previews
  - Pixel-accurate animated SVG strike-through winning line (responsive on resize)
  - Subtle canvas confetti celebration (respects `prefers-reduced-motion`)
  - **Undo** last move & smart **Hint** suggestion
  - Scoreboard with win streak tracking persisted in `localStorage`
  - Synthesized **Web Audio API** sound effects with mute toggle
  - **Light & Dark themes** (`Ivory & Ink` / `Midnight Slate`)
  - First-move rule selector (Alternate / Always X / Always O)
  - Full keyboard accessibility & screen-reader labels

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `1` – `9` | Place mark directly in cell |
| `↑` `↓` `←` `→` | Navigate grid cells |
| `U` / `Ctrl+Z` | Undo last move |
| `H` | Highlight best move hint |
| `R` | Restart / Play again |
| `M` | Mute / unmute sound |
| `T` | Toggle light / dark theme |

## Running Locally

No build step or dependencies required. Open `index.html` directly in any browser, or serve it with:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Project Structure

- `index.html` — Semantic HTML5 markup, SEO metadata, SVG favicon, settings dialog
- `style.css` — Design token system, light/dark themes, tactile surface textures, animations, responsive layout
- `app.js` — Game state machine, Alpha-Beta Minimax AI, Web Audio synth, confetti canvas, storage wrapper

## Author

Designed by [Sumit Patidar](https://my-portfolio-psi-seven-97.vercel.app/)
