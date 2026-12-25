/** Drawing and pointer input. Physics lives in physics.js, controls in ui.js. */
const { World, Body, FIELD_RANGE, MUTUAL_SCALE } = Physics;

const LINK_DISTANCE = 150;
const SHADES = 10;              // Threads are batched into this many colour or opacity steps
const MAX_SPARKS = 400;
const SHAPE_NAMES = ['Circle', 'Triangle', 'Square', 'Hexagon'];
const FIELD_MODES = { Repel: 'Repel', Attract: 'Attract', Swirl: 'Vortex' };

let world;
let threadGrid;
let sparks = [];
let halos = [];                 // One pre-drawn glow per body colour
let paused = false;
let floorTarget = 0;

function setup() {
    createCanvas(windowWidth, windowHeight).parent('stage');
    world = new World(width, height);
    threadGrid = new Physics.Grid();
    buildTray({
        restart: populate,
        theme: prepareTheme,
        togglePause: () => (paused = !paused),
        floor: trayHeight => { floorTarget = Math.max(80, height - trayHeight); }
    });
    world.height = floorTarget;
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
    world.width = width;
    floorTarget = Math.max(80, height - document.getElementById('tray').offsetHeight);
}

// ---- Particles ----------------------------------------------------------------------------

function makeBody(x, y) {
    const b = new Body(x, y, 1);
    b.scale = random(0.5, 1);
    b.phase = random(TWO_PI);
    b.tint = floor(random(4));
    b.kind = floor(random(SHAPE_NAMES.length));
    b.flash = 0;
    b.angle = b.pangle = random(TWO_PI);
    sizeBody(b);
    return b;
}

function sizeBody(b) {
    const pulse = settings.pulse ? 1 + 0.3 * sin(world.time * settings.pulse + b.phase) : 1;
    const shape = settings.shape === 'Mixed' ? SHAPE_NAMES[b.kind] : settings.shape;
    b.setShape(shape, settings.size * b.scale * pulse);
}

function scatterBody() {
    const m = settings.size;
    const b = makeBody(random(m, width - m), random(m, max(m, world.height - m)));
    const heading = random(TWO_PI), speed = random(0.5, 2);
    b.vx = cos(heading) * speed;
    b.vy = sin(heading) * speed;
    b.spin = random(-0.05, 0.05);
    return b;
}

function populate() {
    world.clear();
    sparks = [];
    const n = settings.count, layout = SCENES[sceneName].layout;
    const cx = width / 2, cy = world.height / 2;

    if (layout === 'block') {
        // A square slab, dropped at a slight tilt.
        const gap = 38, cols = ceil(sqrt(n * 1.6)), rows = ceil(n / cols), tilt = 0.18;
        const fit = min(1, (width * 0.8) / (cols * gap), (world.height * 0.7) / (rows * gap));
        for (let i = 0; i < n; i++) {
            const row = floor(i / cols);
            const x = (i % cols - (cols - 1) / 2 + (row % 2) * 0.5) * gap * fit;
            const y = (row - (rows - 1) / 2) * gap * 0.87 * fit;
            world.add(makeBody(cx + x * cos(tilt) - y * sin(tilt), cy * 0.8 + x * sin(tilt) + y * cos(tilt)));
        }
    } else if (layout === 'disc') {
        // A disc spinning at roughly the speed that balances its own gravity.
        const R = min(width, world.height) * 0.45;
        for (let i = 0; i < n; i++) {
            const d = R * sqrt((i + 1) / n), a = i * 2.39996;
            const b = world.add(makeBody(cx + cos(a) * d, cy + sin(a) * d));
            b.orbit = { d, a };
        }
        const total = world.bodies.reduce((m, b) => m + b.mass, 0);
        for (const b of world.bodies) {
            const { d, a } = b.orbit;
            const speed = sqrt(max(0, settings.mutual) * MUTUAL_SCALE * total * d) / R;
            b.vx = -sin(a) * speed;
            b.vy = cos(a) * speed;
        }
    } else {
        for (let i = 0; i < n; i++) world.add(scatterBody());
    }
}

