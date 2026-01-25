let circles = [];
let dragCircle = null; // The circle currently being dragged
let speedSlider;
let gravitySlider;
let countSlider;
let collisionCheckbox;
let forceFieldCheckbox;
let forceStrengthSlider;
let forceModeRadio;
let themeSelect;
let lineWidthSlider;
let trailsSlider;
let sizeSlider;
let pulseCheck;
let pulseSpeedSlider;

// Theme Definitions
const themes = {
    'Cyberpunk': {
        bg: [26, 26, 26],
        particleMin: [100, 100, 255],
        particleMax: [255, 255, 255], // Helper to randomize within range
        lineColor: 255 // White lines
    },
    'Ocean': {
        bg: [0, 30, 54],
        particleMin: [0, 150, 200],
        particleMax: [100, 255, 255],
        lineColor: [100, 200, 255]
    },
    'Fire': {
        bg: [42, 10, 10],
        particleMin: [200, 50, 0],
        particleMax: [255, 150, 0],
        lineColor: [255, 100, 0]
    },
    'Forest': {
        bg: [10, 30, 20],
        particleMin: [50, 150, 50],
        particleMax: [150, 255, 100],
        lineColor: [100, 255, 100]
    },
    'Sunset': {
        bg: [45, 20, 50],
        particleMin: [200, 50, 100],
        particleMax: [255, 150, 100],
        lineColor: [255, 100, 150]
    },
    'Matrix': {
        bg: [0, 0, 0],
        particleMin: [0, 100, 0],
        particleMax: [50, 255, 50],
        lineColor: [0, 255, 0]
    },
    'Monochrome': {
        bg: [0, 0, 0],
        particleMin: [200, 200, 200],
        particleMax: [255, 255, 255],
        lineColor: 255
    },
    'Golden': {
        bg: [15, 10, 5],
        particleMin: [218, 165, 32],
        particleMax: [255, 215, 0],
        lineColor: [218, 165, 32]
    },
    'Arctic': {
        bg: [5, 15, 30],
        particleMin: [0, 200, 255],
        particleMax: [200, 255, 255],
        lineColor: [100, 240, 255]
    },
    'Blueprint': {
        bg: [0, 50, 120],
        particleMin: [255, 255, 255],
        particleMax: [255, 255, 255],
        lineColor: [200, 230, 255]
    }
};
let currentTheme = themes['Cyberpunk'];

const numCircles = 60;
const connectDistance = 150;

function setup() {
    createCanvas(windowWidth, windowHeight);

    // Create slider: min, max, default, step
    speedSlider = createSlider(0, 5, 1, 0.1);
    speedSlider.parent('speed-Group');

    gravitySlider = createSlider(0, 0.5, 0, 0.01);
    gravitySlider.parent('gravity-Group');

    countSlider = createSlider(10, 400, numCircles, 1);
    countSlider.parent('count-Group');

    collisionCheckbox = createCheckbox(' Collisions', false);
    collisionCheckbox.parent('collision-Group');

    forceFieldCheckbox = createCheckbox(' Force Field', false);
    forceFieldCheckbox.parent('forceField-Group');
    forceFieldCheckbox.changed(toggleForceControls);

    forceStrengthSlider = createSlider(0, 5, 2, 0.5);
    forceStrengthSlider.parent('forceStrength-Container');

    /* forceModeRadio removed in favor of HTML controls */

    themeSelect = createSelect();
    themeSelect.parent('theme-Group');
    themeSelect.style('margin-left', '10px');
    for (let t in themes) {
        themeSelect.option(t);
    }
    themeSelect.changed(applyTheme);

    lineWidthSlider = createSlider(0.1, 5, 1, 0.1);
    lineWidthSlider.parent('lineWidth-Group');

    trailsSlider = createSlider(0, 230, 0, 5);
    trailsSlider.parent('trails-Group');

    sizeSlider = createSlider(5, 50, 12);
    sizeSlider.parent('size-Group');

    pulseCheck = select('#pulse-check');
    pulseCheck.changed(togglePulseControls);


    pulseSpeedSlider = createSlider(0.01, 0.2, 0.05, 0.01);
    pulseSpeedSlider.parent('pulse-slider');

    let restartBtn = select('#restart-btn');
    restartBtn.mousePressed(initParticles);

    // Splash Screen Fade Out
    setTimeout(() => {
        let splash = select('#splash-screen');
        splash.addClass('hidden');
    }, 1500);


    // Sidebar Logic
    let menuBtn = select('#menu-btn');
    let sidebar = select('#sidebar');
    let closeBtn = select('#close-btn');

    menuBtn.mousePressed(() => {
        sidebar.addClass('open');
    });

    closeBtn.mousePressed(() => {
        sidebar.removeClass('open');
    });


    initParticles();
}

