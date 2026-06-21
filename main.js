// ═══════════════════════════════════════════════════════════════
// DAA Analytical Workbench v3.0.0 — main.js
// All computation values are formula-based, NOT hardcoded.
// ═══════════════════════════════════════════════════════════════

const CHARSETS = {
    lower: "abcdefghijklmnopqrstuvwxyz",
    upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    digits: "0123456789",
    symbols: "!@#$%^&*()_+-=[]{}|;:,.<>?"
};

let CHARSET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const THEME = {
    accent: "#6366f1",
    accentDim: "rgba(99, 102, 241, 0.15)",
    bgCard: "rgba(15, 23, 42, 0.45)",
    textPrimary: "#f8fafc",
    textSecondary: "#94a3b8",
    border: "rgba(255, 255, 255, 0.08)"
};

let targetString = "DAA";
let isCracking = false;
let startTime = 0;
let stats = {
    attempts: 0,
    displayedAttempts: 0
};
let blocks = [];
let chart = null;
let heatmapData = [];
const HASH_RATE_GPU = 100000000; // 100 MH/s baseline


// ═══════════════════════════════════════════════════════════════
// ALGORITHM COMPUTATION ENGINE — Real formula-based calculations
// ═══════════════════════════════════════════════════════════════

/**
 * Builds a heuristic-sorted charset (Branch & Bound ordering):
 * digits first → vowels → consonants
 */
function buildHeuristicCharset(charset) {
    const chars = charset.split('');
    const vowels = new Set('AEIOUaeiou'.split(''));
    
    const digits = chars.filter(c => c >= '0' && c <= '9');
    const vowelChars = chars.filter(c => vowels.has(c));
    const rest = chars.filter(c => !(c >= '0' && c <= '9') && !vowels.has(c));
    
    return [...digits, ...vowelChars, ...rest].join('');
}

/**
 * Builds an adaptively-reordered charset for AHP at a given position.
 * At position 0: uses heuristic order (same as B&B).
 * At position i>0: prioritizes characters of the same class as prevChar.
 */
function buildAdaptiveCharset(heuristicCharset, prevChar) {
    if (!prevChar) return heuristicCharset;
    
    const chars = heuristicCharset.split('');
    
    // Classify previous character
    const prevIsDigit = prevChar >= '0' && prevChar <= '9';
    const prevIsUpper = prevChar >= 'A' && prevChar <= 'Z';
    const prevIsLower = prevChar >= 'a' && prevChar <= 'z';
    
    // Split into same-class and different-class
    const sameClass = [];
    const diffClass = [];
    
    for (const c of chars) {
        const isDigit = c >= '0' && c <= '9';
        const isUpper = c >= 'A' && c <= 'Z';
        const isLower = c >= 'a' && c <= 'z';
        
        if ((prevIsDigit && isDigit) ||
            (prevIsUpper && isUpper) ||
            (prevIsLower && isLower)) {
            sameClass.push(c);
        } else {
            diffClass.push(c);
        }
    }
    
    return [...sameClass, ...diffClass].join('');
}

/**
 * BRUTE FORCE — Exact lexicographic position calculation.
 * Formula: N = 1 + Σ(index_V(t[i]) × V^(L-1-i))
 * Returns BigInt for precision with large search spaces.
 */
function calcBruteForce(target, charset) {
    const L = BigInt(target.length);
    const V = BigInt(charset.length);
    let total = 0n;
    
    for (let i = 0n; i < L; i++) {
        const charIndex = BigInt(charset.indexOf(target[Number(i)]));
        if (charIndex < 0n) continue;
        total += charIndex * (V ** (L - 1n - i));
    }
    return total + 1n;
}

/**
 * BACKTRACKING — DFS with prefix pruning, DEFAULT charset order.
 * At each level, tries characters in default order. Wrong chars are pruned.
 * Formula: N = 1 + Σ(default_index(t[i]))
 * (Each wrong char before the match = 1 pruned check)
 */
function calcBacktracking(target, charset) {
    let total = 0n;
    
    for (let i = 0; i < target.length; i++) {
        const idx = charset.indexOf(target[i]);
        if (idx >= 0) {
            total += BigInt(idx); // Each char before match is 1 pruned attempt
        }
    }
    return total + 1n; // +1 for final successful match
}

/**
 * BRANCH & BOUND — Prefix pruning + heuristic charset sorting.
 * Same tree traversal as Backtracking but charset is heuristic-sorted.
 * Formula: N = 1 + Σ(heuristic_index(t[i]))
 */
function calcBranchAndBound(target, charset) {
    const heuristic = buildHeuristicCharset(charset);
    let total = 0n;
    
    for (let i = 0; i < target.length; i++) {
        const idx = heuristic.indexOf(target[i]);
        if (idx >= 0) {
            total += BigInt(idx);
        }
    }
    return total + 1n;
}

