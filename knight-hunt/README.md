# Knight Hunt — Arcade Chess

A fast-paced chess arcade game where you maneuver a White Knight (and promoted pawns) to capture Black pieces, survive enemy danger zones, and defeat the Black King.

## How to Run

1. Open the `knight-hunt` folder.
2. Double-click `index.html` to launch it in any modern browser.
   - *(Optional)* Serve locally with `python -m http.server 8000` or VS Code **Live Server**.

## Controls

- **Move / Capture:** Click a piece then click a target square, or drag and drop.
- **`M`:** Toggle legal move indicators (`÷2` final score when used).
- **`V`:** Toggle enemy danger zone overlay (`÷2` final score when used; `÷4` with Moves).
- **`P`:** Toggle **Practice Mode** (pauses timer; enables right-click marks).
- **`C`:** Clear highlights and arrows in Practice Mode.
- **`A`:** Toggle Audio On / Off.
- **`R`:** Restart the current mode.

### Practice Mode Annotations
- **Right-click** a square to toggle a highlight.
- **Right-click and drag** between squares to draw or remove an arrow.
- Hold **Shift** (green), **Alt** (red), or **Ctrl/Cmd** (blue) while right-clicking for extra colors.

## Hunt Mode Rules

- **Piece Values:** Pawn `+1`, Knight/Bishop `+3`, Rook `+5`, Queen `+9`, King `+0` (spawns at `100+` points).
- **Win / Loss:** Capturing the Black King ends the run immediately (Win if at least 1 Knight remains; Loss if your only Knight was recaptured).
- **Assist Penalties:** Using **Moves** or **Danger** divides your final score by `2` each (`÷4` if both are used).
- **Phase Piece Limits:** Starts with `5` Pawns, increasing to `6`, `7`, and `8` pieces as new pools unlock (`2` pieces spawn on phase change).
- **Recaptures & Multi-Piece Danger:** If you have more than 1 white piece and any are threatened, Black captures 1 piece per turn (priority: Knight then Pawn). When a recapture drops the board below the phase limit, 1 random piece spawns after 5 moves.
- **Pawn Escalation:** Pawns left alive for 10 captures start blinking slowly and have a 5% chance on subsequent captures to become a Black Knight (max 2 Black Knights on the board).
- **Queen Bonus:** Capturing a Queen spawns a friendly White Pawn. Advancing it to rank 8 promotes it to a 2nd Knight.

## Project Structure

- `core/` — Shared chess movement/attack math, Web Audio synth, and mode registry.
- `ui/` — Shared layout, board/piece themes, spawn/capture animations, and Practice Mode tools. Changes here apply to all modes.
- `modes/` — Isolated mode rules (`hunt`, `vanguard`, `mode3`). Adding or editing a mode never alters the others.