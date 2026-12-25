# Kinetic Mesh - Feature Reference

**Version**: 2.0
**Date**: December 2026

## Layout

The simulation fills the window. The bar along the bottom holds the scenes, the themes and the Pause, Restart and Controls buttons. Its top edge is the floor of the simulation, so opening the controls lifts the particles instead of covering them.

## Scenes

Choosing a scene resets every setting except the theme and the cursor tool, then restarts. Small screens get fewer particles.

| Scene | What happens |
| :--- | :--- |
| **Drift** | A loose elastic mesh carried by gentle eddies |
| **Jelly** | A soft slab drops, wobbles and settles |
| **Rubble** | Mixed shapes fall and pile up |
| **Galaxy** | A spinning disc held together by its own gravity |
| **Storm** | Strong wind and turbulence keep tearing the mesh apart |

## Settings

| Setting | Effect | Range |
| :--- | :--- | :--- |
| **Gravity** | Downward pull | Off - `0.5` |
| **Pull between particles** | Attraction or repulsion between every pair | `1` apart - `1` together |
| **Speed** | Rate of simulated time | `0.1` - `5` |
| **Resistance** | Air density. Wind, turbulence and curving spin all need some. | Off - `0.2` |
| **Wind** | Steady sideways air | `5` left - `5` right |
| **Turbulence** | Strength of the swirling eddies | Off - `8` |
| **Shape** | Particle outline, used for collisions too | `Circle`, `Triangle`, `Square`, `Hexagon`, `Mixed` |
| **Collisions** | Whether particles hit each other. They always hit the walls. | On / Off |
| **Count** | Number of particles | `10` - `400` |
| **Largest size** | Radius of the biggest particles | `5` - `50` px |
| **Bounce** | Speed kept after an impact | `0` - `100%` |
| **Surface grip** | Friction between touching surfaces | `0` - `100%` |
| **Pulse** | Speed of the breathing effect | Off - `0.2` |
| **Stiffness** | Strength of the threads. When off, they are drawn but carry no force. | Off - `100%` |
| **Stretch before snapping** | How far past its resting length a thread can go | `10%` - `300%` |
| **Thread width** | Line thickness | `0.1` - `5` px |
| **Trails** | How long movement lingers on screen | Off - `90%` |

## Cursor

| Tool | Press on the canvas to |
| :--- | :--- |
| **Grab** | Pull a particle on an elastic. Let go while moving to throw it. |
| **Repel** / **Attract** | Push particles away or draw them in |
| **Swirl** | Spin nearby particles around the cursor |
| **Blast** | Send out a shockwave |

**Force** sets the strength of every tool except Grab.

## Themes

`Cyberpunk`, `Ocean`, `Fire`, `Forest`, `Sunset`, `Matrix`, `Monochrome`, `Golden`, `Arctic`, `Blueprint`

A theme changes the colours, how particles and threads are drawn, the backdrop and the control tray. Monochrome and Arctic are light.

## How the physics works

- The world advances in fixed steps of 1/120 s, so behaviour does not depend on the display's refresh rate. On a machine that cannot keep up, it slows down instead of becoming unstable.
- Contacts are solved with sequential impulses, including friction and spin.
- Threads are damped springs solved together with the contacts, which keeps them stable at any stiffness. Each particle holds up to six.