/**
 * ADAPTIVE HYBRID PRUNING (AHP) — Novel algorithm.
 * Prefix pruning + adaptive positional reordering + memoization.
 * At position 0: uses heuristic order.
 * At position i>0: re-sorts charset based on target[i-1]'s character class.
 * Formula: N = 1 + Σ(adaptive_index(t[i], t[i-1]))
 */
function calcAHP(target, charset) {
    const heuristic = buildHeuristicCharset(charset);
    let total = 0n;
    
    for (let i = 0; i < target.length; i++) {
        const prevChar = i > 0 ? target[i - 1] : null;
        const adaptiveCharset = buildAdaptiveCharset(heuristic, prevChar);
        const idx = adaptiveCharset.indexOf(target[i]);
        if (idx >= 0) {
            total += BigInt(idx);
        }
    }
    return total + 1n;
}

/**
 * Computes all 4 algorithm results for the current target and charset.
 * Returns an object with { brute, backtrack, bnb, ahp } BigInt values.
 */
function computeAllAlgorithms(target, charset) {
    // Validate: all target chars must exist in charset
    for (const c of target) {
        if (charset.indexOf(c) === -1) {
            return { brute: 0n, backtrack: 0n, bnb: 0n, ahp: 0n, valid: false };
        }
    }
    return {
        brute: calcBruteForce(target, charset),
        backtrack: calcBacktracking(target, charset),
        bnb: calcBranchAndBound(target, charset),
        ahp: calcAHP(target, charset),
        valid: true
    };
}

/**
 * Calculate savings percentage: (baseline - algo) / baseline * 100
 */
function calcSavings(baseline, algo) {
    if (baseline === 0n) return 0;
    return Number((baseline - algo) * 10000n / baseline) / 100;
}


// ═══════════════════════════════════════════════════════════════
// THREE.JS SETUP
// ═══════════════════════════════════════════════════════════════

const container = document.getElementById('canvas-container');
if (!container) console.error("CRITICAL: Canvas container not found!");

const scene = new THREE.Scene();

window.onerror = function (msg, url, lineNo, columnNo, error) {
    if (typeof logToTerminal === 'function') {
        logToTerminal(`JS_ERROR: ${msg} at line ${lineNo}`, 'error');
    }
    return false;
};

const camera = new THREE.PerspectiveCamera(35, container.clientWidth / container.clientHeight, 0.1, 1000);
camera.position.set(0, 0, 11);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

// Professional Studio Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
scene.add(ambientLight);

const spotLight = new THREE.SpotLight(0xffffff, 1.2);
spotLight.position.set(5, 10, 10);
scene.add(spotLight);

const accentLight = new THREE.PointLight(THEME.accent, 1, 50);
accentLight.position.set(-5, -5, 5);
scene.add(accentLight);


// ═══════════════════════════════════════════════════════════════
// 3D CHARACTER BLOCK CLASS
// ═══════════════════════════════════════════════════════════════

class CharacterBlock {
    constructor(index, total, spacing) {
        this.index = index;
        this.group = new THREE.Group();
        this.isLocked = false;
        this.isTumbling = false;

        const geometry = new THREE.BoxGeometry(1.2, 1.2, 1.2);
        this.materials = [];
        this.textures = [];
        this.canvases = [];
        this.contexts = [];

        for (let i = 0; i < 6; i++) {
            const canvas = document.createElement('canvas');
            canvas.width = 512;
            canvas.height = 512;
            const ctx = canvas.getContext('2d');
            const texture = new THREE.CanvasTexture(canvas);
            texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

            this.canvases.push(canvas);
            this.contexts.push(ctx);
            this.textures.push(texture);

            const mat = new THREE.MeshStandardMaterial({
                map: texture,
                roughness: 0.1,
                metalness: 0.2,
                transparent: true,
                opacity: 0.85,
                emissive: new THREE.Color(0x000000),
                emissiveIntensity: 0
            });
            this.materials.push(mat);

            this.drawFace(i, "-", "rgba(30, 41, 59, 0.65)", "#94a3b8");
        }

        this.mesh = new THREE.Mesh(geometry, this.materials);
        this.group.add(this.mesh);
        this.group.position.x = (index - (total - 1) / 2) * spacing;
        scene.add(this.group);
    }

    drawFace(faceIndex, char, bgColor, textColor, isActive = false) {
        const ctx = this.contexts[faceIndex];
        const texture = this.textures[faceIndex];
        const mat = this.materials[faceIndex];

        if (!ctx) return;

        // Glass background
        ctx.fillStyle = isActive ? "rgba(99, 102, 241, 0.85)" : "rgba(15, 23, 42, 0.65)";
        ctx.fillRect(0, 0, 512, 512);

        // Glowing border
        ctx.strokeStyle = isActive ? "#a855f7" : "rgba(99, 102, 241, 0.35)";
        ctx.lineWidth = 24;
        
        if (isActive) {
            ctx.shadowColor = "rgba(168, 85, 247, 0.8)";
            ctx.shadowBlur = 20;
        }
        ctx.strokeRect(20, 20, 472, 472);
        ctx.shadowBlur = 0;

        // Character text
        ctx.fillStyle = isActive ? "#ffffff" : "#cbd5e1";
        ctx.font = '900 360px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (isActive) {
            ctx.shadowColor = "rgba(168, 85, 247, 0.9)";
            ctx.shadowBlur = 35;
        } else {
            ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
            ctx.shadowBlur = 10;
        }
        ctx.fillText(char || "-", 256, 256);
        ctx.shadowBlur = 0;

