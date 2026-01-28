import Matter from 'matter-js';

const {
    Engine,
    Render,
    Runner,
    Bodies,
    Body,
    Composite,
    Composites,
    Common,
    Mouse,
    MouseConstraint
} = Matter;

// Configuration
const config = {
    wireframes: false,
    background: '#0d0d12',
    colors: ['#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#f59e0b', '#10b981', '#0ea5e9'],
};

let currentStiffness = 0.2;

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
        pixelRatio: window.devicePixelRatio,
        showAngleIndicator: false
    }
});

Render.run(render);

const runner = Runner.create();
Runner.run(runner, engine);

// Boundaries
const thickness = 60;
const ground = Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness, { 
    isStatic: true,
    render: {
        fillStyle: '#1a1a2e'
    }
});
const ceiling = Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness, { 
    isStatic: true,
    render: {
        fillStyle: '#1a1a2e'
    }
});
const wallLeft = Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, { 
    isStatic: true,
    render: {
        fillStyle: '#1a1a2e'
    }
});
const wallRight = Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, { 
    isStatic: true,
    render: {
        fillStyle: '#1a1a2e'
    }
});

Composite.add(world, [ground, ceiling, wallLeft, wallRight]);

/**
 * Creates a soft body composite
 */
function createSoftBody(x, y, columns, rows, particleRadius, stiffness) {
    const color = config.colors[Math.floor(Math.random() * config.colors.length)];
    
    const particleOptions = { 
        friction: 0.05,
        frictionStatic: 0.1,
        inertia: Infinity,
        render: { 
            fillStyle: color,
            strokeStyle: color,
            lineWidth: 1
        } 
    };

    const constraintOptions = { 
        stiffness: stiffness,
        render: { 
            type: 'line',
            lineWidth: 1,
            strokeStyle: color,
            anchors: false
        } 
    };

    const columnGap = 0;
    const rowGap = 0;
    const crossBrace = true;

    const softBody = Composites.stack(x, y, columns, rows, columnGap, rowGap, function(px, py) {
        return Bodies.circle(px, py, particleRadius, particleOptions);
    });

    Composites.mesh(softBody, columns, rows, crossBrace, constraintOptions);

    softBody.label = 'Soft Body';

    return softBody;
}

// Create initial soft bodies
function initializeBodies() {
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    
    Composite.add(world, createSoftBody(centerX - 200, centerY - 150, 5, 5, 18, currentStiffness));
    Composite.add(world, createSoftBody(centerX + 100, centerY, 8, 3, 15, currentStiffness));
    Composite.add(world, createSoftBody(centerX - 100, centerY + 100, 4, 4, 15, currentStiffness));
}

initializeBodies();

// Mouse Interaction
const mouse = Mouse.create(render.canvas);
const mouseConstraint = MouseConstraint.create(engine, {
    mouse: mouse,
    constraint: {
        stiffness: 0.9,
        render: {
            visible: false
        }
    }
});

Composite.add(world, mouseConstraint);
render.mouse = mouse;

// Controls
document.getElementById('spawn-small-btn').addEventListener('click', () => {
    const x = Math.random() * (window.innerWidth - 200) + 100;
    const y = 100;
    Composite.add(world, createSoftBody(x, y, 4, 4, 15, currentStiffness));
});

document.getElementById('spawn-medium-btn').addEventListener('click', () => {
    const x = Math.random() * (window.innerWidth - 200) + 100;
    const y = 100;
    Composite.add(world, createSoftBody(x, y, 6, 6, 12, currentStiffness));
});

document.getElementById('spawn-large-btn').addEventListener('click', () => {
    const x = Math.random() * (window.innerWidth - 200) + 100;
    const y = 100;
    Composite.add(world, createSoftBody(x, y, 8, 8, 10, currentStiffness));
});

document.getElementById('clear-btn').addEventListener('click', () => {
    // Remove all composites (soft bodies)
    const allComposites = Composite.allComposites(world);
    allComposites.forEach(comp => {
        if (comp !== world && comp.label === 'Soft Body') {
            Composite.remove(world, comp);
        }
    });
    
    // Recreate initial setup
    initializeBodies();
});

const stiffnessSlider = document.getElementById('stiffness-slider');
const stiffnessValue = document.getElementById('stiffness-value');

stiffnessSlider.addEventListener('input', (e) => {
    currentStiffness = parseFloat(e.target.value);
    stiffnessValue.textContent = currentStiffness.toFixed(2);
    
    // Update existing soft bodies
    const allComposites = Composite.allComposites(world);
    allComposites.forEach(comp => {
        if (comp.label === 'Soft Body') {
            comp.constraints.forEach(constraint => {
                constraint.stiffness = currentStiffness;
            });
        }
    });
});

// Handle window resize
window.addEventListener('resize', () => {
    render.canvas.width = window.innerWidth;
    render.canvas.height = window.innerHeight;
    render.options.width = window.innerWidth;
    render.options.height = window.innerHeight;

    Body.setPosition(ground, { x: window.innerWidth / 2, y: window.innerHeight + thickness / 2 });
    Body.setVertices(ground, Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness).vertices);
    
    Body.setPosition(ceiling, { x: window.innerWidth / 2, y: -thickness / 2 });
    Body.setVertices(ceiling, Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness).vertices);
    
    Body.setPosition(wallLeft, { x: -thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallLeft, Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
    
    Body.setPosition(wallRight, { x: window.innerWidth + thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallRight, Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
});