function applySettings() {
    const p = world.params;
    for (const key of ['gravity', 'mutual', 'air', 'wind', 'turbulence', 'collisions', 'bounce',
        'friction', 'elasticity', 'tear']) p[key] = settings[key];
    p.linkDistance = LINK_DISTANCE;
    world.truncate(settings.count);
    while (world.bodies.length < settings.count) world.add(scatterBody());
    for (const b of world.bodies) sizeBody(b);
}

// ---- Pointer ------------------------------------------------------------------------------

function mousePressed(event) {
    if (event && event.target !== drawingContext.canvas) return;
    if (settings.tool === 'Blast') {
        world.shockwave(mouseX, mouseY, settings.strength * 6);
    } else if (settings.tool === 'Grab') {
        // Nearest particle within a forgiving radius.
        let best = null, bestDistance = Infinity;
        for (const b of world.bodies) {
            const d = dist(mouseX, mouseY, b.x, b.y);
            if (d < max(b.r * 2, 22) && d < bestDistance) { best = b; bestDistance = d; }
        }
        if (best) world.grab(best, mouseX, mouseY);
    } else {
        world.field = { x: mouseX, y: mouseY, mode: FIELD_MODES[settings.tool], strength: settings.strength };
    }
}

function mouseReleased() {
    world.release();
    world.field = null;
}

function followPointer() {
    if (world.field) { world.field.x = mouseX; world.field.y = mouseY; }
    if (world.grabbed) {
        world.grabbed.x = constrain(mouseX, 0, width);
        world.grabbed.y = constrain(mouseY, 0, world.height);
    }
}

// ---- Frame --------------------------------------------------------------------------------

function draw() {
    const frames = min(deltaTime / (1000 / 60), 3);
    // The floor follows the tray, so opening the controls lifts the particles.
    const gap = floorTarget - world.height;
    world.height = abs(gap) < 0.5 ? floorTarget : world.height + gap * min(1, 0.18 * frames);

    applySettings();
    followPointer();
    if (!paused) {
        world.advance(frames * settings.speed);
        takeEvents();
        moveSparks(frames * min(settings.speed, 2));
    }
    for (const b of world.bodies) {
        const t = paused ? 1 : world.alpha;
        b.dx = b.px + (b.x - b.px) * t;
        b.dy = b.py + (b.y - b.py) * t;
        b.da = b.pangle + (b.angle - b.pangle) * t;
        b.flash *= pow(0.88, frames);
    }

    const theme = THEMES[themeName], ctx = drawingContext;
    ctx.save();
    drawGround(ctx, theme);
    drawThreads(ctx, theme);
    drawBodies(ctx, theme);
    drawEffects(ctx, theme);
    ctx.restore();
    for (const s of strings) s.tick();
}

function takeEvents() {
    for (const e of world.events) {
        if (e.type === 'impact') {
            const heat = min(1, e.speed / 14);
            e.a.flash = max(e.a.flash, heat);
            if (e.b) e.b.flash = max(e.b.flash, heat);
            // Sparks spray along the surface that was struck.
            for (let i = 0; i < e.speed / 2.5; i++) {
                const side = random() < 0.5 ? -1 : 1, v = random(0.3, 0.9) * e.speed * side;
                addSpark(e.x, e.y, -e.ny * v + random(-1, 1), e.nx * v + random(-1, 1));
            }
        } else {
            for (let i = 0; i < 5; i++) addSpark(e.x, e.y, random(-3, 3), random(-3, 3));
        }
    }
    world.events.length = 0;
}

function addSpark(x, y, vx, vy) {
    if (sparks.length < MAX_SPARKS) sparks.push({ x, y, vx, vy, life: 1, fade: random(0.03, 0.07) });
}

function moveSparks(frames) {
    for (const s of sparks) {
        s.vy += settings.gravity * frames;
        s.x += s.vx * frames;
        s.y += s.vy * frames;
        s.vx *= pow(0.96, frames);
        s.vy *= pow(0.96, frames);
        s.life -= s.fade * frames;
    }
    sparks = sparks.filter(s => s.life > 0);
}

// ---- Drawing ------------------------------------------------------------------------------