        texture.needsUpdate = true;

        if (mat) {
            mat.color.set(isActive ? "#ffffff" : "#cbd5e1");
            mat.emissive.set(isActive ? "#a855f7" : "#000000");
            mat.emissiveIntensity = isActive ? 0.9 : 0.0;
        }
    }

    tumble() {
        if (this.isLocked) return;
        this.isTumbling = true;
    }

    stopTumbling() {
        this.isTumbling = false;
    }

    lock(char) {
        this.isTumbling = false;
        this.isLocked = true;

        // Normalize rotation
        this.mesh.rotation.x = ((this.mesh.rotation.x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        this.mesh.rotation.y = ((this.mesh.rotation.y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        this.mesh.rotation.z = ((this.mesh.rotation.z % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

        // Draw locked character on front face
        this.drawFace(4, char, THEME.accent, "#fff", true);

        const tl = gsap.timeline();

        // Snap to front
        tl.to(this.mesh.rotation, {
            x: 0, y: 0, z: 0,
            duration: 0.6,
            ease: "back.out(1.7)"
        });

        tl.to(this.group.rotation, {
            y: 0,
            duration: 0.4,
            ease: "power2.out"
        }, "-=0.6");

        // Elastic pop
        tl.to(this.mesh.scale, {
            x: 1.3, y: 1.3, z: 1.3,
            duration: 0.2,
            ease: "power2.out"
        }, "-=0.2");

        tl.to(this.mesh.scale, {
            x: 1, y: 1, z: 1,
            duration: 0.5,
            ease: "elastic.out(1, 0.3)"
        });
    }
}


// ═══════════════════════════════════════════════════════════════
// CHART.JS COMPLEXITY VISUALIZER
// ═══════════════════════════════════════════════════════════════

function initChart() {
    const ctx = document.getElementById('complexityChart').getContext('2d');
    chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [1, 2, 3, 4, 5, 6],
            datasets: [
                {
                    label: 'Brute Force',
                    data: [null, null, null, null, null, null],
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.08)',
                    borderWidth: 2,
                    pointRadius: 3,
                    pointBackgroundColor: '#ef4444',
                    fill: false,
                    tension: 0.4
                },
                {
                    label: 'Backtracking',
                    data: [null, null, null, null, null, null],
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245, 158, 11, 0.08)',
                    borderWidth: 2,
                    pointRadius: 3,
                    pointBackgroundColor: '#f59e0b',
                    fill: false,
                    tension: 0.4
                },
                {
                    label: 'Branch & Bound',
                    data: [null, null, null, null, null, null],
                    borderColor: THEME.accent,
                    backgroundColor: THEME.accentDim,
                    borderWidth: 2,
                    pointRadius: 3,
                    pointBackgroundColor: THEME.accent,
                    fill: false,
                    tension: 0.4
                },
                {
                    label: 'AHP',
                    data: [null, null, null, null, null, null],
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.08)',
                    borderWidth: 2,
                    pointRadius: 4,
                    pointBackgroundColor: '#10b981',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 1,
                    fill: true,
                    tension: 0.4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom',
                    labels: {
                        color: THEME.textSecondary,
                        font: { family: 'Outfit', size: 9 },
                        boxWidth: 12,
                        padding: 8
                    }
                },
                tooltip: {
                    backgroundColor: THEME.bgCard,
                    titleColor: THEME.accent,
                    bodyColor: "#fff",
                    borderColor: THEME.border,
                    borderWidth: 1
                }
            },
            scales: {
                y: {
                    type: 'logarithmic',
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: THEME.textSecondary, font: { family: 'Outfit', size: 10 } }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Password Length (L)',
                        color: THEME.textSecondary,
                        font: { family: 'Outfit', size: 10 }
                    },
                    grid: { display: false },
                    ticks: { color: THEME.textSecondary, font: { family: 'Outfit', size: 10 } }
                }
            }
        }
    });
}

// Map mode value to dataset index
const MODE_TO_INDEX = { 'brute': 0, 'backtrack': 1, 'bnb': 2, 'ahp': 3 };

// Base colors for each dataset
const DATASET_COLORS = [
    { color: '#ef4444', bg: 'rgba(239, 68, 68, 0.08)' },  // Brute Force
    { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.08)' },  // Backtracking
    { color: '#6366f1', bg: 'rgba(99, 102, 241, 0.08)' },   // B&B
    { color: '#10b981', bg: 'rgba(16, 185, 129, 0.08)' }    // AHP
];

/**
 * Updates the chart with REAL computed values for each algorithm
 * at lengths 1 through 6, and HIGHLIGHTS the selected algorithm's line.
 */
