# Captain's Wheel 3D

- `../index.html` page and buttons (`index.html` here only forwards to it), `game.js` rules/events/sounds/voices, `view.js` the 3D picture.
- `blender/*.py` build every model. `sh tools/build.sh` rebuilds `assets/models.glb` and `vendor/engine.js` (needs Blender and Node).
- Voice clips are shared with the 2D game in `../voices/`.
- Needs a web server (not a double-clicked file): `python3 -m http.server` in the parent folder, then open `/`.
- Try a holiday early with `?holiday=christmas`, `halloween`, `easter`, `newyear` or `july4`.