function togglePulseControls() {
    let container = select('#pulse-control-container');
    if (this.checked()) {
        container.style('display', 'block');
    } else {
        container.style('display', 'none');
    }
}

function toggleForceControls() {
    let controls = select('#force-Controls');
    if (this.checked()) {
        controls.style('display', 'flex');
    } else {
        controls.style('display', 'none');
    }
}

function applyTheme() {
    let name = themeSelect.value();
    currentTheme = themes[name];
    // Update all existing circles to match new theme
    for (let c of circles) {
        c.setThemeColor();
    }
}

function initParticles() {
    circles = [];
    // Reset based on current slider value or default? 
    // Let's reset to current slider value to avoid confusion
    let count = countSlider ? countSlider.value() : numCircles;
    for (let i = 0; i < count; i++) {
        circles.push(new Circle());
    }
}

function draw() {
    let alpha = 255 - trailsSlider.value();
    background(currentTheme.bg[0], currentTheme.bg[1], currentTheme.bg[2], alpha);

    // 1. Draw Connections (Lines)
    // We check every pair to see if they are close enough
    let currentStrokeWeight = lineWidthSlider.value();
    strokeWeight(currentStrokeWeight);
    for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
            let d = dist(circles[i].pos.x, circles[i].pos.y, circles[j].pos.x, circles[j].pos.y);

            if (d < connectDistance) {
                // Map alpha based on distance: close = solid, far = transparent
                let alpha = map(d, 0, connectDistance, 255, 0);

                // Use theme line color
                let lc = currentTheme.lineColor;
                if (Array.isArray(lc)) {
                    stroke(lc[0], lc[1], lc[2], alpha);
                } else {
                    stroke(lc, alpha);
                }

                line(circles[i].pos.x, circles[i].pos.y, circles[j].pos.x, circles[j].pos.y);
            }
        }
    }

    // 2. Update and Draw Circles & Check Collisions
    let speedMult = speedSlider.value();
    let gravity = gravitySlider.value();
    let checkCollisions = collisionCheckbox.checked();
    let repulsion = forceFieldCheckbox.checked() && mouseIsPressed && mouseButton === LEFT;
    let forceStrength = forceStrengthSlider.value();
    let forceMode = select('input[name="forceMode"]:checked').value();

    // Dynamic Count Adjustment
    let targetCount = countSlider.value();
    if (circles.length < targetCount) {
        // Add circles
        for (let k = 0; k < targetCount - circles.length; k++) {
            circles.push(new Circle());
        }
    } else if (circles.length > targetCount) {
        // Remove circles
        circles.splice(targetCount);
    }

    for (let c of circles) {
        c.update(speedMult, gravity, repulsion, forceStrength, forceMode);
        c.show();
    }

    if (checkCollisions) {
        for (let i = 0; i < circles.length; i++) {
            for (let j = i + 1; j < circles.length; j++) {
                resolveCollision(circles[i], circles[j]);
            }
        }
    }
}

function resolveCollision(p1, p2) {
    let d = p5.Vector.dist(p1.pos, p2.pos);
    let minDist = p1.r + p2.r;

    if (d < minDist) {
        // 1. Resolve overlap (push them apart)
        let overlap = minDist - d;
        let direction = p5.Vector.sub(p1.pos, p2.pos).normalize();
        let correction = direction.copy().mult(overlap / 2);

        if (!p1.isDragging) p1.pos.add(correction);
        if (!p2.isDragging) p2.pos.sub(correction);

        // 2. Bounce (Elastic Collision)
        // Normal vector at collision point
        let normal = direction.copy();

        // Relative velocity
        let relVel = p5.Vector.sub(p1.vel, p2.vel);

        // Calculate speed along normal
        let velAlongNormal = p5.Vector.dot(relVel, normal);

        // Do not resolve if velocities are separating
        if (velAlongNormal > 0) return;

        // Restitution (elasticity) - less than 1.0 removes energy to prevent chaos
        let e = 0.8;

        // Calculate impulse scalar
        let j = -(1 + e) * velAlongNormal;
        // Mass is proportional to radius (m = r)
        j /= (1 / p1.r + 1 / p2.r);

        // Apply impulse
        let impulse = normal.mult(j);

        // Update velocities based on mass (m = r)
        // v = v + (j / m) * normal
        let imp1 = p5.Vector.div(impulse, p1.r);
        let imp2 = p5.Vector.div(impulse, p2.r);

        p1.vel.add(imp1);
        p2.vel.sub(imp2);
    }
}