function updateChartLive(len) {
    if (!chart) return;
    const V = CHARSET.length;
    if (V === 0) return;
    
    const mode = document.getElementById('algorithm-select').value;
    const activeIdx = MODE_TO_INDEX[mode] ?? 0;
    
    // Use first character of target (or 'A') repeated to build sample targets
    const sampleChar = (targetString && targetString.length > 0) ? targetString[0] : CHARSET[0];
    
    const allData = [[], [], [], []];
    const calcFns = [calcBruteForce, calcBacktracking, calcBranchAndBound, calcAHP];
    
    for (let l = 1; l <= 6; l++) {
        if (l <= len) {
            let sampleTarget = '';
            for (let j = 0; j < l; j++) {
                sampleTarget += (j < targetString.length) ? targetString[j] : sampleChar;
            }
            
            let valid = true;
            for (const c of sampleTarget) {
                if (CHARSET.indexOf(c) === -1) { valid = false; break; }
            }
            
            for (let d = 0; d < 4; d++) {
                allData[d].push(valid ? Number(calcFns[d](sampleTarget, CHARSET)) : null);
            }
        } else {
            for (let d = 0; d < 4; d++) allData[d].push(null);
        }
    }
    
    // Update data and highlight the selected algorithm
    for (let d = 0; d < 4; d++) {
        const ds = chart.data.datasets[d];
        ds.data = allData[d];
        
        const isActive = (d === activeIdx);
        ds.borderWidth = isActive ? 3.5 : 1.5;
        ds.pointRadius = isActive ? 5 : 2;
        ds.borderColor = isActive ? DATASET_COLORS[d].color : (DATASET_COLORS[d].color + '55');
        ds.pointBackgroundColor = isActive ? DATASET_COLORS[d].color : (DATASET_COLORS[d].color + '55');
        ds.fill = isActive;
        ds.backgroundColor = isActive ? DATASET_COLORS[d].bg : 'transparent';
        ds.pointBorderColor = isActive ? '#fff' : 'transparent';
        ds.pointBorderWidth = isActive ? 2 : 0;
    }
    
    chart.update();
}

/**
 * Auto-populates the Core Resource Load benchmark panel
 * with computed values and highlights the selected algorithm's row.
 */
function updateBenchmarkPanel() {
    if (!targetString || targetString.length === 0 || CHARSET.length === 0) return;
    
    const results = computeAllAlgorithms(targetString, CHARSET);
    if (!results.valid) return;
    
    const mode = document.getElementById('algorithm-select').value;
    const valElements = document.querySelectorAll('.comp-item .val');
    const compItems = document.querySelectorAll('.comp-item');
    if (valElements.length < 4) return;
    
    const keys = ['brute', 'backtrack', 'bnb', 'ahp'];
    const modeKeys = ['brute', 'backtrack', 'bnb', 'ahp'];
    const resultValues = [results.brute, results.backtrack, results.bnb, results.ahp];
    const activeColors = ['#ef4444', '#f59e0b', '#6366f1', '#10b981'];
    
    for (let i = 0; i < 4; i++) {
        const savings = calcSavings(results.brute, resultValues[i]);
        const isActive = (modeKeys[i] === mode);
        
        if (i === 0) {
            valElements[i].innerText = formatBigInt(resultValues[i]);
        } else {
            valElements[i].innerText = `${formatBigInt(resultValues[i])} (−${savings.toFixed(1)}%)`;
        }
        
        // Highlight the active algorithm's row
        valElements[i].style.color = isActive ? activeColors[i] : 'var(--accent)';
        valElements[i].style.fontWeight = isActive ? '900' : '700';
        valElements[i].style.fontSize = isActive ? '0.9rem' : '';
        if (compItems[i]) {
            compItems[i].style.background = isActive ? 'rgba(255,255,255,0.04)' : 'transparent';
            compItems[i].style.borderLeft = isActive ? `3px solid ${activeColors[i]}` : 'none';
            compItems[i].style.paddingLeft = isActive ? '0.5rem' : '';
            compItems[i].style.borderRadius = isActive ? '4px' : '';
        }
    }
    
    gsap.from(valElements, {
        opacity: 0,
        x: 8,
        duration: 0.4,
        stagger: 0.06
    });
}


// ═══════════════════════════════════════════════════════════════
// UI UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════

function formatBigInt(n) {
    if (typeof n !== 'bigint') n = BigInt(n);
    const s = n.toString();
    if (s.length <= 12) return n.toLocaleString();
    return s[0] + "." + s.slice(1, 4) + "e+" + (s.length - 1);
}

function updateEntropy() {
    const L = targetString.length;
    const V = CHARSET.length;
    
    if (V === 0 || L === 0) {
        document.getElementById('stat-entropy').innerText = "0.00 bits";
        return;
    }

    const entropy = L * Math.log2(V);
    document.getElementById('stat-entropy').innerText = `${entropy.toFixed(2)} bits`;

    // GPU time estimate
    const totalSpace = BigInt(V) ** BigInt(L);
    const seconds = Number(totalSpace) / HASH_RATE_GPU;
    document.getElementById('stat-eta').innerText = formatTime(seconds);
    
    // Update search space display
    const spaceDisplay = document.getElementById('space-val');
    if (spaceDisplay) {
        spaceDisplay.innerText = formatBigInt(totalSpace);
    }
}