/** Pre-draw one soft halo per body colour; blurring live would be far too slow. */
function prepareTheme() {
    halos = THEMES[themeName].bodies.map(c => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        const g = canvas.getContext('2d');
        const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        for (const [at, a] of [[0, 'cc'], [0.3, '66'], [0.6, '1c'], [1, '00']]) fade.addColorStop(at, c + a);
        g.fillStyle = fade;
        g.fillRect(0, 0, 128, 128);
        return canvas;
    });
}

function drawGround(ctx, theme) {
    const top = groundTop(theme), bottom = groundBottom(theme);
    let fill = top;
    if (top !== bottom) {
        fill = ctx.createLinearGradient(0, 0, 0, world.height);
        fill.addColorStop(0, top);
        fill.addColorStop(1, bottom);
    }
    ctx.globalAlpha = 1 - settings.trails;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);

    if (theme.backdrop === 'grid') {
        ctx.lineWidth = 1;
        for (const [step, tone] of [[24, 0.07], [120, 0.16]]) {
            ctx.strokeStyle = mixColor(top, theme.thread, tone);
            ctx.beginPath();
            for (let x = step + 0.5; x < width; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
            for (let y = step + 0.5; y < height; y += step) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
            ctx.stroke();
        }
    } else if (theme.backdrop === 'dots') {
        ctx.fillStyle = mixColor(top, theme.thread, 0.35);
        for (let x = 14; x < width; x += 28) {
            for (let y = 14; y < height; y += 28) ctx.fillRect(x, y, 1.5, 1.5);
        }
    }
    ctx.globalAlpha = 1;
}

