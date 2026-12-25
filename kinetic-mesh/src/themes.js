/**
 * Themes are materials as much as colours. Each one sets:
 *   ground    canvas colour, or [top, bottom] for a gradient
 *   ink       text and controls
 *   bodies    particle colours
 *   thread    relaxed mesh;  strain: stretched mesh, sparks and the lit part of sliders
 *   tray      control tray colour; defaults to the ground, slightly lifted
 *   finish    solid | tube (hollow, lit edge) | ember (hot core) | bubble | metal | draft
 *   glow      strength of the additive halo (dark grounds only)
 *   dash      thread dash pattern
 *   backdrop  plain | grid | dots
 */
const THEMES = {
    Cyberpunk: {
        ground: '#1b1038', ink: '#f3ecff', bodies: ['#ff3d94', '#2fe6ff', '#ffd84a', '#9d74ff'],
        thread: '#5f7dff', strain: '#ff3d94', finish: 'tube', glow: 0.5, backdrop: 'grid'
    },
    Ocean: {
        ground: ['#0a4a5e', '#04202f'], ink: '#e6f7f1', bodies: ['#5fe0cf', '#a8f0dc', '#2ba8b8', '#ff9478'],
        thread: '#4fb9bd', strain: '#ff9478', finish: 'bubble', glow: 0.15, backdrop: 'plain'
    },
    Fire: {
        ground: '#2a0c08', ink: '#ffe9d2', bodies: ['#ff5a1f', '#ff9326', '#ffc84f', '#d92e1c'],
        thread: '#c2441c', strain: '#ffe08a', finish: 'ember', glow: 0.7, backdrop: 'plain'
    },
    Forest: {
        ground: '#17301f', ink: '#eef3dc', bodies: ['#8cbf6a', '#e8b46c', '#d8693c', '#d6e6b8'],
        thread: '#6d9460', strain: '#f0a458', finish: 'solid', glow: 0, backdrop: 'plain'
    },
    Sunset: {
        ground: ['#3b1f63', '#d8586a'], tray: '#4b1f4a', ink: '#fff0e0', bodies: ['#ffdf9e', '#ff9d73', '#ffc2a8', '#5a2a78'],
        thread: '#ffb59a', strain: '#fff3b8', finish: 'solid', glow: 0, backdrop: 'plain'
    },
    Matrix: {
        ground: '#03140a', ink: '#c9ffd9', bodies: ['#27e36f', '#0fa34a', '#8dffb4', '#14c95c'],
        thread: '#12893f', strain: '#d6ffe3', finish: 'tube', glow: 0.35, dash: [2, 5], backdrop: 'dots'
    },
    Monochrome: {
        ground: '#e6e6e6', ink: '#141414', bodies: ['#141414', '#4a4a4a', '#8a8a8a', '#ffffff'],
        thread: '#6a6a6a', strain: '#000000', finish: 'solid', glow: 0, backdrop: 'plain'
    },
    Golden: {
        ground: '#211505', ink: '#fbeecb', bodies: ['#e0ac35', '#f6d774', '#a8741c', '#d9c9a0'],
        thread: '#8f6a24', strain: '#fff0b0', finish: 'metal', glow: 0.1, backdrop: 'plain'
    },
    Arctic: {
        ground: ['#f2f8fa', '#bcd8e4'], ink: '#123a4f', bodies: ['#2c7596', '#6cb3cc', '#154a63', '#f0704f'],
        thread: '#5f98b0', strain: '#e0502c', finish: 'bubble', glow: 0, backdrop: 'plain'
    },
    Blueprint: {
        ground: '#1a4aa3', ink: '#f2f6ff', bodies: ['#ffffff', '#cfe0ff', '#ffffff', '#ffe27a'],
        thread: '#a9c4f7', strain: '#ffe27a', finish: 'draft', glow: 0, dash: [7, 4], backdrop: 'grid'
    }
};

/** Mix two #rrggbb colours; t = 0 gives a, t = 1 gives b. */
function mixColor(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const channel = shift => {
        const x = (pa >> shift) & 255, y = (pb >> shift) & 255;
        return Math.round(x + (y - x) * t);
    };
    return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

const groundTop = theme => (Array.isArray(theme.ground) ? theme.ground[0] : theme.ground);
const groundBottom = theme => (Array.isArray(theme.ground) ? theme.ground[1] : theme.ground);