function mousePressed() {
    // Check if mouse is inside any circle
    // We iterate backwards to catch the one "on top" visually first
    for (let i = circles.length - 1; i >= 0; i--) {
        if (circles[i].contains(mouseX, mouseY)) {
            dragCircle = circles[i];
            dragCircle.isDragging = true;
            break; // Only drag one at a time
        }
    }
}

function mouseReleased() {
    if (dragCircle) {
        dragCircle.isDragging = false;
        dragCircle = null;
    }
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
}

class Circle {
    constructor() {
        this.baseScale = random(0.5, 1);
        this.pulseOffset = random(0, TWO_PI); // Random starting phase for breathing
        this.r = 12;
        this.pos = createVector(random(this.r, width - this.r), random(this.r, height - this.r));
        this.vel = p5.Vector.random2D().mult(random(0.5, 2));
        this.isDragging = false;
        this.setThemeColor();
    }

    setThemeColor() {
        // Generate a random color based on current theme ranges
        let minC = currentTheme.particleMin;
        let maxC = currentTheme.particleMax;

        // Simple interpolation or random channels?
        // Let's do random per channel for variety within theme
        let r = random(minC[0], maxC[0]);
        let g = random(minC[1], maxC[1]);
        let b = random(minC[2], maxC[2]);
        this.color = color(r, g, b);
    }

    update(speedMult, gravity, repulsion, forceStrength, forceMode) {
        // Update radius dynamically
        let maxSize = sizeSlider.value();
        let targetR = maxSize * this.baseScale;

        // Apply Pulse
        if (pulseCheck.checked()) {
            let speed = pulseSpeedSlider.value();
            // Sine wave oscillates between -1 and 1. Map it to scale factor (e.g., 0.8 to 1.2)
            let pulseFactor = map(sin(frameCount * speed + this.pulseOffset), -1, 1, 0.7, 1.3);
            this.r = targetR * pulseFactor;
        } else {
            this.r = targetR;
        }

        if (this.isDragging) {
            // Follow mouse loosely or exactly? Let's do exactly for simple dragging
            this.pos.x = mouseX;
            this.pos.y = mouseY;
            // Zero out velocity while dragging so it doesn't fly away immediately on release
            this.vel.mult(0);
        } else {
            // Apply Gravity
            this.vel.y += gravity;

            // Apply Mouse Repulsion/Attraction if enabled
            if (repulsion) {
                let mousePos = createVector(mouseX, mouseY);
                let d = p5.Vector.dist(this.pos, mousePos);
                let repulsionRange = 200; // Increased range for better effect

                if (d < repulsionRange) {
                    let force = p5.Vector.sub(this.pos, mousePos).normalize();

                    // Invert for attraction
                    if (forceMode === 'Attract') {
                        force.mult(-1);
                    }

                    // Stronger when closer 
                    let strength = map(d, 0, repulsionRange, forceStrength, 0);
                    force.mult(strength);
                    this.vel.add(force);
                }
            }

            // Apply speed multiplier to velocity just for this frame's movement
            // We clone the velocity so we don't permanently alter the base speed
            let currentVel = this.vel.copy().mult(speedMult);

            // Epsilon check: if speed is negligible, don't move
            const EPSILON = 0.05;
            if (currentVel.mag() > EPSILON) {
                this.pos.add(currentVel);
            }

            // Re-ignite velocity if it was stopped (optional, but good for keeping life in the scene)
            if (this.vel.mag() === 0 && gravity === 0) {
                this.vel = p5.Vector.random2D().mult(random(0.5, 2));
            }

            // Bounce off edges
            if (this.pos.x < this.r || this.pos.x > width - this.r) {
                this.vel.x *= -1;
            }
            if (this.pos.y < this.r) {
                this.vel.y *= -1;
            }
            // Bottom bounce with damping if gravity is on
            if (this.pos.y > height - this.r) {
                this.vel.y *= -0.9; // Lose some energy
                this.pos.y = height - this.r;
            }

            // Keep within bounds strictly (helpful after resize or drag)
            this.pos.x = constrain(this.pos.x, this.r, width - this.r);
            this.pos.y = constrain(this.pos.y, this.r, height - this.r);
        }
    }

    show() {
        noStroke();
        fill(this.color);
        // Highlight if dragging or hovering? 
        if (this.isDragging) {
            fill(255); // White when dragging
        }
        ellipse(this.pos.x, this.pos.y, this.r * 2);
    }

    contains(x, y) {
        let d = dist(x, y, this.pos.x, this.pos.y);
        return d < this.r * 2; // Make hit area slightly larger than visual radius for easier grabbing
    }
}
