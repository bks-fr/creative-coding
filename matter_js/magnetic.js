import Matter from 'matter-js';

const {
    Engine,
    Render,
    Runner,
    Bodies,
    Body,
    Composite,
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
    circleRadius: 25,
    circleColor: '#6366f1',
    connectionColor: '#a855f7',
};

let connectionDistance = 100;
let circleCount = 20;
let circles = [];
let connections = new Map(); // Track connections between circles
let lockedGroups = new Set(); // Track groups that have been locked at 10

// Initialization
const engine = Engine.create();
const world = engine.world;
engine.world.gravity.y = 0; // No gravity for this demo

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

// Add walls for bouncing
const thickness = 60;
const wallOptions = {
    isStatic: true,
    restitution: 0.8,
    render: {
        fillStyle: '#1a1a2e',
        strokeStyle: '#6366f1',
        lineWidth: 2
    }
};

const ground = Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness, wallOptions);
const ceiling = Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness, wallOptions);
const wallLeft = Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, wallOptions);
const wallRight = Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight, wallOptions);

Composite.add(world, [ground, ceiling, wallLeft, wallRight]);

// Create circles
function createCircles(count) {
    // Clear existing circles and connections
    circles.forEach(circle => Composite.remove(world, circle));
    connections.forEach(constraint => Composite.remove(world, constraint));
    
    // Clear all constraints from world (including locked group constraints)
    const allConstraints = Composite.allConstraints(world);
    allConstraints.forEach(constraint => {
        if (constraint.bodyA && constraint.bodyB) {
            Composite.remove(world, constraint);
        }
    });
    
    circles = [];
    connections.clear();
    lockedGroups.clear();

    // Create new circles at random positions
    for (let i = 0; i < count; i++) {
        const x = Math.random() * (window.innerWidth - 200) + 100;
        const y = Math.random() * (window.innerHeight - 200) + 100;
        
        const circle = Bodies.circle(x, y, config.circleRadius, {
            friction: 0.3,
            frictionAir: 0.05,
            restitution: 0.6,
            collisionFilter: {
                group: -1  // Negative group means circles don't collide with each other
            },
            render: {
                fillStyle: config.circleColor,
                strokeStyle: '#818cf8',
                lineWidth: 2
            }
        });
        
        circle.groupId = null; // Track which locked group this belongs to
        circles.push(circle);
        Composite.add(world, circle);
    }
}

// Check distances and create connections
function checkConnections() {
    // Check for new connections
    for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
            const circleA = circles[i];
            const circleB = circles[j];
            
            // Skip if either circle is in a locked group
            if (circleA.groupId !== null || circleB.groupId !== null) {
                continue;
            }
            
            // Create unique key for this pair
            const key = `${circleA.id}-${circleB.id}`;
            
            // Calculate distance between circles
            const distance = Vector.magnitude(Vector.sub(circleA.position, circleB.position));
            
            // If circles are close and not already connected
            if (distance < connectionDistance && !connections.has(key)) {
                // Create a constraint (connection) with minimum length
                const minBondLength = config.circleRadius * 3; // 3x the radius = good spacing
                const bondLength = Math.max(distance, minBondLength);
                
                const constraint = Constraint.create({
                    bodyA: circleA,
                    bodyB: circleB,
                    stiffness: 0.03,  // Weaker bond for easier breaking
                    damping: 0.05,
                    length: bondLength,  // Use minimum bond length
                    render: {
                        strokeStyle: config.connectionColor,
                        lineWidth: 2,
                        type: 'line'
                    }
                });
                
                // Store original length for break detection
                constraint.originalLength = bondLength;
                
                connections.set(key, constraint);
                Composite.add(world, constraint);
                
                // Visual feedback - briefly change color
                circleA.render.fillStyle = '#a855f7';
                circleB.render.fillStyle = '#a855f7';
                
                setTimeout(() => {
                    if (circleA.groupId === null) circleA.render.fillStyle = config.circleColor;
                    if (circleB.groupId === null) circleB.render.fillStyle = config.circleColor;
                }, 200);
            }
        }
    }
    
    // Check for broken connections (stretched too much)
    const maxStretch = 1.5; // Break if stretched 1.5x original length (easier to break)
    connections.forEach((constraint, key) => {
        if (constraint.bodyA && constraint.bodyB) {
            const currentDistance = Vector.magnitude(
                Vector.sub(constraint.bodyA.position, constraint.bodyB.position)
            );
            
            // If stretched beyond limit, break the connection
            if (currentDistance > constraint.originalLength * maxStretch) {
                Composite.remove(world, constraint);
                connections.delete(key);
                
                // Visual feedback - flash red when breaking
                if (constraint.bodyA.groupId === null) {
                    constraint.bodyA.render.fillStyle = '#ef4444';
                    setTimeout(() => {
                        if (constraint.bodyA.groupId === null) constraint.bodyA.render.fillStyle = config.circleColor;
                    }, 200);
                }
                if (constraint.bodyB.groupId === null) {
                    constraint.bodyB.render.fillStyle = '#ef4444';
                    setTimeout(() => {
                        if (constraint.bodyB.groupId === null) constraint.bodyB.render.fillStyle = config.circleColor;
                    }, 200);
                }
            }
        }
    });
    
    // Check if any group has reached 10 circles
    const groups = findGroups();
    groups.forEach((group, rootId) => {
        if (group.length === 10 && !lockedGroups.has(rootId)) {
            lockGroup(group, rootId);
        }
    });
}

