import Matter from 'matter-js';

const {
    Engine,
    Render,
    Runner,
    Bodies,
    Body,
    Composite,
    Mouse,
    MouseConstraint,
    Events
} = Matter;

// Configuration
const config = {
    wireframes: false,
    background: '#0d0d12',
    colors: ['#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#f59e0b', '#10b981', '#0ea5e9'],
};

// Initialization
const engine = Engine.create();
const world = engine.world;

const render = Render.create({
    element: document.getElementById('canvas-container'),
    engine: engine,
    options: {
        width: window.innerWidth,
        height: window.innerHeight,
        wireframes: config.wireframes,
        background: config.background,
        pixelRatio: window.devicePixelRatio
    }
});

Render.run(render);

const runner = Runner.create();
Runner.run(runner, engine);

// Boundaries
const thickness = 60;
const ground = Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness, { isStatic: true });
const ceiling = Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness, { isStatic: true });
const wallLeft = Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, { isStatic: true });
const wallRight = Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, { isStatic: true });

Composite.add(world, [ground, ceiling, wallLeft, wallRight]);

// Shape Generation
function spawnShape() {
    const size = Math.random() * 40 + 20;
    const x = Math.random() * (window.innerWidth - 100) + 50; // Keep away from edges
    const y = 50; // Start from top, visible area
    const color = config.colors[Math.floor(Math.random() * config.colors.length)];

    let body;
    const type = Math.random();

    const bounciness = Math.random() * 0.5 + 0.5; // Random bounciness between 0.5 and 1.0

    if (type < 0.33) {
        body = Bodies.circle(x, y, size / 2, {
            friction: 0.1,
            restitution: bounciness,
            render: { fillStyle: color }
        });
    } else if (type < 0.66) {
        body = Bodies.rectangle(x, y, size, size, {
            friction: 0.1,
            restitution: bounciness,
            render: { fillStyle: color }
        });
    } else {
        body = Bodies.polygon(x, y, Math.floor(Math.random() * 3) + 3, size / 2, {
            friction: 0.1,
            restitution: bounciness,
            render: { fillStyle: color }
        });
    }

    Composite.add(world, body);
    console.log('Shape spawned at', x, y, 'Total bodies:', Composite.allBodies(world).length);
    
    // Cleanup: remove oldest bodies if too many exist (keep performance good)
    const bodies = Composite.allBodies(world);
    const dynamicBodies = bodies.filter(b => !b.isStatic);
    if (dynamicBodies.length > 50) {
        Composite.remove(world, dynamicBodies[0]);
    }
}

// Initial shapes
for (let i = 0; i < 20; i++) {
    const x = Math.random() * window.innerWidth;
    const y = Math.random() * window.innerHeight;
    const size = Math.random() * 40 + 20;
    const color = config.colors[Math.floor(Math.random() * config.colors.length)];
    const bounciness = Math.random() * 0.5 + 0.5;
    const body = Bodies.circle(x, y, size / 2, { 
        restitution: bounciness,
        render: { fillStyle: color } 
    });
    Composite.add(world, body);
}

// Mouse Interaction
const mouse = Mouse.create(render.canvas);
const mouseConstraint = MouseConstraint.create(engine, {
    mouse: mouse,
    constraint: {
        stiffness: 0.2,
        render: {
            visible: false
        }
    }
});

Composite.add(world, mouseConstraint);
render.mouse = mouse;

// Events
function handleSpawn() {
    console.log('Spawning shape...');
    spawnShape();
}

window.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handleSpawn();
    }
});

// For touch/click fallback, we'll add a button to the UI or just listen for clicks if needed
// But first, let's make sure the window is focused
window.focus();


document.getElementById('spawn-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    handleSpawn();
});

// Gravity control
const gravitySlider = document.getElementById('gravity-slider');
const gravityValue = document.getElementById('gravity-value');

gravitySlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    gravityValue.textContent = value.toFixed(1);
    engine.world.gravity.y = value;
});

window.addEventListener('resize', () => {
    render.canvas.width = window.innerWidth;
    render.canvas.height = window.innerHeight;

    // Update ground
    Body.setPosition(ground, { x: window.innerWidth / 2, y: window.innerHeight + thickness / 2 });
    Body.setVertices(ground, Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness).vertices);
    
    // Update ceiling
    Body.setPosition(ceiling, { x: window.innerWidth / 2, y: -thickness / 2 });
    Body.setVertices(ceiling, Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness).vertices);
    
    // Update walls
    Body.setPosition(wallLeft, { x: -thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallLeft, Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
    
    Body.setPosition(wallRight, { x: window.innerWidth + thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallRight, Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
});
