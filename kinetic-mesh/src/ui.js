/**
 * Settings, scenes and the control tray.
 *
 * `settings` is the single source of truth; the sketch reads it every frame.
 * Every slider is an elastic string with a bead on it, drawn over a native range input.
 */
const DEFAULTS = {
    speed: 1, gravity: 0, mutual: 0,
    air: 0.02, wind: 0, turbulence: 1.2,
    shape: 'Circle', collisions: true, count: 90, size: 14, bounce: 0.6, friction: 0.3, pulse: 0,
    elasticity: 0.25, tear: 0.6, lineWidth: 1.5, trails: 0,
    tool: 'Grab', strength: 2
};

// Each scene is a set of changes to DEFAULTS plus a starting layout.
const SCENES = {
    Drift: { layout: 'scatter' },
    Jelly: {
        layout: 'block', gravity: 0.12, air: 0.01, turbulence: 0, count: 120, size: 13,
        elasticity: 0.75, tear: 1.6, bounce: 0.5, lineWidth: 2
    },
    Rubble: {
        layout: 'scatter', shape: 'Mixed', gravity: 0.35, air: 0.005, turbulence: 0, count: 200,
        size: 24, elasticity: 0, bounce: 0.2, friction: 0.6, lineWidth: 0.6
    },
    Galaxy: {
        layout: 'disc', mutual: 0.4, air: 0, turbulence: 0, count: 260, size: 7,
        elasticity: 0, bounce: 0.3, lineWidth: 0.4, trails: 0.75
    },
    Storm: {
        layout: 'scatter', wind: 1.5, turbulence: 5, air: 0.06, count: 160, size: 10,
        elasticity: 0.2, tear: 0.4, trails: 0.55
    }
};

const settings = { ...DEFAULTS };
let sceneName = 'Drift';
let themeName = 'Cyberpunk';

const percent = v => `${Math.round(v * 100)}%`;
const orOff = format => v => (v === 0 ? 'Off' : format(v));
const signed = (neg, pos) => v => (v === 0 ? 'Off' : `${Math.abs(v)} ${v < 0 ? neg : pos}`);

const CONTROLS = [
    {
        title: 'Forces', items: [
            { key: 'gravity', label: 'Gravity', min: 0, max: 0.5, step: 0.01, format: orOff(String) },
            {
                key: 'mutual', label: 'Pull between particles', min: -1, max: 1, step: 0.05,
                format: signed('apart', 'together')
            },
            { key: 'speed', label: 'Speed', min: 0.1, max: 5, step: 0.1, format: v => `${v}×` }
        ]
    },
    {
        title: 'Air', items: [
            {
                key: 'air', label: 'Resistance', min: 0, max: 0.2, step: 0.005, format: orOff(String),
                hint: 'Wind, turbulence and curving spin all need some air resistance'
            },
            { key: 'wind', label: 'Wind', min: -5, max: 5, step: 0.25, format: signed('left', 'right') },
            { key: 'turbulence', label: 'Turbulence', min: 0, max: 8, step: 0.2, format: orOff(String) }
        ]
    },
    {
        title: 'Particles', wide: true, items: [
            {
                key: 'shape', label: 'Shape', options: ['Circle', 'Triangle', 'Square', 'Hexagon', 'Mixed'],
                icons: true
            },
            { key: 'collisions', label: 'Collisions', toggle: true },
            { key: 'count', label: 'Count', min: 10, max: 400, step: 1, format: String },
            { key: 'size', label: 'Largest size', min: 5, max: 50, step: 1, format: v => `${v} px` },
            { key: 'bounce', label: 'Bounce', min: 0, max: 1, step: 0.05, format: percent },
            { key: 'friction', label: 'Surface grip', min: 0, max: 1, step: 0.05, format: percent },
            { key: 'pulse', label: 'Pulse', min: 0, max: 0.2, step: 0.01, format: orOff(String) }
        ]
    },
    {
        title: 'Mesh', items: [
            {
                key: 'elasticity', label: 'Stiffness', min: 0, max: 1, step: 0.05, format: orOff(percent),
                hint: 'When off, threads are drawn between neighbours but carry no force'
            },
            {
                key: 'tear', label: 'Stretch before snapping', min: 0.1, max: 3, step: 0.1,
                format: percent
            },
            { key: 'lineWidth', label: 'Thread width', min: 0.1, max: 5, step: 0.1, format: v => `${v} px` },
            { key: 'trails', label: 'Trails', min: 0, max: 0.9, step: 0.05, format: orOff(percent) }
        ]
    },
    {
        title: 'Cursor', items: [
            { key: 'tool', label: 'Press to', options: ['Grab', 'Repel', 'Attract', 'Swirl', 'Blast'] },
            { key: 'strength', label: 'Force', min: 0.5, max: 5, step: 0.5, format: String }
        ]
    }
];

const byId = id => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const SVG = 'http://www.w3.org/2000/svg';

function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

function svg(tag, attrs = {}, ...children) {
    const node = document.createElementNS(SVG, tag);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    node.append(...children);
    return node;
}