function drawThreads(ctx, theme) {
    const batches = Array.from({ length: SHADES }, () => new Path2D());
    const elastic = settings.elasticity > 0;
    const put = (a, b, t) => {
        const path = batches[constrain(floor(t * SHADES), 0, SHADES - 1)];
        path.moveTo(a.dx, a.dy);
        path.lineTo(b.dx, b.dy);
    };
    if (elastic) {
        // Real links: colour shows how close each one is to snapping.
        for (const l of world.links) put(l.a, l.b, max(l.strain / settings.tear, -l.strain * 0.8));
    } else {
        threadGrid.eachPair(world.bodies, LINK_DISTANCE, width, world.height, (a, b) => {
            const d = Math.hypot(a.dx - b.dx, a.dy - b.dy);
            if (d < LINK_DISTANCE) put(a, b, 1 - d / LINK_DISTANCE);
        });
    }
    ctx.lineCap = 'round';
    ctx.setLineDash(theme.dash || []);
    batches.forEach((path, i) => {
        const t = i / (SHADES - 1);
        ctx.strokeStyle = elastic ? mixColor(theme.thread, theme.strain, t) : theme.thread;
        ctx.globalAlpha = elastic ? 0.75 + 0.25 * t : 0.06 + 0.9 * t;
        // A stretched thread thins out.
        ctx.lineWidth = settings.lineWidth * (elastic ? 1.15 - 0.4 * t : 1);
        ctx.stroke(path);
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
}

function traceBody(ctx, b) {
    ctx.beginPath();
    const def = Physics.SHAPES[b.shape];
    if (!def) {
        ctx.arc(b.dx, b.dy, b.r, 0, TWO_PI);
        return;
    }
    for (let i = 0; i < def.sides; i++) {
        const t = b.da + def.start + i * TWO_PI / def.sides;
        ctx.lineTo(b.dx + Math.cos(t) * b.bound, b.dy + Math.sin(t) * b.bound);
    }
    ctx.closePath();
}

function drawBodies(ctx, theme) {
    if (theme.glow > 0) {
        ctx.globalCompositeOperation = 'lighter';
        for (const b of world.bodies) {
            const size = b.bound * (3 + b.flash * 3);
            ctx.globalAlpha = min(1, theme.glow * (0.6 + b.flash));
            ctx.drawImage(halos[b.tint], b.dx - size, b.dy - size, size * 2, size * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    }
    ctx.lineJoin = 'round';
    for (const b of world.bodies) {
        FINISHES[theme.finish](ctx, b, theme.bodies[b.tint], theme);
        const held = world.grabbed && world.grabbed.body === b;
        if (held || b.flash > 0.05) {
            traceBody(ctx, b);
            ctx.globalAlpha = held ? 0.9 : b.flash * 0.8;
            ctx.fillStyle = held ? theme.ink : theme.strain;
            ctx.fill();
            ctx.globalAlpha = 1;
        }
    }
}

/** A line from the centre, so that spin is visible on round bodies. */
function drawSpoke(ctx, b, from, to) {
    const c = Math.cos(b.da), s = Math.sin(b.da);
    ctx.beginPath();
    ctx.moveTo(b.dx + c * b.r * from, b.dy + s * b.r * from);
    ctx.lineTo(b.dx + c * b.r * to, b.dy + s * b.r * to);
    ctx.stroke();
}

const FINISHES = {
    solid(ctx, b, tone, theme) {
        traceBody(ctx, b);
        ctx.fillStyle = tone;
        ctx.fill();
        // A thin edge keeps touching particles of the same colour apart.
        ctx.strokeStyle = groundBottom(theme);
        ctx.lineWidth = 1;
        ctx.stroke();
    },
    tube(ctx, b, tone, theme) {
        traceBody(ctx, b);
        ctx.fillStyle = groundTop(theme);
        ctx.fill();
        ctx.strokeStyle = tone;
        ctx.lineWidth = max(1.5, b.r * 0.2);
        ctx.stroke();
        if (b.shape === 'Circle') drawSpoke(ctx, b, 0.35, 0.8);
    },
    ember(ctx, b, tone) {
        const g = ctx.createRadialGradient(b.dx, b.dy, 0, b.dx, b.dy, b.bound);
        g.addColorStop(0, '#fff2c4');
        g.addColorStop(0.45, tone);
        g.addColorStop(1, mixColor(tone, '#3a0a04', 0.55));
        traceBody(ctx, b);
        ctx.fillStyle = g;
        ctx.fill();
    },
    bubble(ctx, b, tone) {
        traceBody(ctx, b);
        ctx.fillStyle = tone;
        ctx.globalAlpha = 0.4;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = tone;
        ctx.lineWidth = max(1, b.r * 0.1);
        ctx.stroke();
        // Highlight stays towards the light, whatever the spin.
        ctx.beginPath();
        ctx.arc(b.dx - b.r * 0.32, b.dy - b.r * 0.32, b.r * 0.17, 0, TWO_PI);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
    },
    metal(ctx, b, tone) {
        const g = ctx.createLinearGradient(b.dx - b.r, b.dy - b.r, b.dx + b.r, b.dy + b.r);
        g.addColorStop(0, mixColor(tone, '#ffffff', 0.55));
        g.addColorStop(0.45, tone);
        g.addColorStop(1, mixColor(tone, '#2a1602', 0.6));
        traceBody(ctx, b);
        ctx.fillStyle = g;
        ctx.fill();
    },
    draft(ctx, b, tone, theme) {
        traceBody(ctx, b);
        ctx.fillStyle = groundTop(theme);
        ctx.fill();
        ctx.strokeStyle = tone;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Centre mark, as on a technical drawing.
        ctx.lineWidth = 0.75;
        drawSpoke(ctx, b, -0.45, 0.45);
        b.da += HALF_PI;
        drawSpoke(ctx, b, -0.45, 0.45);
        b.da -= HALF_PI;
    }
};

function drawEffects(ctx, theme) {
    ctx.strokeStyle = theme.strain;
    ctx.lineWidth = 1.5;
    for (const s of sparks) {
        ctx.globalAlpha = s.life;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 2, s.y - s.vy * 2);
        ctx.stroke();
    }
    for (const s of world.shocks) {
        const fade = 1 - s.radius / s.range;
        ctx.globalAlpha = fade;
        ctx.lineWidth = 1 + 7 * fade;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, TWO_PI);
        ctx.stroke();
    }
    if (world.field) {
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(world.field.x, world.field.y, FIELD_RANGE, 0, TWO_PI);
        ctx.stroke();
    }
    if (world.grabbed) {
        // The elastic between the cursor and the particle.
        const g = world.grabbed, c = Math.cos(g.body.da), s = Math.sin(g.body.da);
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(g.body.dx + g.lx * c - g.ly * s, g.body.dy + g.lx * s + g.ly * c);
        ctx.lineTo(g.x, g.y);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}