// Check connections every frame
Events.on(runner, 'afterTick', checkConnections);

// Find connected groups using union-find algorithm
function findGroups() {
    const parent = new Map();
    
    // Initialize each circle as its own parent (only unlocked circles)
    circles.forEach(circle => {
        if (circle.groupId === null) {
            parent.set(circle.id, circle.id);
        }
    });
    
    // Find root parent
    function find(id) {
        if (parent.get(id) !== id) {
            parent.set(id, find(parent.get(id)));
        }
        return parent.get(id);
    }
    
    // Union two circles
    function union(id1, id2) {
        const root1 = find(id1);
        const root2 = find(id2);
        if (root1 !== root2) {
            parent.set(root2, root1);
        }
    }
    
    // Union all connected circles
    connections.forEach((constraint, key) => {
        if (constraint.bodyA && constraint.bodyB && 
            constraint.bodyA.groupId === null && constraint.bodyB.groupId === null) {
            union(constraint.bodyA.id, constraint.bodyB.id);
        }
    });
    
    // Group circles by their root parent
    const groups = new Map();
    circles.forEach(circle => {
        if (circle.groupId === null) {
            const root = find(circle.id);
            if (!groups.has(root)) {
                groups.set(root, []);
            }
            groups.get(root).push(circle);
        }
    });
    
    return groups;
}

// Lock a group of 10 circles into a circular formation
function lockGroup(group, rootId) {
    lockedGroups.add(rootId);
    
    // Calculate center of the group
    let centerX = 0, centerY = 0;
    group.forEach(circle => {
        centerX += circle.position.x;
        centerY += circle.position.y;
    });
    centerX /= group.length;
    centerY /= group.length;
    
    // Arrange circles in a perfect circle
    const radius = config.circleRadius * 3.5; // Radius of the formation
    group.forEach((circle, index) => {
        const angle = (index / group.length) * Math.PI * 2;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        
        Body.setPosition(circle, { x, y });
        Body.setVelocity(circle, { x: 0, y: 0 });
        
        // Mark as locked and change appearance
        circle.groupId = rootId;
        circle.render.fillStyle = '#10b981'; // Green for locked
        circle.render.strokeStyle = '#34d399';
        circle.render.lineWidth = 3;
    });
    
    // Remove old connections for this group
    const toRemove = [];
    connections.forEach((constraint, key) => {
        if (group.includes(constraint.bodyA) || group.includes(constraint.bodyB)) {
            toRemove.push(key);
        }
    });
    toRemove.forEach(key => {
        Composite.remove(world, connections.get(key));
        connections.delete(key);
    });
    
    // Create new rigid connections in circular pattern
    group.forEach((circle, index) => {
        const nextCircle = group[(index + 1) % group.length];
        const constraint = Constraint.create({
            bodyA: circle,
            bodyB: nextCircle,
            stiffness: 0.8,
            damping: 0.2,
            length: radius * 2 * Math.sin(Math.PI / group.length),
            render: {
                strokeStyle: '#10b981',
                lineWidth: 3,
                type: 'line'
            }
        });
        Composite.add(world, constraint);
    });
}

