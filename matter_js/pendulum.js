import Matter from 'matter-js';

const {
    Engine,
    Render,
    Runner,
    Body,
    Bodies,
    Composite,
    Composites,
    Constraint,
    Mouse,
    MouseConstraint,
    Events,
    Vector
} = Matter;

// Configuration
const config = {
    wireframes: false,
    background: '#0d0d12',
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

let pendulum, lowerArm;
let trail = [];
let showTrail = true;
const maxTrailLength = 2000;

function createPendulum() {
    // Clear existing pendulum
    if (pendulum) {
        Composite.remove(world, pendulum);
    }
    
    // Clear trail
    trail = [];

    const group = Body.nextGroup(true);
    const length = 200;
    const width = 25;
    const startX = window.innerWidth / 2;
    const startY = window.innerHeight / 3;
    
    // Create two rectangular arms
    pendulum = Composites.stack(startX, startY, 2, 1, -20, 0, function(x, y) {
        return Bodies.rectangle(x, y, length, width, { 
            collisionFilter: { group: group },
            frictionAir: 0,
            chamfer: 5,
            render: {
                fillStyle: 'transparent',
                strokeStyle: '#6366f1',
                lineWidth: 3
            }
        });
    });

    engine.gravity.scale = 0.002;
    
    // Chain the two arms together
    Composites.chain(pendulum, 0.45, 0, -0.45, 0, { 
        stiffness: 0.9, 
        length: 0,
        angularStiffness: 0.7,
        render: {
            strokeStyle: '#6366f1',
            lineWidth: 3
        }
    });
    
    // Attach first arm to anchor point
    Composite.add(pendulum, Constraint.create({ 
        bodyB: pendulum.bodies[0],
        pointB: { x: -length * 0.42, y: 0 },
        pointA: { x: pendulum.bodies[0].position.x - length * 0.42, y: pendulum.bodies[0].position.y },
        stiffness: 0.9,
        length: 0,
        render: {
            strokeStyle: '#6366f1',
            lineWidth: 3
        }
    }));

    lowerArm = pendulum.bodies[1];

    // Give it an initial rotation
    Body.rotate(lowerArm, -Math.PI * 0.3, {
        x: lowerArm.position.x - 100,
        y: lowerArm.position.y
    });
    
    Composite.add(world, pendulum);
}

createPendulum();

// Draw trail with color based on speed
Events.on(render, 'afterRender', function() {
    if (!showTrail || !lowerArm) return;

    trail.unshift({
        position: Vector.clone(lowerArm.position),
        speed: lowerArm.speed
    });

    Render.startViewTransform(render);
    render.context.globalAlpha = 0.7;

    for (let i = 0; i < trail.length; i += 1) {
        const point = trail[i].position;
        const speed = trail[i].speed;
        
        // Color changes from blue to pink based on speed
        const hue = 250 + Math.round((1 - Math.min(1, speed / 10)) * 170);
        render.context.fillStyle = 'hsl(' + hue + ', 100%, 55%)';
        render.context.fillRect(point.x, point.y, 2, 2);
    }

    render.context.globalAlpha = 1;
    Render.endViewTransform(render);

    if (trail.length > maxTrailLength) {
        trail.pop();
    }
});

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

// Clear trail when dragging
Events.on(mouseConstraint, 'startdrag', () => {
    trail = [];
});

// Controls
document.getElementById('reset-btn').addEventListener('click', createPendulum);

const gravitySlider = document.getElementById('gravity-slider');
const gravityValue = document.getElementById('gravity-value');

gravitySlider.addEventListener('input', (e) => {
    const value = parseFloat(e.target.value);
    gravityValue.textContent = value.toFixed(3);
    engine.gravity.scale = value;
});

const trailToggle = document.getElementById('trail-toggle');
trailToggle.addEventListener('change', (e) => {
    showTrail = e.target.checked;
    if (!showTrail) {
        trail = [];
    }
});

// Handle window resize
window.addEventListener('resize', () => {
    render.canvas.width = window.innerWidth;
    render.canvas.height = window.innerHeight;
    render.options.width = window.innerWidth;
    render.options.height = window.innerHeight;
    
    // Recreate pendulum at new center
    createPendulum();
});
