import Matter from 'matter-js';

const {
    Engine,
    Render,
    Runner,
    Bodies,
    Body,
    Composite,
    Composites,
    Mouse,
    MouseConstraint,
    Common
} = Matter;

// Configuration
const config = {
    wireframes: false,
    background: '#0d0d12',
    colorRed: '#f55a3c',
    colorYellow: '#f5d259',
    colorBlue: '#063e7b',
};

// Collision categories (bit fields)
const defaultCategory = 0x0001;
const redCategory = 0x0002;
const yellowCategory = 0x0004;
const blueCategory = 0x0008;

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
const ground = Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness, { 
    isStatic: true,
    render: {
        fillStyle: 'transparent',
        strokeStyle: '#ffffff',
        lineWidth: 2
    }
});
const ceiling = Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness, { 
    isStatic: true,
    render: {
        fillStyle: 'transparent',
        strokeStyle: '#ffffff',
        lineWidth: 2
    }
});
const wallLeft = Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, { 
    isStatic: true,
    render: {
        fillStyle: 'transparent',
        strokeStyle: '#ffffff',
        lineWidth: 2
    }
});
const wallRight = Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, { 
    isStatic: true,
    render: {
        fillStyle: 'transparent',
        strokeStyle: '#ffffff',
        lineWidth: 2
    }
});

Composite.add(world, [ground, ceiling, wallLeft, wallRight]);

// Create initial stack of bodies
function createStack() {
    const startX = window.innerWidth / 2 - 100;
    const startY = 100;
    
    const stack = Composites.stack(startX, startY, 5, 9, 10, 10, function(x, y, column, row) {
        let category, color;

        if (row > 5) {
            category = blueCategory;
            color = config.colorBlue;
        } else if (row > 2) {
            category = yellowCategory;
            color = config.colorYellow;
        } else {
            category = redCategory;
            color = config.colorRed;
        }

        return Bodies.circle(x, y, 20, {
            collisionFilter: {
                category: category
            },
            render: {
                strokeStyle: color,
                fillStyle: 'transparent',
                lineWidth: 2
            }
        });
    });

    Composite.add(world, stack);
}

createStack();

// Add three special bodies that only collide with specific categories
function spawnSpecialBodies() {
    const centerX = window.innerWidth / 2;
    const y = 50;

    // Yellow body - only collides with walls and yellow bodies
    const yellowBody = Bodies.circle(centerX - 100, y, 30, {
        collisionFilter: {
            mask: defaultCategory | yellowCategory
        },
        render: {
            fillStyle: config.colorYellow
        }
    });

    // Red body - only collides with walls and red bodies
    const redBody = Bodies.circle(centerX, y, 30, {
        collisionFilter: {
            mask: defaultCategory | redCategory
        },
        render: {
            fillStyle: config.colorRed
        }
    });

    // Blue body - only collides with walls and blue bodies
    const blueBody = Bodies.circle(centerX + 100, y, 30, {
        collisionFilter: {
            mask: defaultCategory | blueCategory
        },
        render: {
            fillStyle: config.colorBlue
        }
    });

    Composite.add(world, [yellowBody, redBody, blueBody]);
}

spawnSpecialBodies();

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

// Red category objects should not be draggable with the mouse
mouseConstraint.collisionFilter.mask = defaultCategory | blueCategory | yellowCategory;

Composite.add(world, mouseConstraint);
render.mouse = mouse;

// Controls
document.getElementById('spawn-btn').addEventListener('click', () => {
    spawnSpecialBodies();
});

document.getElementById('clear-btn').addEventListener('click', () => {
    // Remove all non-static bodies
    const allBodies = Composite.allBodies(world);
    const dynamicBodies = allBodies.filter(body => !body.isStatic);
    Composite.remove(world, dynamicBodies);
    
    // Recreate initial setup
    createStack();
    spawnSpecialBodies();
});

// Handle window resize
window.addEventListener('resize', () => {
    render.canvas.width = window.innerWidth;
    render.canvas.height = window.innerHeight;

    Body.setPosition(ground, { x: window.innerWidth / 2, y: window.innerHeight + thickness / 2 });
    Body.setVertices(ground, Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness).vertices);
    
    Body.setPosition(ceiling, { x: window.innerWidth / 2, y: -thickness / 2 });
    Body.setVertices(ceiling, Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness).vertices);
    
    Body.setPosition(wallLeft, { x: -thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallLeft, Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
    
    Body.setPosition(wallRight, { x: window.innerWidth + thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallRight, Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
});