// Draw group numbers
Events.on(render, 'afterRender', () => {
    const groups = findGroups();
    const ctx = render.context;
    
    ctx.font = 'bold 24px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    groups.forEach(group => {
        if (group.length > 1) {
            // Find the topmost circle in the group
            let topCircle = group[0];
            group.forEach(circle => {
                if (circle.position.y < topCircle.position.y) {
                    topCircle = circle;
                }
            });
            
            // Draw the count above the topmost circle
            const x = topCircle.position.x;
            const y = topCircle.position.y - config.circleRadius - 20;
            
            // Draw background circle for number
            ctx.fillStyle = 'rgba(99, 102, 241, 0.9)';
            ctx.beginPath();
            ctx.arc(x, y, 18, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw the number
            ctx.fillStyle = '#ffffff';
            ctx.fillText(group.length.toString(), x, y);
        }
    });
    
    // Draw red circles around locked groups
    lockedGroups.forEach(rootId => {
        const lockedCircles = circles.filter(c => c.groupId === rootId);
        if (lockedCircles.length > 0) {
            // Calculate center
            let centerX = 0, centerY = 0;
            lockedCircles.forEach(circle => {
                centerX += circle.position.x;
                centerY += circle.position.y;
            });
            centerX /= lockedCircles.length;
            centerY /= lockedCircles.length;
            
            // Draw red boundary circle
            const boundaryRadius = config.circleRadius * 5;
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(centerX, centerY, boundaryRadius, 0, Math.PI * 2);
            ctx.stroke();
            
            // Draw "10" text
            ctx.fillStyle = '#ef4444';
            ctx.font = 'bold 32px Outfit, sans-serif';
            ctx.fillText('10', centerX, centerY);
        }
    });
});

// Apply magnetic repulsion between all circles
Events.on(engine, 'beforeUpdate', () => {
    const repulsionStrength = 0.2; // Much stronger repulsion
    const repulsionRange = 200; // Distance at which repulsion is felt
    
    for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
            const circleA = circles[i];
            const circleB = circles[j];
            
            const delta = Vector.sub(circleA.position, circleB.position);
            const distance = Vector.magnitude(delta);
            
            // Only apply repulsion if within range
            if (distance < repulsionRange && distance > 0) {
                // Stronger repulsion when very close
                const forceMagnitude = repulsionStrength / Math.max(distance, 10);
                const force = Vector.mult(Vector.normalise(delta), forceMagnitude);
                
                // Apply force to both circles (equal and opposite)
                Body.applyForce(circleA, circleA.position, force);
                Body.applyForce(circleB, circleB.position, Vector.neg(force));
            }
        }
    }
});

// Initialize circles
createCircles(circleCount);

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

// Controls
document.getElementById('reset-btn').addEventListener('click', () => {
    createCircles(circleCount);
});

const distanceSlider = document.getElementById('distance-slider');
const distanceValue = document.getElementById('distance-value');

distanceSlider.addEventListener('input', (e) => {
    connectionDistance = parseInt(e.target.value);
    distanceValue.textContent = connectionDistance;
});

const countSlider = document.getElementById('count-slider');
const countValue = document.getElementById('count-value');

countSlider.addEventListener('input', (e) => {
    circleCount = parseInt(e.target.value);
    countValue.textContent = circleCount;
    createCircles(circleCount);
});

// Toggle menu visibility
const toggleMenuBtn = document.getElementById('toggle-menu-btn');
const uiContainer = document.getElementById('ui-container');

toggleMenuBtn.addEventListener('click', () => {
    uiContainer.classList.toggle('hidden');
});

// Handle window resize
window.addEventListener('resize', () => {
    render.canvas.width = window.innerWidth;
    render.canvas.height = window.innerHeight;
    render.options.width = window.innerWidth;
    render.options.height = window.innerHeight;
    
    // Update wall positions and sizes
    Body.setPosition(ground, { x: window.innerWidth / 2, y: window.innerHeight + thickness / 2 });
    Body.setVertices(ground, Bodies.rectangle(window.innerWidth / 2, window.innerHeight + thickness / 2, window.innerWidth, thickness).vertices);
    
    Body.setPosition(ceiling, { x: window.innerWidth / 2, y: -thickness / 2 });
    Body.setVertices(ceiling, Bodies.rectangle(window.innerWidth / 2, -thickness / 2, window.innerWidth, thickness).vertices);
    
    Body.setPosition(wallLeft, { x: -thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallLeft, Bodies.rectangle(-thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
    
    Body.setPosition(wallRight, { x: window.innerWidth + thickness / 2, y: window.innerHeight / 2 });
    Body.setVertices(wallRight, Bodies.rectangle(window.innerWidth + thickness / 2, window.innerHeight / 2, thickness, window.innerHeight).vertices);
});