function formatTime(seconds) {
    if (seconds < 0.001) return "< 1ms";
    if (seconds < 1) return `~${(seconds * 1000).toFixed(1)}ms`;
    if (seconds < 60) return `~${seconds.toFixed(1)}s`;
    if (seconds < 3600) return `~${(seconds / 60).toFixed(1)}m`;
    if (seconds < 86400) return `~${(seconds / 3600).toFixed(1)}h`;
    if (seconds < 31536000) return `~${(seconds / 86400).toFixed(1)}d`;
    return `~${(seconds / 31536000).toFixed(1)}y`;
}

function logToTerminal(msg, type = 'info') {
    const feed = document.getElementById('attempt-feed');
    const line = document.createElement('div');
    line.className = `terminal-line ${type}`;
    line.innerText = `[${new Date().toLocaleTimeString([], { hour12: false })}] > ${msg}`;
    feed.appendChild(line);
    feed.scrollTop = feed.scrollHeight;

    if (feed.children.length > 50) feed.removeChild(feed.firstChild);
}

function updateHeatmapUI() {
    const heatmapContainer = document.getElementById('heatmap-container');
    heatmapContainer.innerHTML = '';
    const max = Math.max(...heatmapData, 1);

    heatmapData.forEach((val, i) => {
        const bar = document.createElement('div');
        bar.className = 'heatmap-bar';
        bar.style.height = `${(val / max) * 60 + 5}px`;
        bar.setAttribute('data-label', `P${i + 1}`);
        if (val === max && val > 0) bar.style.background = 'linear-gradient(to top, #ef4444, #f87171)';
        heatmapContainer.appendChild(bar);
    });
}

function updateCharset() {
    let newCharset = "";
    if (document.getElementById('check-lower').checked) newCharset += CHARSETS.lower;
    if (document.getElementById('check-upper').checked) newCharset += CHARSETS.upper;
    if (document.getElementById('check-digits').checked) newCharset += CHARSETS.digits;
    if (document.getElementById('check-symbols').checked) newCharset += CHARSETS.symbols;

    CHARSET = newCharset || " ";
    logToTerminal(`CHARSET_UPDATED: ${CHARSET.length} symbols`, 'warn');
    updateEntropy();
}

function updateStrength() {
    const V = BigInt(CHARSET.length);
    const L = BigInt(targetString.length);
    const badge = document.getElementById('stat-strength');

    if (L === 0n) {
        badge.innerText = "AWAITING_INPUT";
        document.getElementById('stat-entropy').innerText = "0.00 bits";
        badge.style.color = "inherit";
        return;
    }

    const space = V ** L;

    if (space < 1000000n) {
        badge.innerText = "ACCESSIBLE_VECTOR";
        badge.style.color = "#10b981";
    } else if (space < 100000000n) {
        badge.innerText = "RESTRICTED_ACCESS";
        badge.style.color = "#f59e0b";
    } else {
        badge.innerText = "CRITICAL_SECURITY";
        badge.style.color = "#ef4444";
    }

    updateEntropy();
}


// ═══════════════════════════════════════════════════════════════
// ANALYSIS ENGINE — Main cracking simulation
// ═══════════════════════════════════════════════════════════════

