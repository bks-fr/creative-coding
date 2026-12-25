// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { World, Body, SHAPES, collide } = require('../src/physics.js');

function seeded(seed) {
    return () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

function makeWorld(params, w = 1000, h = 800) {
    const world = new World(w, h, seeded(1));
    Object.assign(world.params, { air: 0 }, params);
    return world;
}

function put(world, x, y, r = 12, shape = 'Circle', vx = 0, vy = 0) {
    const b = world.add(new Body(x, y, r, shape));
    b.vx = vx;
    b.vy = vy;
    return b;
}

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} !~ ${b}`);

test('head-on elastic collision of equal circles swaps velocities', () => {
    const w = makeWorld({ bounce: 1, friction: 0 });
    const a = put(w, 400, 400, 12, 'Circle', 3);
    const b = put(w, 460, 400);
    w.advance(6); w.advance(6); w.advance(6); w.advance(6);
    near(a.vx, 0, 1e-6);
    near(b.vx, 3, 1e-6);
});

test('off-centre polygon hits conserve linear and angular momentum', () => {
    for (const shape of Object.keys(SHAPES)) {
        const w = makeWorld({ bounce: 0.7, friction: 0.5 });
        put(w, 400, 400, 20, shape, 4);
        put(w, 470, 411, 14, shape, -2);
        const total = () => w.bodies.reduce((s, b) => [
            s[0] + b.mass * b.vx, s[1] + b.mass * b.vy,
            s[2] + b.mass * (b.x * b.vy - b.y * b.vx) + b.inertia * b.spin
        ], [0, 0, 0]);
        const before = total();
        const start = w.kineticEnergy();
        for (let i = 0; i < 30; i++) w.advance(1);
        const after = total();
        assert.ok(w.bodies[1].vx > 0, `${shape} pair should have collided`);
        near(after[0], before[0], 1e-6, shape);
        near(after[1], before[1], 1e-6, shape);
        // Push-out moves bodies slightly, so angular momentum gets a small tolerance.
        near(after[2], before[2], Math.abs(before[2]) * 0.01, shape);
        assert.ok(w.kineticEnergy() <= start + 1e-6, `${shape} gained energy`);
    }
});

test('dropped square comes to rest flat on the floor', () => {
    const w = makeWorld({ gravity: 0.3, bounce: 0.2, friction: 0.6 });
    const b = put(w, 500, 600, 20, 'Square');
    b.angle = 0.5;
    for (let i = 0; i < 900; i++) w.advance(1);
    near(b.y, 780, 1, 'height');
    const quarter = Math.PI / 2;
    const tilt = Math.abs(b.angle - Math.round(b.angle / quarter) * quarter);
    near(tilt, 0, 0.01, 'tilt');
    near(Math.hypot(b.vx, b.vy), 0, 0.01, 'speed');
});

test('a stack of boxes stays standing', () => {
    const w = makeWorld({ gravity: 0.3, bounce: 0, friction: 0.6 });
    const boxes = [0, 1, 2, 3, 4].map(i => put(w, 500, 780 - i * 40, 20, 'Square'));
    for (let i = 0; i < 1200; i++) w.advance(1);
    boxes.forEach((b, i) => {
        near(b.x, 500, 2, `box ${i} x`);
        near(b.y, 780 - i * 40, 3, `box ${i} y`);
    });
});

test('air resistance gives a terminal velocity, lower for smaller bodies', () => {
    const w = makeWorld({ gravity: 0.1, air: 0.1, collisions: false }, 1000, 1e6);
    const small = put(w, 200, 100, 6);
    const big = put(w, 600, 100, 24);
    for (let i = 0; i < 600; i++) w.advance(1);
    const v = small.vy;
    for (let i = 0; i < 60; i++) w.advance(1);
    near(small.vy, v, 1e-3, 'steady');
    assert.ok(small.vy < big.vy);
});

test('still air slows a body and wind carries it along', () => {
    const w = makeWorld({ air: 0.1 });
    const b = put(w, 100, 400, 12, 'Circle', 10);
    for (let i = 0; i < 20; i++) w.advance(1);
    assert.ok(b.vx > 0 && b.vx < 6);
    const w2 = makeWorld({ air: 0.1, wind: 2 }, 1e5);
    const c = put(w2, 100, 400);
    for (let i = 0; i < 300; i++) w2.advance(1);
    near(c.vx, 2, 0.05);
});

test('Magnus lift curves a spinning body', () => {
    const w = makeWorld({ air: 0.05 });
    const b = put(w, 100, 400, 12, 'Circle', 10);
    b.spin = 0.4;
    for (let i = 0; i < 40; i++) w.advance(1);
    assert.ok(b.y > 405, `y=${b.y}`);
});

test('elastic link pulls back, and tears when overstretched', () => {
    const w = makeWorld({ elasticity: 0.5, tear: 0.5 });
    const a = put(w, 450, 400), b = put(w, 550, 400);
    w.advance(1);
    assert.equal(w.links.length, 1);
    b.vx = 3;
    let longest = 0;
    for (let i = 0; i < 600; i++) { w.advance(1); longest = Math.max(longest, b.x - a.x); }
    assert.ok(longest > 101);
    near(b.x - a.x, 100, 1, 'returns to rest length');

    b.vx = 40; a.vx = -40;
    for (let i = 0; i < 5; i++) w.advance(1);
    assert.equal(w.links.length, 0);
    assert.ok(w.events.some(e => e.type === 'snap'));
    assert.equal(a.linkCount, 0);
});

test('mutual gravity attracts, and conserves momentum', () => {
    const w = makeWorld({ mutual: 1 });
    const a = put(w, 400, 400, 20), b = put(w, 600, 400, 10);
    for (let i = 0; i < 60; i++) w.advance(1);
    assert.ok(a.vx > 0 && b.vx < 0);
    near(a.mass * a.vx + b.mass * b.vx, 0, 1e-9);
});

test('a grabbed body follows the cursor and keeps its velocity when thrown', () => {
    const w = makeWorld({ gravity: 0.3 });
    const b = put(w, 300, 400);
    w.grab(b, 300, 400);
    for (let i = 0; i < 40; i++) { w.grabbed.x += 8; w.advance(1); }
    assert.ok(Math.abs(b.x - w.grabbed.x) < 40);
    w.release();
    w.advance(1);
    near(b.vx, 8, 1);
});

test('shockwave pushes outward, once per body', () => {
    const w = makeWorld({});
    const a = put(w, 400, 400), b = put(w, 600, 400);
    w.shockwave(500, 400);
    for (let i = 0; i < 20; i++) w.advance(1);
    assert.ok(a.vx < 0 && b.vx > 0);
    near(b.vx, 14 * (1 - 100 / 480), 1e-6);
});

test('result does not depend on frame rate', () => {
    const run = (dt, n) => {
        const w = makeWorld({ gravity: 0.2, air: 0.01, turbulence: 1 });
        for (let i = 0; i < 12; i++) put(w, 100 + i * 60, 300, 15, 'Hexagon', i % 3);
        for (let i = 0; i < n; i++) w.advance(dt);
        return w.bodies.map(b => [b.x, b.y]);
    };
    assert.deepEqual(run(1, 300), run(0.5, 600));
});

test('removing bodies cleans up links and grab', () => {
    const w = makeWorld({ elasticity: 0.5 });
    for (let i = 0; i < 10; i++) put(w, 300 + i * 40, 400);
    w.advance(1);
    w.grab(w.bodies[9], 660, 400);
    w.truncate(4);
    assert.equal(w.grabbed, null);
    assert.ok(w.links.every(l => l.a.index < 4 && l.b.index < 4));
    w.advance(5);
    assert.equal(w.links.reduce((n, l) => n + 2, 0), w.bodies.reduce((n, b) => n + b.linkCount, 0));
});

test('soak: extreme settings stay finite, in bounds and free of deep overlap', () => {
    const rng = seeded(7);
    const names = Object.keys(SHAPES);
    const w = makeWorld({
        gravity: 0.5, air: 0.02, wind: 3, turbulence: 5, mutual: 1, elasticity: 1, bounce: 0.95
    }, 1200, 800);
    for (let i = 0; i < 200; i++) {
        put(w, rng() * 1200, rng() * 800, 6 + rng() * 14, names[i % names.length]);
    }
    for (let i = 0; i < 900; i++) {
        if (i % 100 === 0 && i < 600) w.shockwave(rng() * 1200, rng() * 800);
        w.field = i < 600 && i % 200 < 60 ? { x: 600, y: 400, mode: 'Vortex', strength: 5 } : null;
        w.advance(1);
        w.events.length = 0;
    }
    for (const b of w.bodies) {
        assert.ok(Number.isFinite(b.x + b.y + b.angle + b.vx + b.vy + b.spin));
        assert.ok(b.x >= 0 && b.x <= 1200 && b.y >= 0 && b.y <= 800);
    }
    let deep = 0;
    for (const a of w.bodies) for (const b of w.bodies) {
        if (a.index >= b.index) continue;
        const hit = collide(a, b);
        if (hit && hit.points.some(p => p.depth > 5)) deep++;
    }
    assert.ok(deep <= 4, `${deep} deep overlaps`);
});
