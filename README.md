# Naqsh: Picture Logic

A free nonogram logic puzzle game from Miftah Studios. Use the number clues to fill the grid and reveal tile patterns, lanterns and domes. It plays in the Miftah Arcade.

- Plain HTML, CSS and JavaScript; no engine, no build step. About 40 KB.
- No accounts, ads or trackers. Progress is saved on the device only (`localStorage` key `naqsh-v1`).
- Works offline after the first visit (`sw.js`).
- No music: short synthesised taps and a frame-drum flourish, with a mute button.

## Puzzles

All 30 pictures are in `puzzles.js` (`#` filled, `.` empty). Every picture must have exactly one solution that line logic alone can reach, so no puzzle ever needs a guess. Check them after any change:

```
node tools/check-puzzles.mjs
```

Pictures show geometry, architecture and objects only: no people, animals, faces or calligraphy. Any "Did you know?" captions must come from the Miftah AICP library before they are added.

## Run locally

```
python -m http.server 5180
```
