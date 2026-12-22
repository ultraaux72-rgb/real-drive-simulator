# REAL DRIVE — 3D Highway Racing

A polished, mobile-friendly 3D endless highway racing game built with HTML5, CSS3, ES modules, bundled Three.js (`0.172.0`, MIT license), Web Audio API synthesis, and `LocalStorage`.

Zero external CDN dependencies or build tools are required.

## Project Structure

```text
REAL-DRIVE/
├── index.html          # Game shell, import map, inline SVG favicon, all 7 UI screens
├── style.css           # Dark automotive UI, responsive landscape/portrait & touch controls
├── package.json        # Local dev/start/check scripts
├── vercel.json         # Static Vercel deployment config & caching headers
├── .gitignore
├── .vercelignore
├── src/
│   ├── main.js         # App bootstrap & module wiring
│   ├── game.js         # Three.js engine, dusk sky, PMREM reflections, road loop, adaptive DPR
│   ├── player.js       # 4 sculpted sports cars, lane physics, body roll/pitch, nitro flames
│   ├── traffic.js      # Object-pooled traffic vehicles, fair spawning, collision & near-miss
│   ├── controls.js     # Touch/pointer buttons, canvas swipe, keyboard & scroll lock
│   ├── effects.js      # Collision sparks, high-speed streaks, camera shake
│   ├── audio.js        # Procedural Web Audio engine (RPM, nitro, near-miss, crash, UI)
│   ├── garage.js       # Vehicle catalog, stats, and unlock progression
│   ├── storage.js      # Safe LocalStorage save/load with corruption recovery
│   └── ui.js           # All 7 screens, throttled HUD updates, orientation prompt
└── assets/
    └── vendor/
        ├── three.module.min.js   # Three.js 0.172.0 ES module (MIT)
        └── three.core.min.js     # Three.js 0.172.0 core dependency (MIT)
```

## Run Locally on PC

ES modules require an HTTP server (opening `index.html` directly via `file://` will be blocked by browser CORS rules).

### Option 1 — Python (built into macOS/Linux, optional on Windows)
```bash
cd REAL-DRIVE
python3 -m http.server 8080
```
*(On Windows, use `python -m http.server 8080` or `py -m http.server 8080`.)*

### Option 2 — Node.js
```bash
cd REAL-DRIVE
npm start
```
*(Runs `npx --yes serve . -l 8080`.)*

### Option 3 — VS Code
Install the **Live Server** extension, right-click `index.html`, and select **Open with Live Server**.

Open `http://localhost:8080` in your browser. To play on an Android phone on the same Wi-Fi network, visit `http://<YOUR_PC_LAN_IP>:8080` in Chrome and rotate to landscape.

### Verify Syntax
```bash
npm run check
```

## Controls

- **Mobile / Touch**: On-screen `LEFT`, `RIGHT`, `BRAKE`, and `NITRO` buttons, or swipe left/right on the road.
- **Desktop / Keyboard**: `A` / `←` left, `D` / `→` right, `S` / `↓` brake, `Space` / `Shift` / `W` / `↑` nitro, `P` / `Esc` pause.

## Vercel Deployment Settings (Not Deployed Yet)

This project is preconfigured as a static site via `vercel.json`:

| Setting | Value |
| --- | --- |
| **Framework Preset** | `Other` (`null`) |
| **Root Directory** | `./` (or `REAL-DRIVE` if inside a parent repo) |
| **Install Command** | *(empty / none)* |
| **Build Command** | *(empty / none)* |
| **Output Directory** | `.` |

### Deploy via Vercel Dashboard (GitHub)
1. Push the `REAL-DRIVE` folder to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Confirm the settings above (auto-detected from `vercel.json`) and click **Deploy**.

### Deploy via Vercel CLI
```bash
cd REAL-DRIVE
npx vercel
```
When ready for production:
```bash
npx vercel --prod
```

## Notes

- **Three.js Vendor Bundle**: `assets/vendor/three.module.min.js` and `assets/vendor/three.core.min.js` are bundled locally (Three.js `0.172.0`, MIT License) so the game works offline and deploys cleanly without external CDNs.
- **Progress Storage**: Best score, total distance, unlocked cars, selected car, audio mute, and Low Graphics Mode are stored in browser `LocalStorage` (`real_drive_save_v1`).