/** A slider drawn as a string between two pins. `bend` is a damped spring that rings. */
class StringSlider {
    constructor(item, onInput) {
        this.item = item;
        this.bend = 0;
        this.speed = 0;
        this.held = null;       // Pointer offset from the string while dragging
        this.width = 0;
        this.input = el('input', {
            type: 'range', id: `set-${item.key}`, min: item.min, max: item.max, step: item.step
        });
        this.output = el('output', { htmlFor: this.input.id });
        this.rest = svg('path', { class: 'string-rest' });
        this.lit = svg('path', { class: 'string-lit' });
        this.bead = svg('circle', { class: 'string-bead', r: 6 });
        this.pins = [svg('circle', { class: 'string-pin', r: 2 }), svg('circle', { class: 'string-pin', r: 2 })];
        this.node = el('div', { className: 'control', title: item.hint || '' },
            el('div', { className: 'control-head' },
                el('label', { htmlFor: this.input.id, textContent: item.label }), this.output),
            el('div', { className: 'string' },
                this.input,
                svg('svg', { 'aria-hidden': 'true' }, this.rest, this.lit, ...this.pins, this.bead)));

        this.input.addEventListener('input', () => {
            const before = settings[item.key];
            onInput(Number(this.input.value));
            this.speed += 60 * (settings[item.key] - before) / (item.max - item.min);
            this.show();
        });
        this.input.addEventListener('pointerdown', e => this.pull(e));
        this.input.addEventListener('pointermove', e => { if (this.held !== null) this.pull(e); });
        for (const type of ['pointerup', 'pointercancel', 'blur']) {
            this.input.addEventListener(type, () => { this.held = null; });
        }
        new ResizeObserver(([entry]) => {
            this.width = entry.contentRect.width;
            this.draw();
        }).observe(this.input);
    }

    pull(event) {
        const box = this.input.getBoundingClientRect();
        this.held = Math.max(-11, Math.min(11, event.clientY - (box.top + box.height / 2)));
    }

    show() {
        const value = settings[this.item.key];
        const text = this.item.format(value);
        this.input.value = value;
        this.input.setAttribute('aria-valuetext', text);
        this.output.textContent = text;
        this.draw();
    }

    tick() {
        if (reducedMotion.matches) return;
        const target = this.held === null ? 0 : this.held;
        if (this.held === null && Math.abs(this.bend) < 0.05 && Math.abs(this.speed) < 0.05) {
            if (this.bend !== 0) { this.bend = this.speed = 0; this.draw(); }
            return;
        }
        this.speed = (this.speed + (target - this.bend) * 0.35) * 0.86;
        this.bend = Math.max(-12, Math.min(12, this.bend + this.speed));
        this.draw();
    }

    draw() {
        if (!this.width) return;
        const { min, max } = this.item;
        const inset = 7, mid = 14;
        const at = v => inset + (this.width - 2 * inset) * (v - min) / (max - min);
        const x = at(settings[this.item.key]);
        const left = at(min), right = at(max);
        const y = mid + this.bend;
        // Two eased curves from the pins to the bead: a plucked string.
        const half = from => {
            const m = (from + x) / 2;
            return `M${from} ${mid}Q${m} ${mid + this.bend * 0.75} ${x} ${y}`;
        };
        this.rest.setAttribute('d', half(left) + half(right));
        if (min < 0) {
            // Two-way settings light up from their centre.
            this.lit.setAttribute('d', `M${at(0)} ${mid}Q${(at(0) + x) / 2} ${mid + this.bend} ${x} ${y}`);
        } else {
            this.lit.setAttribute('d', half(left));
        }
        this.bead.setAttribute('cx', x);
        this.bead.setAttribute('cy', y);
        this.pins.forEach((p, i) => {
            p.setAttribute('cx', i ? right : left);
            p.setAttribute('cy', mid);
        });
    }
}

const SHAPE_ICONS = {
    Circle: 'M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14z',
    Triangle: 'M10 3L17.5 16H2.5z',
    Square: 'M4 4H16V16H4z',
    Hexagon: 'M18 10L14 17H6L2 10L6 3H14z',
    Mixed: 'M6 2.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM11.5 3H18V9.5H11.5zM10 11L14.5 18.5H5.5z'
};

function buildChoice(item, onInput) {
    const inputs = item.options.map(name => el('input', {
        type: 'radio', name: item.key, value: name, onchange: () => onInput(name)
    }));
    const labels = inputs.map((input, i) => {
        const name = item.options[i];
        const face = item.icons
            ? svg('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' }, svg('path', { d: SHAPE_ICONS[name] }))
            : name;
        const label = el('label', { title: item.icons ? name : '' }, input, face);
        if (item.icons) input.setAttribute('aria-label', name);
        return label;
    });
    return {
        node: el('fieldset', { className: `control choice${item.icons ? ' icons' : ''}` },
            el('legend', { textContent: item.label }), el('div', {}, ...labels)),
        show: () => inputs.forEach(i => { i.checked = i.value === settings[item.key]; })
    };
}

