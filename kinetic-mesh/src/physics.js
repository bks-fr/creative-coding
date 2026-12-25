/**
 * Kinetic Mesh physics engine: a small 2D rigid-body world with no p5 dependency.
 *
 * Units: pixels, radians and "frames" (1 frame = 1/60 s), so velocities are px/frame.
 * The world advances in fixed steps of STEP frames, whatever the display refresh rate.
 *
 * Each step:
 *   1. apply forces   (gravity, air, Magnus lift, mutual gravity, cursor field, shockwaves)
 *   2. find contacts  (grid broad phase, then exact circle / convex polygon tests)
 *   3. solve          (sequential impulses for contacts, elastic links and the mouse grab)
 *   4. integrate
 */
(function (root) {
    'use strict';

    const STEP = 0.5;               // Two physics steps per 60 Hz frame
    const MAX_STEPS = 12;           // Per advance(); beyond this, time is dropped, not queued
    const ITERATIONS = 8;
    const SLOP = 0.3;               // Overlap left in place so resting contacts persist (px)
    const PUSH_OUT = 0.2;           // Fraction of overlap removed per step
    const MAX_PUSH = 8;             // Cap on push-out speed (px/frame)
    const MAX_SPEED = 45;
    const MAX_SPIN = 1;
    const REF_RADIUS = 12;          // A circle of this radius has mass 1
    const DENSITY = 1 / (Math.PI * REF_RADIUS * REF_RADIUS);
    const FIELD_RANGE = 220;
    const MUTUAL_SCALE = 30;        // Slider value 1 -> gravitational constant
    const MUTUAL_SOFTENING = 400;   // px^2, avoids the singularity at zero distance
    const MAX_LINKS = 6;            // Per body
    const KEY = 65536;

    // Outline of each shape for r = 1: number of sides, circumradius, first vertex angle.
    const SHAPES = {
        Circle: null,
        Triangle: { sides: 3, radius: 2.3 / Math.sqrt(3), start: -Math.PI / 2 },
        Square: { sides: 4, radius: Math.SQRT2, start: -Math.PI / 4 },
        Hexagon: { sides: 6, radius: 1.1, start: 0 }
    };

    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

    class Body {
        constructor(x, y, r, shape) {
            this.index = 0;
            this.x = this.px = x;
            this.y = this.py = y;
            this.angle = this.pangle = 0;
            this.vx = this.vy = this.spin = 0;
            this.bx = this.by = this.bspin = 0;     // Push-out velocity, discarded every step
            this.linkCount = 0;
            this.linkCooldown = 0;
            this.verts = null;                      // World-space polygon [x0, y0, x1, y1, ...]
            this.normals = null;
            this.r = 0;
            this.setShape(shape || 'Circle', r);
        }

        setShape(shape, r) {
            if (shape === this.shape && r === this.r) return;
            this.shape = shape;
            this.r = r;
            const def = SHAPES[shape];
            let area, inertiaPerMass;
            if (def) {
                const R = r * def.radius;
                const n = def.sides;
                const half = Math.PI / n;
                this.bound = R;
                area = 0.5 * n * R * R * Math.sin(2 * half);
                inertiaPerMass = (R * R / 6) * (2 + Math.cos(2 * half));
                if (!this.verts || this.verts.length !== n * 2) {
                    this.verts = new Float64Array(n * 2);
                    this.normals = new Float64Array(n * 2);
                }
            } else {
                this.bound = r;
                area = Math.PI * r * r;
                inertiaPerMass = r * r / 2;
                this.verts = this.normals = null;
            }
            this.mass = area * DENSITY;
            this.invMass = 1 / this.mass;
            this.inertia = this.mass * inertiaPerMass;
            this.invInertia = 1 / this.inertia;
            this.updateVerts();
        }

        updateVerts() {
            const def = SHAPES[this.shape];
            if (!def) return;
            const n = def.sides;
            const inner = Math.PI / n;
            for (let i = 0; i < n; i++) {
                const t = this.angle + def.start + (i * 2 * Math.PI) / n;
                this.verts[i * 2] = this.x + Math.cos(t) * this.bound;
                this.verts[i * 2 + 1] = this.y + Math.sin(t) * this.bound;
                // Edge i joins vertex i to i+1; for a regular polygon its normal bisects them.
                this.normals[i * 2] = Math.cos(t + inner);
                this.normals[i * 2 + 1] = Math.sin(t + inner);
            }
        }
    }

    /** Immovable stand-in for the walls. */
    const WALL = {
        x: 0, y: 0, vx: 0, vy: 0, spin: 0, bx: 0, by: 0, bspin: 0, invMass: 0, invInertia: 0
    };

    /** Uniform grid that visits every pair of bodies closer than its cell size. */
    class Grid {
        constructor() {
            this.head = new Int32Array(0);
            this.next = new Int32Array(0);
        }

        eachPair(bodies, cell, width, height, visit) {
            const n = bodies.length;
            const cols = Math.max(1, Math.ceil(width / cell));
            const rows = Math.max(1, Math.ceil(height / cell));
            if (this.head.length < cols * rows) this.head = new Int32Array(cols * rows);
            if (this.next.length < n) this.next = new Int32Array(n * 2);
            const { head, next } = this;
            head.fill(-1);
            for (let i = 0; i < n; i++) {
                const cx = clamp(Math.floor(bodies[i].x / cell), 0, cols - 1);
                const cy = clamp(Math.floor(bodies[i].y / cell), 0, rows - 1);
                const c = cy * cols + cx;
                // Everything already in the 3x3 neighbourhood has a lower index than i.
                for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++) {
                    for (let x = Math.max(0, cx - 1); x <= Math.min(cols - 1, cx + 1); x++) {
                        for (let j = head[y * cols + x]; j !== -1; j = next[j]) {
                            visit(bodies[j], bodies[i]);
                        }
                    }
                }
                next[i] = head[c];
                head[c] = i;
            }
        }
    }

    // ---- Narrow phase -------------------------------------------------------------------
    // Each test returns null or { nx, ny, points: [{ x, y, depth, id }] }, normal from a to b.

    function collide(a, b) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const reach = a.bound + b.bound;
        if (dx * dx + dy * dy >= reach * reach) return null;
        if (!a.verts && !b.verts) return circleCircle(a, b);
        if (a.verts && b.verts) return polygonPolygon(a, b);
        if (a.verts) return polygonCircle(a, b);
        const hit = polygonCircle(b, a);
        if (hit) { hit.nx = -hit.nx; hit.ny = -hit.ny; }
        return hit;
    }

    function circleCircle(a, b) {
        let nx = b.x - a.x, ny = b.y - a.y;
        const d = Math.hypot(nx, ny);
        if (d > 1e-9) { nx /= d; ny /= d; } else { nx = 1; ny = 0; }
        const depth = a.r + b.r - d;
        const reach = a.r - depth / 2;
        return { nx, ny, points: [{ x: a.x + nx * reach, y: a.y + ny * reach, depth, id: 0 }] };
    }

    function polygonCircle(poly, circle) {
        const { verts: v, normals: n } = poly;
        let best = -Infinity, edge = 0;
        for (let i = 0; i < v.length; i += 2) {
            const s = (circle.x - v[i]) * n[i] + (circle.y - v[i + 1]) * n[i + 1];
            if (s > best) { best = s; edge = i; }
        }
        if (best >= circle.r) return null;

        let nx = n[edge], ny = n[edge + 1], dist = best;
        if (best > 0) {
            // Centre is outside: the closest feature may be a corner of the edge.
            const e2 = (edge + 2) % v.length;
            const ex = v[e2] - v[edge], ey = v[e2 + 1] - v[edge + 1];
            const t = clamp(((circle.x - v[edge]) * ex + (circle.y - v[edge + 1]) * ey) /
                (ex * ex + ey * ey), 0, 1);
            const cx = circle.x - (v[edge] + ex * t), cy = circle.y - (v[edge + 1] + ey * t);
            dist = Math.hypot(cx, cy);
            if (dist >= circle.r) return null;
            if (dist > 1e-9) { nx = cx / dist; ny = cy / dist; }
        }
        const depth = circle.r - dist;
        const reach = circle.r - depth / 2;
        return {
            nx, ny,
            points: [{ x: circle.x - nx * reach, y: circle.y - ny * reach, depth, id: 0 }]
        };
    }

    const axis = { separation: 0, edge: 0 };
    function leastPenetration(a, b) {
        const va = a.verts, na = a.normals, vb = b.verts;
        axis.separation = -Infinity;
        for (let i = 0; i < va.length; i += 2) {
            let s = Infinity;
            for (let j = 0; j < vb.length; j += 2) {
                s = Math.min(s, (vb[j] - va[i]) * na[i] + (vb[j + 1] - va[i + 1]) * na[i + 1]);
            }
            if (s > axis.separation) { axis.separation = s; axis.edge = i; }
            if (s >= 0) return;
        }
    }

    /** Separating-axis test, then clip the touching edge to get one or two contact points. */
    function polygonPolygon(a, b) {
        leastPenetration(a, b);
        const sepA = axis.separation, edgeA = axis.edge;
        if (sepA >= 0) return null;
        leastPenetration(b, a);
        const sepB = axis.separation, edgeB = axis.edge;
        if (sepB >= 0) return null;

        const flip = sepB > sepA + 0.1;     // Prefer a, so the choice does not flicker
        const ref = flip ? b : a, inc = flip ? a : b;
        const e = flip ? edgeB : edgeA;
        const rv = ref.verts, iv = inc.verts, inn = inc.normals;
        const nx = ref.normals[e], ny = ref.normals[e + 1];

        let ie = 0, lowest = Infinity;
        for (let i = 0; i < inn.length; i += 2) {
            const d = inn[i] * nx + inn[i + 1] * ny;
            if (d < lowest) { lowest = d; ie = i; }
        }
        const ie2 = (ie + 2) % iv.length, e2 = (e + 2) % rv.length;
        const x0 = iv[ie], y0 = iv[ie + 1];
        const ex = iv[ie2] - x0, ey = iv[ie2 + 1] - y0;

        // Clip the incident edge, as a parameter range, to the reference edge's extent.
        const tx = -ny, ty = nx;
        const lo = rv[e] * tx + rv[e + 1] * ty, hi = rv[e2] * tx + rv[e2 + 1] * ty;
        const start = x0 * tx + y0 * ty, slope = ex * tx + ey * ty;
        let t0 = 0, t1 = 1;
        if (Math.abs(slope) > 1e-9) {
            const p = (lo - start) / slope, q = (hi - start) / slope;
            t0 = Math.max(t0, Math.min(p, q));
            t1 = Math.min(t1, Math.max(p, q));
        }
        if (t0 > t1) return null;

        const points = [];
        for (let k = 0; k < 2; k++) {
            const t = k ? t1 : t0;
            const x = x0 + ex * t, y = y0 + ey * t;
            const depth = -((x - rv[e]) * nx + (y - rv[e + 1]) * ny);
            if (depth > 0) {
                points.push({
                    x: x + nx * depth / 2, y: y + ny * depth / 2, depth,
                    id: (flip ? 1000 : 0) + e * 50 + ie * 2 + k
                });
            }
        }
        if (!points.length) return null;
        return flip ? { nx: -nx, ny: -ny, points } : { nx, ny, points };
    }

    function defaults() {
        return {
            gravity: 0,             // Downward acceleration
            air: 0.01,              // Air density: scales drag, wind and Magnus lift
            wind: 0,                // Horizontal air speed
            turbulence: 0,          // Speed of the swirling eddies in the air
            mutual: 0,              // Attraction (+) or repulsion (-) between bodies
            collisions: true,
            bounce: 0.6,
            friction: 0.3,
            elasticity: 0,          // Mesh stiffness 0..1; 0 means links are only drawn
            tear: 0.6,              // Stretch (fraction of rest length) at which links snap
            linkDistance: 150
        };
    }

    class World {
        constructor(width, height, rng) {
            this.width = width;
            this.height = height;
            this.rng = rng || Math.random;
            this.params = defaults();
            this.bodies = [];
            this.links = [];
            this.shocks = [];
            this.events = [];       // Impacts and snaps for the renderer, which empties it
            this.field = null;      // { x, y, mode: 'Repel' | 'Attract' | 'Vortex', strength }
            this.grabbed = null;
            this.time = 0;
            this.alpha = 0;         // Blend between previous and current step when drawing
            this.leftover = 0;
            this.linkKeys = new Set();
            this.contacts = new Map();
            this.grid = new Grid();
        }

        add(body) {
            body.index = this.bodies.length;
            this.bodies.push(body);
            return body;
        }

        /** Keep only the first `count` bodies. */
        truncate(count) {
            if (count >= this.bodies.length) return;
            this.bodies.length = count;
            if (this.grabbed && this.grabbed.body.index >= count) this.grabbed = null;
            this.removeLinks(l => l.a.index >= count || l.b.index >= count);
            this.contacts.clear();
        }

        clear() {
            this.truncate(0);
            this.shocks.length = this.events.length = 0;
            this.leftover = 0;
        }

        // ---- Interaction ------------------------------------------------------------------

        grab(body, x, y) {
            const c = Math.cos(body.angle), s = Math.sin(body.angle);
            // Clamp the anchor to the body: the pick radius is larger than the shape.
            let dx = x - body.x, dy = y - body.y;
            const d = Math.hypot(dx, dy);
            if (d > body.r) { dx *= body.r / d; dy *= body.r / d; }
            this.grabbed = {
                body, x, y, lx: dx * c + dy * s, ly: dy * c - dx * s, jx: 0, jy: 0
            };
        }

        release() { this.grabbed = null; }

        shockwave(x, y, strength = 14, range = 480) {
            this.shocks.push({ x, y, strength, range, radius: 0, hit: new Set() });
        }

        /** Air velocity at a point. Built from a stream function, so it swirls without sinks. */
        airAt(x, y, out) {
            const { wind, turbulence } = this.params;
            let u = wind, v = 0;
            if (turbulence > 0) {
                const t = this.time;
                const a = Math.cos(0.0071 * x + 0.0043 * y + 0.011 * t);
                const b = Math.cos(-0.0052 * x + 0.0088 * y - 0.008 * t + 1.7);
                const c = Math.cos(0.0154 * x - 0.0103 * y + 0.017 * t + 4.1);
                const d = Math.cos(0.0031 * x + 0.0172 * y - 0.014 * t + 2.6);
                u += turbulence * (0.52 * a + 0.86 * b - 0.33 * c + 0.49 * d);
                v += turbulence * (-0.85 * a + 0.51 * b - 0.50 * c - 0.09 * d);
            }
            out.u = u;
            out.v = v;
        }

        // ---- Stepping ---------------------------------------------------------------------

        /** Advance by `frames` of simulated time in fixed steps. */
        advance(frames) {
            this.leftover += frames;
            let steps = 0;
            while (this.leftover >= STEP && steps < MAX_STEPS) {
                this.step(STEP);
                this.leftover -= STEP;
                steps++;
            }
            if (this.leftover >= STEP) this.leftover %= STEP;
            this.alpha = this.leftover / STEP;
        }

        step(h) {
            for (const b of this.bodies) {
                b.px = b.x; b.py = b.y; b.pangle = b.angle;
            }
            this.applyForces(h);
            if (this.params.mutual !== 0) this.applyMutualGravity(h);
            this.advanceShocks(h);
            this.findContacts();
            this.updateLinks(h);
            this.solve(h);
            this.integrate(h);
            this.time += h;
        }

        applyForces(h) {
            const { gravity, air } = this.params;
            const field = this.field;
            const flow = { u: 0, v: 0 };
            for (const b of this.bodies) {
                b.vy += gravity * h;

                if (air > 0) {
                    this.airAt(b.x, b.y, flow);
                    const rx = b.vx - flow.u, ry = b.vy - flow.v;
                    // Drag grows with width (r) and mass with area (r^2): small bodies are
                    // carried by the air. Linear + quadratic terms, integrated implicitly.
                    const k = air * (REF_RADIUS / b.r) * (0.5 + 0.12 * Math.hypot(rx, ry));
                    const keep = 1 / (1 + k * h);
                    // Magnus lift: spinning bodies curve, perpendicular to their airflow.
                    const lift = 2 * air * b.spin * h;
                    b.vx = flow.u + rx * keep - lift * ry;
                    b.vy = flow.v + ry * keep + lift * rx;
                    b.spin /= 1 + air * h;
                }

                if (field) {
                    const dx = b.x - field.x, dy = b.y - field.y;
                    const d = Math.hypot(dx, dy);
                    if (d < FIELD_RANGE && d > 1e-6) {
                        const push = field.strength * (1 - d / FIELD_RANGE) * h / d;
                        if (field.mode === 'Vortex') {
                            // Swirl, plus a pull that holds the orbit together.
                            b.vx += (-dy * 0.6 - dx * 0.5) * push;
                            b.vy += (dx * 0.6 - dy * 0.5) * push;
                        } else {
                            const sign = field.mode === 'Attract' ? -1 : 1;
                            b.vx += dx * push * sign;
                            b.vy += dy * push * sign;
                        }
                    }
                }
            }
        }

        /** Softened Newtonian gravity between every pair of bodies. */
        applyMutualGravity(h) {
            const bodies = this.bodies, n = bodies.length;
            const g = this.params.mutual * MUTUAL_SCALE * h;
            for (let i = 0; i < n; i++) {
                const a = bodies[i];
                const ax = a.x, ay = a.y, am = a.mass;
                let vx = 0, vy = 0;
                for (let j = i + 1; j < n; j++) {
                    const b = bodies[j];
                    const dx = b.x - ax, dy = b.y - ay;
                    const d2 = dx * dx + dy * dy + MUTUAL_SOFTENING;
                    const f = g / (d2 * Math.sqrt(d2));
                    vx += dx * f * b.mass;
                    vy += dy * f * b.mass;
                    b.vx -= dx * f * am;
                    b.vy -= dy * f * am;
                }
                a.vx += vx;
                a.vy += vy;
            }
        }

        advanceShocks(h) {
            for (const s of this.shocks) {
                s.radius += 14 * h;
                for (const b of this.bodies) {
                    if (s.hit.has(b)) continue;
                    const dx = b.x - s.x, dy = b.y - s.y;
                    const d = Math.hypot(dx, dy);
                    if (d > s.radius) continue;
                    s.hit.add(b);
                    if (d < 1e-6 || d > s.range) continue;
                    const kick = s.strength * (1 - d / s.range) * clamp(REF_RADIUS / b.r, 0.4, 2) / d;
                    b.vx += dx * kick;
                    b.vy += dy * kick;
                }
            }
            this.shocks = this.shocks.filter(s => s.radius < s.range);
        }

        // ---- Contacts ---------------------------------------------------------------------

        findContacts() {
            const old = this.contacts;
            const now = this.contacts = new Map();
            const gravityStep = Math.abs(this.params.gravity) * STEP;
            const minBounceSpeed = Math.max(0.25, gravityStep * 3);

            const keep = (key, a, b, hit) => {
                const before = old.get(key);
                const c = { a, b, nx: hit.nx, ny: hit.ny, points: hit.points };
                for (const p of c.points) {
                    this.prepareContact(c, p, minBounceSpeed);
                    // Start from last step's impulses, which makes piles settle.
                    const match = before && before.points.find(q => q.id === p.id);
                    p.jn = match ? match.jn : 0;
                    p.jt = match ? match.jt : 0;
                }
                if (!before) this.reportImpact(c);
                now.set(key, c);
            };

            if (this.params.collisions && this.bodies.length > 1) {
                let bound = 1;
                for (const b of this.bodies) {
                    b.updateVerts();
                    bound = Math.max(bound, b.bound);
                }
                this.grid.eachPair(this.bodies, bound * 2, this.width, this.height, (a, b) => {
                    const hit = collide(a, b);
                    if (hit) keep(a.index * KEY + b.index, a, b, hit);
                });
            } else {
                for (const b of this.bodies) b.updateVerts();
            }

            for (const b of this.bodies) {
                if (b.x > b.bound && b.y > b.bound &&
                    b.x < this.width - b.bound && b.y < this.height - b.bound) continue;
                this.touchWall(b, 0, -1, 0, 0, keep);
                this.touchWall(b, 1, 1, 0, this.width, keep);
                this.touchWall(b, 2, 0, -1, 0, keep);
                this.touchWall(b, 3, 0, 1, this.height, keep);
            }
        }

        /** Contact with the wall whose outward normal is (nx, ny) at the given offset. */
        touchWall(b, wall, nx, ny, offset, keep) {
            const points = [];
            if (b.verts) {
                for (let i = 0; i < b.verts.length; i += 2) {
                    const x = b.verts[i], y = b.verts[i + 1];
                    const depth = x * nx + y * ny - offset;
                    if (depth > 0) points.push({ x, y, depth, id: i });
                }
            } else {
                const x = b.x + nx * b.r, y = b.y + ny * b.r;
                const depth = x * nx + y * ny - offset;
                if (depth > 0) points.push({ x, y, depth, id: 0 });
            }
            // Negative keys never clash with body pairs.
            if (points.length) keep(-(b.index * 4 + wall + 1), b, WALL, { nx, ny, points });
        }

        prepareContact(c, p, minBounceSpeed) {
            const { a, b, nx, ny } = c;
            p.ax = p.x - a.x; p.ay = p.y - a.y;
            p.bx = b === WALL ? 0 : p.x - b.x;
            p.by = b === WALL ? 0 : p.y - b.y;
            const invMass = a.invMass + b.invMass;
            const an = p.ax * ny - p.ay * nx, bn = p.bx * ny - p.by * nx;
            const at = p.ax * nx + p.ay * ny, bt = p.bx * nx + p.by * ny;
            p.massN = 1 / (invMass + an * an * a.invInertia + bn * bn * b.invInertia);
            p.massT = 1 / (invMass + at * at * a.invInertia + bt * bt * b.invInertia);
            const dvx = b.vx - b.spin * p.by - a.vx + a.spin * p.ay;
            const dvy = b.vy + b.spin * p.bx - a.vy - a.spin * p.ax;
            p.approach = -(dvx * nx + dvy * ny);
            p.target = p.approach > minBounceSpeed ? p.approach * this.params.bounce : 0;
            p.push = Math.min(MAX_PUSH, PUSH_OUT * Math.max(0, p.depth - SLOP) / STEP);
            p.jp = 0;
        }

        reportImpact(c) {
            let hardest = c.points[0];
            for (const p of c.points) if (p.approach > hardest.approach) hardest = p;
            if (hardest.approach > 3 && this.events.length < 200) {
                this.events.push({
                    type: 'impact', x: hardest.x, y: hardest.y, nx: c.nx, ny: c.ny,
                    speed: hardest.approach, a: c.a, b: c.b === WALL ? null : c.b
                });
            }
        }

        // ---- Elastic mesh -----------------------------------------------------------------

        removeLinks(shouldRemove) {
            this.links = this.links.filter(l => {
                if (!shouldRemove(l)) return true;
                this.linkKeys.delete(l.key);
                l.a.linkCount--;
                l.b.linkCount--;
                return false;
            });
        }

        updateLinks(h) {
            const { elasticity, tear, linkDistance } = this.params;
            if (elasticity <= 0) {
                if (this.links.length) this.removeLinks(() => true);
                return;
            }

            // Stretch each link; snap those pulled past the tear limit.
            for (const b of this.bodies) if (b.linkCooldown > 0) b.linkCooldown -= h;
            this.removeLinks(l => {
                l.length = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
                l.strain = l.length / l.rest - 1;
                if (l.strain <= tear) return false;
                l.a.linkCooldown = l.b.linkCooldown = 40;
                if (this.events.length < 200) {
                    this.events.push({
                        type: 'snap', x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2
                    });
                }
                return true;
            });

            // Knit new links between free neighbours, nearest first.
            const reach = linkDistance * 0.8;
            const free = b => b.linkCount < MAX_LINKS && b.linkCooldown <= 0;
            const candidates = [];
            this.grid.eachPair(this.bodies, reach, this.width, this.height, (a, b) => {
                if (!free(a) || !free(b)) return;
                const d = Math.hypot(b.x - a.x, b.y - a.y);
                const key = a.index * KEY + b.index;
                if (d <= reach && !this.linkKeys.has(key)) candidates.push({ key, a, b, d });
            });
            candidates.sort((p, q) => p.d - q.d);
            for (const { key, a, b, d } of candidates) {
                if (!free(a) || !free(b)) continue;
                this.linkKeys.add(key);
                a.linkCount++;
                b.linkCount++;
                // Never shorter than contact distance, or it would fight the collisions.
                const rest = Math.max(d, a.bound + b.bound, 20);
                this.links.push({ key, a, b, rest, length: d, strain: d / rest - 1, j: 0 });
            }

            // Soft constraint: an implicit damped spring, stable at any stiffness.
            const omega = 0.04 + 0.36 * elasticity;
            const zeta = 0.15;
            for (const l of this.links) {
                const { a, b } = l;
                const d = Math.max(l.length, 1e-6);
                l.nx = (b.x - a.x) / d;
                l.ny = (b.y - a.y) / d;
                const invMass = a.invMass + b.invMass;
                const k = omega * omega / invMass;
                const c = 2 * zeta * omega / invMass;
                l.gamma = 1 / (h * (c + h * k));
                l.bias = (l.length - l.rest) * h * k * l.gamma;
                l.mass = 1 / (invMass + l.gamma);
            }
        }

        // ---- Solver -----------------------------------------------------------------------

        solve(h) {
            const contacts = [...this.contacts.values()];
            const friction = this.params.friction;

            for (const c of contacts) {
                for (const p of c.points) {
                    applyImpulse(c, p, p.jn * c.nx - p.jt * c.ny, p.jn * c.ny + p.jt * c.nx);
                }
            }
            for (const l of this.links) pullLink(l, l.j);
            if (this.grabbed) this.prepareGrab(h);

            for (let it = 0; it < ITERATIONS; it++) {
                for (const l of this.links) {
                    const speed = (l.b.vx - l.a.vx) * l.nx + (l.b.vy - l.a.vy) * l.ny;
                    const j = -l.mass * (speed + l.bias + l.gamma * l.j);
                    l.j += j;
                    pullLink(l, j);
                }
                if (this.grabbed) this.solveGrab();
                for (const c of contacts) solveContact(c, friction);
            }
        }

        /** Spring between the grabbed point on the body and the cursor. */
        prepareGrab(h) {
            const g = this.grabbed, b = g.body;
            const cos = Math.cos(b.angle), sin = Math.sin(b.angle);
            g.rx = g.lx * cos - g.ly * sin;
            g.ry = g.lx * sin + g.ly * cos;
            const omega = 0.6, zeta = 0.9;
            const k = b.mass * omega * omega, c = 2 * b.mass * zeta * omega;
            g.gamma = 1 / (h * (c + h * k));
            const beta = h * k * g.gamma;
            g.biasX = clamp(b.x + g.rx - g.x, -300, 300) * beta;
            g.biasY = clamp(b.y + g.ry - g.y, -300, 300) * beta;
            const k11 = b.invMass + b.invInertia * g.ry * g.ry + g.gamma;
            const k12 = -b.invInertia * g.rx * g.ry;
            const k22 = b.invMass + b.invInertia * g.rx * g.rx + g.gamma;
            const det = k11 * k22 - k12 * k12;
            g.m11 = k22 / det; g.m12 = -k12 / det; g.m22 = k11 / det;
            g.jx = g.jy = 0;
            b.spin *= 0.96;
        }

        solveGrab() {
            const g = this.grabbed, b = g.body;
            const ex = b.vx - b.spin * g.ry + g.biasX + g.gamma * g.jx;
            const ey = b.vy + b.spin * g.rx + g.biasY + g.gamma * g.jy;
            const jx = -(g.m11 * ex + g.m12 * ey), jy = -(g.m12 * ex + g.m22 * ey);
            g.jx += jx;
            g.jy += jy;
            b.vx += jx * b.invMass;
            b.vy += jy * b.invMass;
            b.spin += (g.rx * jy - g.ry * jx) * b.invInertia;
        }

        integrate(h) {
            for (const b of this.bodies) {
                const speed = Math.hypot(b.vx, b.vy);
                if (speed > MAX_SPEED) {
                    b.vx *= MAX_SPEED / speed;
                    b.vy *= MAX_SPEED / speed;
                }
                b.spin = clamp(b.spin, -MAX_SPIN, MAX_SPIN);
                // Safety net for window resizes: a centre never leaves the canvas.
                b.x = clamp(b.x + (b.vx + b.bx) * h, 0, this.width);
                b.y = clamp(b.y + (b.vy + b.by) * h, 0, this.height);
                b.angle += (b.spin + b.bspin) * h;
                b.bx = b.by = b.bspin = 0;
            }
        }

        kineticEnergy() {
            let e = 0;
            for (const b of this.bodies) {
                e += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy) + 0.5 * b.inertia * b.spin * b.spin;
            }
            return e;
        }
    }

    function applyImpulse(c, p, jx, jy) {
        const { a, b } = c;
        a.vx -= jx * a.invMass;
        a.vy -= jy * a.invMass;
        a.spin -= (p.ax * jy - p.ay * jx) * a.invInertia;
        if (b === WALL) return;
        b.vx += jx * b.invMass;
        b.vy += jy * b.invMass;
        b.spin += (p.bx * jy - p.by * jx) * b.invInertia;
    }

    function pullLink(l, j) {
        const { a, b } = l;
        a.vx -= l.nx * j * a.invMass;
        a.vy -= l.ny * j * a.invMass;
        b.vx += l.nx * j * b.invMass;
        b.vy += l.ny * j * b.invMass;
    }

    function solveContact(c, friction) {
        const { a, b, nx, ny } = c;
        for (const p of c.points) {
            // Coulomb friction along the surface, limited by the normal force.
            let dvx = b.vx - b.spin * p.by - a.vx + a.spin * p.ay;
            let dvy = b.vy + b.spin * p.bx - a.vy - a.spin * p.ax;
            const limit = friction * p.jn;
            const jt = clamp(p.jt - (dvy * nx - dvx * ny) * p.massT, -limit, limit);
            const dt = jt - p.jt;
            p.jt = jt;
            applyImpulse(c, p, -dt * ny, dt * nx);

            // Normal impulse: stop the approach, or bounce. Contacts only ever push.
            dvx = b.vx - b.spin * p.by - a.vx + a.spin * p.ay;
            dvy = b.vy + b.spin * p.bx - a.vy - a.spin * p.ax;
            const jn = Math.max(0, p.jn - (dvx * nx + dvy * ny - p.target) * p.massN);
            const dn = jn - p.jn;
            p.jn = jn;
            applyImpulse(c, p, dn * nx, dn * ny);

            // Overlap is removed through a separate velocity so it adds no energy.
            if (p.push > 0) {
                const sx = b.bx - b.bspin * p.by - a.bx + a.bspin * p.ay;
                const sy = b.by + b.bspin * p.bx - a.by - a.bspin * p.ax;
                const jp = Math.max(0, p.jp - (sx * nx + sy * ny - p.push) * p.massN);
                const d = jp - p.jp;
                p.jp = jp;
                const jx = d * nx, jy = d * ny;
                a.bx -= jx * a.invMass;
                a.by -= jy * a.invMass;
                a.bspin -= (p.ax * jy - p.ay * jx) * a.invInertia;
                if (b !== WALL) {
                    b.bx += jx * b.invMass;
                    b.by += jy * b.invMass;
                    b.bspin += (p.bx * jy - p.by * jx) * b.invInertia;
                }
            }
        }
    }

    const api = { World, Body, Grid, SHAPES, STEP, FIELD_RANGE, MUTUAL_SCALE, collide };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Physics = api;
})(typeof window !== 'undefined' ? window : globalThis);
