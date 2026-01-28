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
    circleRadius: 20,
    num1Color: '#3b82f6',  // Blue for first number
    num2Color: '#ec4899',  // Pink for second number
    connectionColor: '#a855f7',
};

let connectionDistance = 80;
let circles = [];
let connections = new Map();
let lockedGroups = new Set();
let currentProblem = { num1: 7, num2: 8, answer: 15 };

// Initialization
const engine = Engine.create();
const world = engine.world;
engine.world.gravity.y = 0;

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

// Add walls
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

// Generate new problem
function generateProblem() {
    currentProblem.num1 = Math.floor(Math.random() * 99) + 1; // 1-99
    currentProblem.num2 = Math.floor(Math.random() * 99) + 1; // 1-99
    currentProblem.answer = currentProblem.num1 + currentProblem.num2;
    
    document.getElementById('num1').textContent = currentProblem.num1;
    document.getElementById('num2').textContent = currentProblem.num2;
    document.getElementById('answer').textContent = '?';
    document.getElementById('answer-input').value = '';
    document.getElementById('feedback').textContent = '';
    document.getElementById('feedback').className = '';
    
    createCircles();
}

// Create circles for the problem
function createCircles() {
    // Clear existing
    circles.forEach(circle => Composite.remove(world, circle));
    connections.forEach(constraint => Composite.remove(world, constraint));
    const allConstraints = Composite.allConstraints(world);
    allConstraints.forEach(constraint => {
        if (constraint.bodyA && constraint.bodyB) {
            Composite.remove(world, constraint);
        }
    });
    
    circles = [];
    connections.clear();
    lockedGroups.clear();

    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const spacing = config.circleRadius * 2.5;
    
    // Calculate grid dimensions
    const cols1 = Math.ceil(Math.sqrt(currentProblem.num1));
    const rows1 = Math.ceil(currentProblem.num1 / cols1);
    const width1 = cols1 * spacing;
    
    const cols2 = Math.ceil(Math.sqrt(currentProblem.num2));
    const rows2 = Math.ceil(currentProblem.num2 / cols2);
    const width2 = cols2 * spacing;
    
    // Calculate separation to ensure no overlap
    const minSeparation = connectionDistance + 50; // Extra buffer
    const groupSeparation = Math.max(minSeparation, (width1 + width2) / 2 + 100);
    
    // Create first number group (blue, on left) in snake pattern
    const group1Circles = [];
    for (let i = 0; i < currentProblem.num1; i++) {
        const row = Math.floor(i / cols1);
        const col = row % 2 === 0 ? i % cols1 : cols1 - 1 - (i % cols1); // Snake pattern
        const x = centerX - groupSeparation + col * spacing;
        const y = centerY - (rows1 * spacing) / 2 + row * spacing;
        
        const circle = Bodies.circle(x, y, config.circleRadius, {
            friction: 0.3,
            frictionAir: 0.05,
            restitution: 0.6,
            collisionFilter: { group: -1 },
            render: {
                fillStyle: config.num1Color,
                strokeStyle: '#60a5fa',
                lineWidth: 2
            }
        });
        
        circle.groupId = null;
        circle.numberGroup = 1;
        circles.push(circle);
        group1Circles.push(circle);
        Composite.add(world, circle);
    }
    
    // Connect first number group in snake order
    if (group1Circles.length > 1) {
        for (let i = 0; i < group1Circles.length - 1; i++) {
            const circleA = group1Circles[i];
            const circleB = group1Circles[i + 1];
            
            const distance = Vector.magnitude(Vector.sub(circleA.position, circleB.position));
            const key = `${circleA.id}-${circleB.id}`;
            
            const constraint = Constraint.create({
                bodyA: circleA,
                bodyB: circleB,
                stiffness: 0.05,
                damping: 0.05,
                length: distance,
                render: {
                    strokeStyle: config.connectionColor,
                    lineWidth: 2,
                    type: 'line'
                }
            });
            
            constraint.originalLength = distance;
            connections.set(key, constraint);
            Composite.add(world, constraint);
        }
    }
    
    // Create second number group (pink, on right) in snake pattern
    const group2Circles = [];
    for (let i = 0; i < currentProblem.num2; i++) {
        const row = Math.floor(i / cols2);
        const col = row % 2 === 0 ? i % cols2 : cols2 - 1 - (i % cols2); // Snake pattern
        const x = centerX + groupSeparation - width2 + col * spacing;
        const y = centerY - (rows2 * spacing) / 2 + row * spacing;
        
        const circle = Bodies.circle(x, y, config.circleRadius, {
            friction: 0.3,
            frictionAir: 0.05,
            restitution: 0.6,
            collisionFilter: { group: -1 },
            render: {
                fillStyle: config.num2Color,
                strokeStyle: '#f472b6',
                lineWidth: 2
            }
        });
        
        circle.groupId = null;
        circle.numberGroup = 2;
        circles.push(circle);
        group2Circles.push(circle);
        Composite.add(world, circle);
    }
    
    // Connect second number group in snake order
    if (group2Circles.length > 1) {
        for (let i = 0; i < group2Circles.length - 1; i++) {
            const circleA = group2Circles[i];
            const circleB = group2Circles[i + 1];
            
            const distance = Vector.magnitude(Vector.sub(circleA.position, circleB.position));
            const key = `${circleA.id}-${circleB.id}`;
            
            const constraint = Constraint.create({
                bodyA: circleA,
                bodyB: circleB,
                stiffness: 0.05,
                damping: 0.05,
                length: distance,
                render: {
                    strokeStyle: config.connectionColor,
                    lineWidth: 2,
                    type: 'line'
                }
            });
            
            constraint.originalLength = distance;
            connections.set(key, constraint);
            Composite.add(world, constraint);
        }
    }
    
    updateCounts();
}