/** An on/off switch: the thread hangs slack when off and pulls taut when on. */
function buildToggle(item, onInput) {
    const input = el('input', { type: 'checkbox', onchange: () => { onInput(input.checked); show(); } });
    const thread = svg('path', { class: 'toggle-thread' });
    const state = el('span', { className: 'toggle-state' });
    function show() {
        input.checked = settings[item.key];
        thread.setAttribute('d', input.checked ? 'M6 7Q22 7 38 7' : 'M6 7Q22 27 38 7');
        state.textContent = input.checked ? 'On' : 'Off';
    }
    return {
        node: el('label', { className: 'control toggle' },
            el('span', { textContent: item.label }),
            el('span', { className: 'toggle-face' }, input,
                svg('svg', { viewBox: '0 0 44 22', 'aria-hidden': 'true' }, thread,
                    svg('circle', { cx: 6, cy: 7, r: 4 }), svg('circle', { cx: 38, cy: 7, r: 4 })),
                state)),
        show
    };
}

const strings = [];
const controls = [];

function buildTray(actions) {
    for (const group of CONTROLS) {
        const section = el('section', { className: `group${group.wide ? ' wide' : ''}` },
            el('h2', { textContent: group.title }));
        const body = el('div', { className: 'group-body' });
        for (const item of group.items) {
            const onInput = value => { settings[item.key] = value; };
            let control;
            if (item.options) control = buildChoice(item, onInput);
            else if (item.toggle) control = buildToggle(item, onInput);
            else strings.push(control = new StringSlider(item, onInput));
            controls.push(control);
            body.append(control.node);
        }
        section.append(body);
        byId('controls').append(section);
    }

    for (const name in SCENES) {
        byId('scenes').append(el('button', {
            type: 'button', textContent: name, onclick: () => setScene(name, actions.restart)
        }));
    }

    for (const name in THEMES) {
        const t = THEMES[name];
        const line = (x1, y1, x2, y2) => svg('path', { d: `M${x1} ${y1}L${x2} ${y2}`, stroke: t.thread });
        const dot = (cx, cy, r, i) => svg('circle', { cx, cy, r, fill: t.bodies[i] });
        const label = el('label', { title: name },
            el('input', {
                type: 'radio', name: 'theme', value: name, checked: name === themeName,
                onchange: () => setTheme(name, actions.theme)
            }),
            svg('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true' },
                line(9, 21, 15, 9), line(15, 9, 24, 20), line(9, 21, 24, 20),
                dot(9, 21, 4, 0), dot(15, 9, 3, 1), dot(24, 20, 5, 2)),
            el('span', { textContent: name }));
        label.style.setProperty('--swatch', `linear-gradient(${groundTop(t)}, ${groundBottom(t)})`);
        label.style.setProperty('--swatch-ink', t.ink);
        byId('themes').append(label);
    }

    byId('pause-btn').onclick = () => {
        byId('pause-btn').textContent = actions.togglePause() ? 'Play' : 'Pause';
    };
    byId('restart-btn').onclick = actions.restart;
    byId('controls-btn').onclick = () => {
        const open = byId('controls').hidden;
        byId('controls').hidden = !open;
        byId('controls-btn').setAttribute('aria-expanded', open);
        byId('controls-btn').textContent = open ? 'Hide controls' : 'Controls';
    };
    window.addEventListener('keydown', e => {
        if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
        // Space already means "press" on a focused control.
        if (e.key === ' ' && e.target !== document.body) return;
        const button = { ' ': 'pause-btn', r: 'restart-btn', c: 'controls-btn' }[e.key.toLowerCase()];
        if (!button) return;
        e.preventDefault();
        byId(button).click();
    });

    new ResizeObserver(() => actions.floor(byId('tray').offsetHeight)).observe(byId('tray'));
    actions.floor(byId('tray').offsetHeight);
    setTheme(themeName, actions.theme);
    setScene(sceneName, actions.restart);
}

function setScene(name, restart) {
    const { layout, ...changes } = SCENES[name];
    // The cursor tool is the visitor's choice, not part of the scene.
    Object.assign(settings, DEFAULTS, { tool: settings.tool, strength: settings.strength }, changes);
    // Scene counts are tuned for a laptop screen; use fewer on small ones.
    const room = Math.min(1, window.innerWidth * window.innerHeight / 1.2e6);
    settings.count = Math.max(40, Math.round(settings.count * room));
    sceneName = name;
    for (const button of byId('scenes').children) {
        button.setAttribute('aria-pressed', button.textContent === name);
    }
    for (const c of controls) c.show();
    restart();
}

function setTheme(name, changed) {
    themeName = name;
    const t = THEMES[name];
    const root = document.documentElement.style;
    // Gradient grounds reach the tray at their lower colour, so match that.
    root.setProperty('--ground', groundBottom(t));
    root.setProperty('--tray', t.tray || mixColor(groundBottom(t), t.ink, 0.07));
    root.setProperty('--ink', t.ink);
    root.setProperty('--thread', t.thread);
    root.setProperty('--strain', t.strain);
    changed();
}
