# OmniShift: Hero Protocol

Lightweight browser-based 3D action MVP built with `Three.js`, vanilla ES modules, and static assets only. The game is designed as a polished vertical slice that runs on desktop browsers and mobile browsers without a bundler.

## Features

- Compact stylized city with roads, sidewalks, rooftops, alleys, park, props, fog, sky gradient, and day/night tinting
- Responsive movement with acceleration, sprinting, jump physics, air control, camera smoothing, and per-form FOV
- Three transformation forms:
  - `Velocity`: high speed dash fighter
  - `Titan`: heavy bruiser with ground slam
  - `Phantom`: stealth form with invisibility crits
- Enemy variants with patrol, search, chase, attack, alert behavior, health bars, hit reactions, and wave spawning
- Mission loop with defeat, protect, reach, and destroy event types
- Lightweight progression with score, XP, level upgrades, and saved high scores
- Mobile support with virtual joystick and touch action buttons
- Synthesized audio using Web Audio, no external sound downloads required
- Debug mode with FPS, spawn buttons, and collision visualization

## Structure

```text
src/
  core/
    GameManager.js
    SceneManager.js
  systems/
    EnemyManager.js
    InputManager.js
    MissionManager.js
    SaveManager.js
  entities/
    Enemy.js
    Player.js
  ui/
    UIManager.js
  audio/
    AudioManager.js
  effects/
    FXManager.js
  utils/
    constants.js
    math.js
    ObjectPool.js
  assets/
    models/
    textures/
    audio/
    styles/
      main.css
index.html
```

## Run Locally

Because this is a static ES-module project, any local static server works.

### Option 1: Python

```bash
python -m http.server 4173
```

Open `http://localhost:4173`.

### Option 2: VS Code Live Server

Serve the repo root and open `index.html`.

## Controls

### Desktop

- `WASD`: move
- `Shift`: sprint
- `Space`: jump
- `Mouse`: look
- `Click`: attack
- `Q`: open radial form selector
- `E`: use current form ability
- `P`: pause
- `F3`: debug tools

### Mobile

- Left joystick: move
- Right buttons: attack, ability, jump, form selector

## Deployment

This is a static site. No build step is required.

### Vercel

1. Import the repo as a new project.
2. Framework preset: `Other`.
3. Build command: leave empty.
4. Output directory: repo root.
5. Deploy.

Optional `vercel.json` if you want an explicit static config:

```json
{
  "cleanUrls": true
}
```

### Netlify

1. Create a new site from the repo.
2. Build command: leave empty.
3. Publish directory: `.`
4. Deploy.

### GitHub Pages

1. Push the repo to GitHub.
2. Open `Settings -> Pages`.
3. Choose `Deploy from a branch`.
4. Select your default branch and `/root`.
5. Save.

## Production Checklist

- Verify mobile touch controls on Android Chrome and Safari iOS
- Confirm CDN access to `three` and `es-module-shims`
- Test pointer lock on Chrome, Edge, Firefox
- Profile render cost with browser performance tools
- Lower `renderer.setPixelRatio()` cap further if mobile thermals are too high
- Replace synthesized audio with compressed `.ogg` assets later if desired
- Remove or hide debug panel before public release if you do not want cheats exposed

## Optimization Notes

- Uses low-poly procedural geometry instead of heavy assets
- Static world meshes avoid expensive runtime generation after boot
- Renderer pixel ratio is capped for mobile safety
- Shadows can be disabled from settings
- Effects use a small object pool and short-lived meshes
- Collision checks use simple expanded `Box3` bounds
- World size remains compact to keep enemy, mission, and radar updates cheap

## Future Expansion

- Add real character and enemy animation clips via `AnimationMixer`
- Add wall-run surfaces and ledge hops to the speed form
- Introduce ranged enemy attacks and boss encounters
- Swap procedural props with compressed GLB assets
- Add side missions, upgrade shop, and permanent unlock trees