// Check connections
function checkConnections() {
    for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
            const circleA = circles[i];
            const circleB = circles[j];
            
            if (circleA.groupId !== null || circleB.groupId !== null) continue;
            
            const key = `${circleA.id}-${circleB.id}`;
            const distance = Vector.magnitude(Vector.sub(circleA.position, circleB.position));
            
            if (distance < connectionDistance && !connections.has(key)) {
                const minBondLength = config.circleRadius * 2.5;
                const bondLength = Math.max(distance, minBondLength);
                
                const constraint = Constraint.create({
                    bodyA: circleA,
                    bodyB: circleB,
                    stiffness: 0.03,
                    damping: 0.05,
                    length: bondLength,
                    render: {
                        strokeStyle: config.connectionColor,
                        lineWidth: 2,
                        type: 'line'
                    }
                });
                
                constraint.originalLength = bondLength;
                connections.set(key, constraint);
                Composite.add(world, constraint);
                
                circleA.render.fillStyle = '#a855f7';
                circleB.render.fillStyle = '#a855f7';
                
                setTimeout(() => {
                    if (circleA.groupId === null) {
                        circleA.render.fillStyle = circleA.numberGroup === 1 ? config.num1Color : config.num2Color;
                    }
                    if (circleB.groupId === null) {
                        circleB.render.fillStyle = circleB.numberGroup === 1 ? config.num1Color : config.num2Color;
                    }
                }, 200);
            }
        }
    }
    
    // Check for broken connections
    const maxStretch = 1.5;
    connections.forEach((constraint, key) => {
        if (constraint.bodyA && constraint.bodyB) {
            const currentDistance = Vector.magnitude(
                Vector.sub(constraint.bodyA.position, constraint.bodyB.position)
            );
            
            if (currentDistance > constraint.originalLength * maxStretch) {
                Composite.remove(world, constraint);
                connections.delete(key);
                
                if (constraint.bodyA.groupId === null) {
                    constraint.bodyA.render.fillStyle = '#ef4444';
                    setTimeout(() => {
                        if (constraint.bodyA.groupId === null) {
                            constraint.bodyA.render.fillStyle = constraint.bodyA.numberGroup === 1 ? config.num1Color : config.num2Color;
                        }
                    }, 200);
                }
                if (constraint.bodyB.groupId === null) {
                    constraint.bodyB.render.fillStyle = '#ef4444';
                    setTimeout(() => {
                        if (constraint.bodyB.groupId === null) {
                            constraint.bodyB.render.fillStyle = constraint.bodyB.numberGroup === 1 ? config.num1Color : config.num2Color;
                        }
                    }, 200);
                }
            }
        }
    });
    
    // Check for groups of 10
    const groups = findGroups();
    groups.forEach((group, rootId) => {
        if (group.length === 10 && !lockedGroups.has(rootId)) {
            lockGroup(group, rootId);
        }
    });
    
    updateCounts();
}

