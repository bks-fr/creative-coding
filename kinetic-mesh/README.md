# Kinetic Mesh

Developed with ![Antigravity IDE](https://img.shields.io/badge/Antigravity%20IDE-4285F4?logo=google&logoColor=white) ![p5.js](https://img.shields.io/badge/p5.js-ED225D?logo=p5dotjs&logoColor=white)

**Kinetic Mesh** is an interactive physics toy built with p5.js. Particles tumble, stack, drift on the air and hang together in an elastic mesh that stretches and snaps.

![Rubble scene in the Golden theme, with the controls open](media/SCREENSHOT_000.png)

## 🚀 Features

*   **Rigid-body physics**: circles, triangles, squares and hexagons collide as their true shapes, with friction, spin and stable piles.
*   **Elastic mesh**: threads are real springs. They change colour as they stretch, snap when overloaded and knit back together.
*   **Air**: drag, wind and swirling turbulence. Small particles are carried further, and spinning ones curve.
*   **Mutual gravity**: particles can attract or repel each other.
*   **Cursor tools**: grab and throw, repel, attract, swirl or blast.
*   **Five scenes**: Drift, Jelly, Rubble, Galaxy and Storm.
*   **Ten themes**: each one is a material as well as a palette, such as neon tubes, bubbles, metal or a technical drawing.
*   **String sliders**: every slider is a string you can pluck, and the control tray is the floor the particles rest on.

## 🎮 Controls

| Key | Action |
| :--- | :--- |
| `Space` | Pause or play |
| `R` | Restart the scene |
| `C` | Show or hide the controls |

*For every setting, see the [Feature Reference](feature_reference.md).*

## 🛠️ How to Run

Open `src/index.html` in a modern web browser. No server or build step is needed, but p5.js and the fonts load from the internet.

```bash
# MacOS
open src/index.html

# Linux
xdg-open src/index.html

# Windows
start src/index.html
```

## 🧩 Code

| File | Role |
| :--- | :--- |
| `src/physics.js` | Physics engine, independent of p5.js |
| `src/sketch.js` | Drawing and pointer input |
| `src/ui.js` | Settings, scenes and the control tray |
| `src/themes.js` | Theme definitions |

Run the physics tests with Node 20 or later:

```bash
node --test tests/physics.test.js
```

## 🎥 Demo

![Jelly scene in the Ocean theme](media/SCREENSHOT_001.png)
![Storm scene in the Arctic theme](media/SCREENSHOT_002.png)
