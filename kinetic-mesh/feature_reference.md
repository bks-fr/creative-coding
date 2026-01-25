# Kinetic Mesh - Feature Reference

**Version**: 1.0
**Date**: January 2026

## Overview
**Kinetic Mesh** is an interactive p5.js simulation where particles form a dynamic, interconnected network. Users can manipulate the physics, aesthetics, and behavior of the system in real-time through a comprehensive control panel.

## User Interface

### Splash Screen
- **Entry Experience**: Displays the "KINETIC MESH" title on a black background upon loading.
- **Behavior**: Automatically fades out after 1.5 seconds to reveal the simulation.

### Sidebar Menu
- **Navigation**: Accessible via a hamburger menu (☰) in the top-left corner.
- **Organization**: Controls are grouped into "Environment Properties" and "Particle Properties" for intuitive access.
- **Persistence**: Recent settings are applied immediately.

## Environment Properties

These controls affect the global physics and appearance of the canvas.

| Feature | Description | Range / Options |
| :--- | :--- | :--- |
| **Simulation Speed** | Controls the time step of the physics engine. Can pause the simulation at 0. | `0.0` - `5.0` |
| **Gravity** | Applies a downward force to all particles. | `0.0` - `0.5` |
| **Air Resistance** | Simulates atmospheric drag, affecting how quickly particles lose rotational momentum. | `Low` - `High` |
| **Enable Collisions** | Toggles elastic collisions. Includes rotational physics (spin) for geometric shapes based on friction. | `On` / `Off` |
| **Force Field** | Activates a mouse-driven force field. <br> *Sub-controls appear when checked.* | `On` / `Off` |
| ↳ **Strength** | Intensity of the force. | `0` - `5` |
| ↳ **Mode** | Switching between pushing particles away or pulling them in. | `Repel`, `Attract` |
| **Color Theme** | Instantly changes the color palette. | `Cyberpunk`, `Ocean`, `Fire`, `Forest`, `Sunset`, `Matrix`, `Monochrome`, `Golden`, `Arctic`, `Blueprint` |

## Particle Properties

These controls modify the individual characteristics of the n-body system.

| Feature | Description | Range / Options |
| :--- | :--- | :--- |
| **Particle Shape** | Defines the geometry of the particles. Squares and Triangles support rotational physics. | `Circle`, `Square`, `Triangle` |
| **Particle Count** | Adjusts the number of particles in the system. Note: High counts may impact performance. | `10` - `400` |
| **Max Particle Size** | Sets the maximum possible radius for particles. | `5px` - `50px` |
| **Pulse Mode** | Animates particle sizes using a sine wave function to create a "breathing" effect. <br> *Sub-controls appear when checked.* | `On` / `Off` |
| ↳ **Pulse Speed** | Frequency of the size oscillation. | `0.01` - `0.2` |
| **Motion Trails** | Controls the fade rate of the background, creating trail effects behind moving objects. | `Short` - `Long` |
| **Connection Width** | Adjusts the stroke weight of the lines connecting proximal particles. | `0.1px` - `5.0px` |

## Interactions

### Mouse & Touch
- **Drag Particle**: Click and hold any particle to grab and throw it. Physics (velocity) is retained upon release.
- **Force Field**: When Force Field is enabled, holding the **Left Mouse Button** anywhere on the canvas activates the Repel or Attract force.

### System Control
- **Restart Simulation**: A prominent button at the top of the sidebar instantly respawns all particles with random positions and velocities.