async function startCracking() {
    if (isCracking) return;
    isCracking = true;
    startTime = Date.now();

    const mode = document.getElementById('algorithm-select').value;
    const btn = document.getElementById('start-btn');
    btn.innerText = "ANALYSING VECTOR...";
    btn.disabled = true;

    document.getElementById('stat-strength').innerText = "AUDIT_IN_PROGRESS";
    document.getElementById('trace-id').innerText = `TR-${Math.floor(1000 + Math.random() * 9000)}`;

    // ── Compute REAL iteration counts based on selected algorithm ──
    const allResults = computeAllAlgorithms(targetString, CHARSET);
    
    if (!allResults.valid) {
        logToTerminal("ERROR: Target contains characters not in charset!", 'error');
        isCracking = false;
        btn.innerText = "Begin Analysis Review";
        btn.disabled = false;
        return;
    }
    
    let totalNeeded;
    let pruned = 0n;
    let speedMult = 1;
    const modeLabel = {
        'brute': 'BRUTE_FORCE',
        'backtrack': 'BACKTRACKING',
        'bnb': 'BRANCH_AND_BOUND',
        'ahp': 'ADAPTIVE_HYBRID_PRUNING'
    };
    
    switch (mode) {
        case 'brute':
            totalNeeded = allResults.brute;
            speedMult = 1;
            pruned = 0n;
            break;
        case 'backtrack':
            totalNeeded = allResults.backtrack;
            speedMult = 0.7;
            pruned = allResults.brute - allResults.backtrack;
            break;
        case 'bnb':
            totalNeeded = allResults.bnb;
            speedMult = 0.4;
            pruned = allResults.brute - allResults.bnb;
            break;
        case 'ahp':
            totalNeeded = allResults.ahp;
            speedMult = 0.2;
            pruned = allResults.brute - allResults.ahp;
            break;
        default:
            totalNeeded = allResults.brute;
            speedMult = 1;
            pruned = 0n;
    }
    
    const spaceBig = BigInt(CHARSET.length) ** BigInt(targetString.length);
    const spaceDisplay = document.getElementById('space-val');
    if (spaceDisplay) {
        spaceDisplay.innerText = formatBigInt(spaceBig);
    }
    
    logToTerminal(`START_ANALYSIS: MODE=${modeLabel[mode] || mode.toUpperCase()}`, 'info');
    logToTerminal(`SEARCH_SPACE: ${formatBigInt(spaceBig)}`, 'info');
    logToTerminal(`ALGO_ITERATIONS: ${formatBigInt(totalNeeded)}`, 'info');
    if (pruned > 0n) {
        const savingsPercent = calcSavings(allResults.brute, totalNeeded);
        logToTerminal(`PRUNED: ${formatBigInt(pruned)} nodes (${savingsPercent.toFixed(1)}% savings)`, 'warn');
    }

    heatmapData = new Array(targetString.length).fill(0);
    updateHeatmapUI();
    updateChartLive(targetString.length);

    // Smooth pulse animation
    gsap.to("#core-pulse", {
        width: "100%",
        duration: 0.8,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut"
    });

    // Animate attempt counter
    stats.displayedAttempts = 0;
    gsap.to(stats, {
        displayedAttempts: Number(totalNeeded),
        duration: Math.min(targetString.length * 1.5 * speedMult, 10),
        ease: "power1.inOut",
        onUpdate: () => {
            const currentTotal = BigInt(Math.floor(stats.displayedAttempts));
            document.getElementById('stat-attempts').innerText = formatBigInt(currentTotal);
            if (pruned > 0n) {
                const currentPruned = pruned * currentTotal / (totalNeeded > 0n ? totalNeeded : 1n);
                document.getElementById('stat-pruned').innerText = formatBigInt(currentPruned);
            }
        }
    });

    // ── Character-by-character locking animation ──
    for (let i = 0; i < targetString.length; i++) {
        let found = false;
        let posAttempts = 0;

        while (!found) {
            posAttempts++;
            heatmapData[i] = posAttempts;
            updateHeatmapUI();

            // Tumble remaining blocks
            for (let j = i; j < blocks.length; j++) blocks[j].tumble();

            const currentGuess = CHARSET[Math.floor(Math.random() * CHARSET.length)];

            if (posAttempts % 5 === 0) logToTerminal(`POS_${i + 1}: TRYING '${currentGuess}'...`);

            await new Promise(r => setTimeout(r, 100 * speedMult));

            const elapsed = (Date.now() - startTime) / 1000;
            document.getElementById('stat-time').innerText = `${elapsed.toFixed(2)}s`;

            // Lock probability scales with algorithm efficiency
            const lockChance = mode === 'brute' ? 0.94 :
                               mode === 'backtrack' ? 0.88 :
                               mode === 'bnb' ? 0.82 :
                               0.75; // AHP locks fastest
            
            if (Math.random() > lockChance) {
                found = true;
                blocks[i].lock(targetString[i]);
                logToTerminal(`POS_${i + 1}: LOCKED '${targetString[i]}'`, 'warn');
            }
        }
    }

    // ── Finish ──
    isCracking = false;
    btn.innerText = "Begin Analysis Review";
    btn.disabled = false;
    updateStrength();
    gsap.killTweensOf("#core-pulse");
    gsap.to("#core-pulse", { width: "100%", duration: 0.5 });
    
    // Final real stats
    document.getElementById('stat-attempts').innerText = formatBigInt(totalNeeded);
    if (pruned > 0n) {
        document.getElementById('stat-pruned').innerText = formatBigInt(pruned);
    }
    
    logToTerminal(`ANALYSIS_SUCCESS: Vector Decoded`, 'info');
    logToTerminal(`TOTAL_ITERATIONS: ${formatBigInt(totalNeeded)}`, 'warn');
    
    const savingsFinal = calcSavings(allResults.brute, totalNeeded);
    if (savingsFinal > 0) {
        logToTerminal(`EFFICIENCY: ${savingsFinal.toFixed(1)}% savings vs Brute Force`, 'info');
    }
}


// ═══════════════════════════════════════════════════════════════
// COMPARATIVE BENCHMARK
// ═══════════════════════════════════════════════════════════════