Events.on(runner, 'afterTick', checkConnections);

// Find groups
function findGroups() {
    const parent = new Map();
    
    circles.forEach(circle => {
        if (circle.groupId === null) {
            parent.set(circle.id, circle.id);
        }
    });
    
    function find(id) {
        if (parent.get(id) !== id) {
            parent.set(id, find(parent.get(id)));
        }
        return parent.get(id);
    }
    
    function union(id1, id2) {
        const root1 = find(id1);
        const root2 = find(id2);
        if (root1 !== root2) {
            parent.set(root2, root1);
        }
    }
    
    connections.forEach((constraint, key) => {
        if (constraint.bodyA && constraint.bodyB && 
            constraint.bodyA.groupId === null && constraint.bodyB.groupId === null) {
            union(constraint.bodyA.id, constraint.bodyB.id);
        }
    });
    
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

// Lock group of 10
function lockGroup(group, rootId) {
    lockedGroups.add(rootId);
    
    let centerX = 0, centerY = 0;
    group.forEach(circle => {
        centerX += circle.position.x;
        centerY += circle.position.y;
    });
    centerX /= group.length;
    centerY /= group.length;
    
    const radius = config.circleRadius * 3;
    group.forEach((circle, index) => {
        const angle = (index / group.length) * Math.PI * 2;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        
        Body.setPosition(circle, { x, y });
        Body.setVelocity(circle, { x: 0, y: 0 });
        
        circle.groupId = rootId;
        circle.render.fillStyle = '#10b981';
        circle.render.strokeStyle = '#34d399';
        circle.render.lineWidth = 3;
    });
    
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

// Update counts
function updateCounts() {
    // Counts are tracked internally but not displayed
    const tens = lockedGroups.size;
    const units = circles.filter(c => c.groupId === null).length;
    const total = tens * 10 + units;
}

// Draw visuals
Events.on(render, 'afterRender', () => {
    const groups = findGroups();
    const ctx = render.context;
    
    ctx.font = 'bold 20px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Draw group counts for all connected groups (including initial groups)
    groups.forEach(group => {
        if (group.length > 1) {
            let topCircle = group[0];
            group.forEach(circle => {
                if (circle.position.y < topCircle.position.y) {
                    topCircle = circle;
                }
            });
            
            const x = topCircle.position.x;
            const y = topCircle.position.y - config.circleRadius - 15;
            
            ctx.fillStyle = 'rgba(99, 102, 241, 0.9)';
            ctx.beginPath();
            ctx.arc(x, y, 15, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#ffffff';
            ctx.fillText(group.length.toString(), x, y);
        }
    });
    
    lockedGroups.forEach(rootId => {
        const lockedCircles = circles.filter(c => c.groupId === rootId);
        if (lockedCircles.length > 0) {
            let centerX = 0, centerY = 0;
            lockedCircles.forEach(circle => {
                centerX += circle.position.x;
                centerY += circle.position.y;
            });
            centerX /= lockedCircles.length;
            centerY /= lockedCircles.length;
            
            const boundaryRadius = config.circleRadius * 4;
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(centerX, centerY, boundaryRadius, 0, Math.PI * 2);
            ctx.stroke();
            
            ctx.fillStyle = '#10b981';
            ctx.font = 'bold 28px Outfit, sans-serif';
            ctx.fillText('10', centerX, centerY);
        }
    });
});

// Magnetic repulsion
Events.on(engine, 'beforeUpdate', () => {
    const repulsionStrength = 0.15;
    const repulsionRange = 150;
    
    for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
            const circleA = circles[i];
            const circleB = circles[j];
            
            const delta = Vector.sub(circleA.position, circleB.position);
            const distance = Vector.magnitude(delta);
            
            if (distance < repulsionRange && distance > 0) {
                const forceMagnitude = repulsionStrength / Math.max(distance, 10);
                const force = Vector.mult(Vector.normalise(delta), forceMagnitude);
                
                Body.applyForce(circleA, circleA.position, force);
                Body.applyForce(circleB, circleB.position, Vector.neg(force));
            }
        }
    }
});

// Mouse interaction
const mouse = Mouse.create(render.canvas);
const mouseConstraint = MouseConstraint.create(engine, {
    mouse: mouse,
    constraint: {
        stiffness: 0.2,
        render: { visible: false }
    }
});

Composite.add(world, mouseConstraint);
render.mouse = mouse;

// Controls
document.getElementById('check-btn').addEventListener('click', () => {
    const answerInput = document.getElementById('answer-input');
    const userAnswer = parseInt(answerInput.value);
    
    const feedback = document.getElementById('feedback');
    
    if (isNaN(userAnswer) || answerInput.value === '') {
        feedback.textContent = 'Please enter your answer!';
        feedback.className = 'error';
        return;
    }
    
    const tens = lockedGroups.size;
    const units = circles.filter(c => c.groupId === null).length;
    const total = tens * 10 + units;
    
    if (userAnswer === currentProblem.answer) {
        feedback.textContent = `🎉 Correct! ${currentProblem.num1} + ${currentProblem.num2} = ${userAnswer}`;
        feedback.className = 'success';
        document.getElementById('answer').textContent = userAnswer;
        
        // Show breakdown
        if (tens > 0) {
            feedback.textContent += ` (${tens} ten${tens > 1 ? 's' : ''} + ${units} unit${units !== 1 ? 's' : ''})`;
        }
    } else {
        feedback.textContent = `Not quite! You answered ${userAnswer}, but ${currentProblem.num1} + ${currentProblem.num2} = ${currentProblem.answer}`;
        feedback.className = 'error';
        
        // Give hint about their grouping
        if (total === currentProblem.answer) {
            feedback.textContent += ` Hint: Your circles show the right answer!`;
        }
    }
});

document.getElementById('new-problem-btn').addEventListener('click', () => {
    generateProblem();
});

document.getElementById('explode-btn').addEventListener('click', () => {
    // Break all connections
    connections.forEach((constraint, key) => {
        Composite.remove(world, constraint);
    });
    connections.clear();
    
    // Clear locked groups
    lockedGroups.clear();
    
    // Apply explosive force to all circles from center
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    
    circles.forEach(circle => {
        // Reset locked status
        circle.groupId = null;
        
        // Restore original colors
        circle.render.fillStyle = circle.numberGroup === 1 ? config.num1Color : config.num2Color;
        circle.render.strokeStyle = circle.numberGroup === 1 ? '#60a5fa' : '#f472b6';
        circle.render.lineWidth = 2;
        
        // Calculate direction from center
        const dx = circle.position.x - centerX;
        const dy = circle.position.y - centerY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Apply explosive force outward
        const forceMagnitude = 0.15;
        const forceX = (dx / distance) * forceMagnitude;
        const forceY = (dy / distance) * forceMagnitude;
        
        Body.applyForce(circle, circle.position, { x: forceX, y: forceY });
        
        // Add some random spin
        Body.setAngularVelocity(circle, (Math.random() - 0.5) * 0.2);
    });
});

const toggleMenuBtn = document.getElementById('toggle-menu-btn');
const uiContainer = document.getElementById('ui-container');

toggleMenuBtn.addEventListener('click', () => {
    uiContainer.classList.toggle('hidden');
});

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

// Initialize
generateProblem();