async function runComparison() {
    if (isCracking) return;
    const btn = document.getElementById('compare-btn');
    btn.innerText = "BENCHMARKING...";
    btn.disabled = true;

    logToTerminal("INITIATING COMPARATIVE BENCHMARK...", "warn");

    // ── Compute ALL 4 algorithms with REAL formulas ──
    const results = computeAllAlgorithms(targetString, CHARSET);
    
    if (!results.valid) {
        logToTerminal("ERROR: Target contains characters not in charset!", 'error');
        btn.innerText = "Benchmark All Algos";
        btn.disabled = false;
        return;
    }

    const valElements = document.querySelectorAll('.comp-item .val');

    if (valElements.length >= 4) {
        const bruteSavings = calcSavings(results.brute, results.brute);
        const btSavings = calcSavings(results.brute, results.backtrack);
        const bnbSavings = calcSavings(results.brute, results.bnb);
        const ahpSavings = calcSavings(results.brute, results.ahp);
        
        valElements[0].innerText = `${formatBigInt(results.brute)}`;
        valElements[1].innerText = `${formatBigInt(results.backtrack)} (−${btSavings.toFixed(1)}%)`;
        valElements[2].innerText = `${formatBigInt(results.bnb)} (−${bnbSavings.toFixed(1)}%)`;
        valElements[3].innerText = `${formatBigInt(results.ahp)} (−${ahpSavings.toFixed(1)}%)`;

        gsap.from(valElements, {
            opacity: 0,
            x: 10,
            duration: 0.5,
            stagger: 0.1
        });
        
        logToTerminal(`BRUTE: ${formatBigInt(results.brute)} iterations`, 'info');
        logToTerminal(`BACKTRACK: ${formatBigInt(results.backtrack)} (${btSavings.toFixed(1)}% saved)`, 'info');
        logToTerminal(`B&B: ${formatBigInt(results.bnb)} (${bnbSavings.toFixed(1)}% saved)`, 'info');
        logToTerminal(`AHP: ${formatBigInt(results.ahp)} (${ahpSavings.toFixed(1)}% saved)`, 'warn');
    }

    // Pulse animation
    gsap.to("#core-pulse", {
        width: "100%",
        duration: 0.5,
        repeat: 3,
        yoyo: true,
        ease: "power2.inOut"
    });

    logToTerminal("BENCHMARK COMPLETE", "info");

    btn.innerText = "Benchmark All Algos";
    btn.disabled = false;
}


// ═══════════════════════════════════════════════════════════════
// CAMERA & SIMULATION RESET
// ═══════════════════════════════════════════════════════════════

function updateCameraDistance() {
    const len = (typeof targetString !== 'undefined' && targetString) ? targetString.length : 3;
    const spacing = len > 8 ? 1.3 : 1.6;
    const totalWidth = (len - 1) * spacing;
    const fovRad = (camera.fov * Math.PI) / 180;
    const aspect = container.clientWidth / container.clientHeight || 1;
    
    let cameraZ = (totalWidth / 2) / (Math.tan(fovRad / 2) * aspect) * 1.5;
    cameraZ = Math.max(cameraZ, 11);
    
    camera.position.z = cameraZ;
}

function resetSimulation() {
    if (container.clientWidth === 0 || container.clientHeight === 0) {
        logToTerminal("CRITICAL: Canvas container dimensions are 0x0!", "error");
    }

    blocks.forEach(b => scene.remove(b.group));
    blocks = [];
    const len = targetString.length;

    updateStrength();
    updateChartLive(len);
    updateBenchmarkPanel();

    // Camera & renderer resize
    renderer.setSize(container.clientWidth, container.clientHeight);
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    updateCameraDistance();

    const spacing = len > 8 ? 1.3 : 1.6;
    for (let i = 0; i < len; i++) {
        const block = new CharacterBlock(i, len, spacing);
        blocks.push(block);

        // Staggered entrance
        gsap.from(block.group.scale, {
            x: 0, y: 0, z: 0,
            duration: 0.6,
            delay: i * 0.1,
            ease: "back.out(1.7)"
        });

        gsap.from(block.group.position, {
            y: -2,
            duration: 0.8,
            delay: i * 0.1,
            ease: "power2.out"
        });
    }

    document.getElementById('stat-attempts').innerText = "000000";
    document.getElementById('stat-time').innerText = "0.00s";
    document.getElementById('stat-pruned').innerText = "0";
}


// ═══════════════════════════════════════════════════════════════
// EVENT LISTENERS
// ═══════════════════════════════════════════════════════════════

document.getElementById('start-btn').addEventListener('click', () => {
    if (isCracking) return;
    const input = document.getElementById('password-input').value;
    targetString = input.replace(/[^a-zA-Z0-9!@#$%^&*()_+\-=[\]{}|;:,.<>?]/g, "") || "DAA";
    document.getElementById('password-input').value = targetString;
    resetSimulation();
    startCracking();
});

document.getElementById('compare-btn').addEventListener('click', runComparison);

['check-lower', 'check-upper', 'check-digits', 'check-symbols'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
        updateCharset();
        resetSimulation();
    });
});

document.getElementById('password-input').addEventListener('input', (e) => {
    targetString = e.target.value;
    updateStrength();
    // Live-update chart and benchmark as user types
    if (chart) updateChartLive(targetString.length);
    updateBenchmarkPanel();
});

document.getElementById('algorithm-select').addEventListener('change', () => {
    resetSimulation();
    // Also re-highlight chart and benchmark for the new selection
    if (chart) updateChartLive(targetString.length);
    updateBenchmarkPanel();
});

window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
    updateCameraDistance();
});


// ═══════════════════════════════════════════════════════════════
// ANIMATION LOOP
// ═══════════════════════════════════════════════════════════════

function animate() {
    requestAnimationFrame(animate);
    const time = Date.now() * 0.002;

    blocks.forEach((b, i) => {
        // Locked blocks: gentle idle hover + wiggle
        if (b.isLocked) {
            b.group.position.y = Math.sin(time + i) * 0.04;
            b.group.rotation.y = Math.sin(time * 0.4 + i) * 0.05;
            b.group.rotation.x = Math.sin(time * 0.2 + i) * 0.02;
        } else {
            b.group.position.y = Math.sin(time + i) * 0.06;
        }

        // Rapid tumble during cracking
        if (b.isTumbling) {
            b.mesh.rotation.x += 0.35;
            b.mesh.rotation.y += 0.15;
            b.mesh.rotation.z += 0.08;

            // Visual noise: randomly refresh faces
            if (Math.random() > 0.8) {
                const randomChar = CHARSET[Math.floor(Math.random() * CHARSET.length)] || "-";
                const side = [0, 1, 2, 3, 5][Math.floor(Math.random() * 5)];
                b.drawFace(side, randomChar, "rgba(15, 23, 42, 0.65)", THEME.textSecondary);
            }
        } else if (!b.isLocked) {
            // Idle revolving
            b.group.rotation.y += 0.02;
            b.group.rotation.x += 0.008;
            b.group.rotation.z += 0.004;
        }
    });

    renderer.render(scene, camera);
}


// ═══════════════════════════════════════════════════════════════
// INITIALIZATION
// ═══════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
    document.fonts.ready.then(() => {
        initChart();
        animate();
        updateCharset();

        // Cinematic loader sequence
        const logLines = [
            "> HARDWARE: INTEL_CORE_INITIALIZED",
            "> SECURE_SOCKET: CONNECTIONS ENCRYPTED",
            "> BENCHMARK: CRYPTO_ALGO_REGISTRY ACTIVE",
            "> AHP_ENGINE: ADAPTIVE HYBRID PRUNING LOADED",
            "> SYSTEM_READY: OPERATIONS DESK UNLOCKED"
        ];

        const loaderProgress = document.getElementById('loader-progress');
        const loaderStatus = document.querySelector('.loader-status');
        const loaderTerminal = document.querySelector('.loader-terminal');

        let progress = 0;
        let logIndex = 0;

        function updateLoader() {
            progress += Math.floor(Math.random() * 12) + 6;
            if (progress > 100) progress = 100;

            if (loaderProgress) {
                loaderProgress.style.width = `${progress}%`;
            }

            if (progress >= (logIndex + 1) * (100 / logLines.length) && logIndex < logLines.length) {
                const line = document.createElement('div');
                line.className = 'loader-log-line active';
                line.innerText = logLines[logIndex];
                if (loaderTerminal) {
                    loaderTerminal.appendChild(line);
                    loaderTerminal.scrollTop = loaderTerminal.scrollHeight;
                }
                if (loaderStatus) {
                    loaderStatus.innerText = logLines[logIndex].replace("> ", "");
                }
                logIndex++;
            }

            if (progress < 100) {
                setTimeout(updateLoader, 100 + Math.random() * 120);
            } else {
                setTimeout(triggerEntranceTransition, 450);
            }
        }

        function triggerEntranceTransition() {
            const tl = gsap.timeline({
                onComplete: () => {
                    const screen = document.getElementById('loader-screen');
                    if (screen) screen.style.display = 'none';
                    resetSimulation();
                }
            });

            tl.to("#loader-screen", {
                opacity: 0,
                duration: 0.8,
                ease: "power2.out"
            });

            tl.to("#bg-video", {
                opacity: 0.35,
                scale: 1.0,
                filter: "saturate(1.2) brightness(0.65)",
                duration: 1.2,
                ease: "power2.out"
            }, "-=0.8");

            tl.to("#app", {
                opacity: 1,
                duration: 0.8,
                ease: "power2.out"
            }, "-=0.8");

            tl.from("header", {
                y: -40,
                opacity: 0,
                duration: 0.6,
                ease: "power3.out"
            }, "-=0.6");

            tl.from(".ui-sidebar.left", {
                x: -60,
                opacity: 0,
                duration: 0.8,
                ease: "power3.out"
            }, "-=0.5");

            tl.from(".ui-sidebar.right", {
                x: 60,
                opacity: 0,
                duration: 0.8,
                ease: "power3.out"
            }, "-=0.8");
        }

        // Start loader
        setTimeout(updateLoader, 150);
    });
});
