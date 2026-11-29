function newMap(width, height, c) {
    const map = new Array(height);

    for (let y = 0; y < height; y++) {
        map[y] = new Array(width);
        map[y].fill(c);
    }

    return map;
}

function print(map) {
    let sb = "";

    for (let y = 0; y < map.length; y++) {
        sb += map[y].join("");
        sb += "\n";
    }

    // process.stdout.cursorTo(0, 0);
    console.log(sb.toString());

    render(map);
}

function render(map, path, searched) {
    const pathSet = new Set();
    if (path) {
        for (const [x, y] of path) pathSet.add(`${x},${y}`);
    }

    const searchedSet = new Set();
    if (searched) {
        for (const [x, y] of searched) searchedSet.add(`${x},${y}`);
    }

    const container = document.getElementById("map");
    container.replaceChildren();

    container.style.gridTemplateColumns = `repeat(${map[0].length}, 24px)`;

    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            const c = map[y][x];
            const id = `${x},${y}`;
            const cell = document.createElement("div");
            cell.className = "cell";

            if (c === "#") cell.classList.add("wall");
            else if (c === "S") cell.classList.add("start");
            else if (c === "X") cell.classList.add("exit");
            else if (c === "D") cell.classList.add("door");
            else if (c === "K") cell.classList.add("key");
            else if (pathSet.has(id)) cell.classList.add("path");
            else if (searchedSet.has(id)) cell.classList.add("searched");

            cell.textContent = c === "#" ? "" : c;
            container.appendChild(cell);
        }
    }
}

function findChar(map, c) {
    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            if (map[y][x] === c) return { x, y };
        }
    }
    return null;
}

// --- Inventory / door rules ---------------------------------------------
// You start with no keys. A door can only be opened if you are carrying at
// least one key, and opening it consumes that key. `taken` remembers which
// keys were already picked up and `opened` which doors are already open, so
// a key is only counted once and a door only costs one key.

// Can we step onto (x, y)? (no side effects)
function canStep(map, keys, opened, x, y) {
    if (x < 0 || y < 0 || x >= map[0].length || y >= map.length) return false;
    const c = map[y][x];
    if (c === "#") return false; // wall
    if (c === "D") return opened.has(`${x},${y}`) || keys > 0; // locked door
    return true;
}

// Applies what stepping onto (x, y) does to the inventory and returns the new
// key count: a key is picked up, or a door is opened with a key.
function stepInventory(map, keys, taken, opened, x, y) {
    const c = map[y][x];
    const id = `${x},${y}`;

    if (c === "K" && !taken.has(id)) {
        taken.add(id); // the key leaves the map
        return keys + 1; // and enters the inventory
    }

    if (c === "D" && !opened.has(id)) {
        opened.add(id); // the door is now open
        return keys - 1; // and the key is spent
    }

    return keys;
}

// Replays a finished path to report the keys left in the inventory.
function keysAfterPath(map, path) {
    const taken = new Set();
    const opened = new Set();
    let keys = 0;

    for (const [x, y] of path) {
        keys = stepInventory(map, keys, taken, opened, x, y);
    }

    return keys;
}

// Recursive BFS: processes nodes level by level (breadth-first order),
// using recursion to work through the frontier queue. Each queue entry carries
// its own inventory state, so doors are only crossed by routes that can pay.
// Every expansion is appended to `trace`, which drives the animation.
function bfsRecursive(map, goal, queue, visited, trace) {
    if (queue.length === 0) return null;

    const [cx, cy, keys, taken, opened] = queue.shift();
    trace.push([cx, cy]);

    if (cx === goal.x && cy === goal.y) {
        return [cx, cy]; // parent pointer was already set when it was queued
    }

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;

        if (!canStep(map, keys, opened, nx, ny)) continue; // wall, locked door, out of bounds

        const key = `${nx},${ny}`;
        if (visited[key] !== undefined) continue; // not visited yet (start stores null)

        // Each child gets its own copy of the inventory state.
        const childTaken = new Set(taken);
        const childOpened = new Set(opened);
        const nextKeys = stepInventory(map, keys, childTaken, childOpened, nx, ny);

        visited[key] = [cx, cy]; // record parent so we can backtrack
        queue.push([nx, ny, nextKeys, childTaken, childOpened]);
    }

    return bfsRecursive(map, goal, queue, visited, trace);
}

function bfs(map, trace = []) {
    const start = findChar(map, "S");
    const goal = findChar(map, "X");
    if (!start || !goal) return null;

    const visited = {};
    visited[`${start.x},${start.y}`] = null; // start has no parent
    const queue = [[start.x, start.y, 0, new Set(), new Set()]];

    const found = bfsRecursive(map, goal, queue, visited, trace);
    if (!found) return null;

    // Backtrack from goal to start using parent pointers.
    const path = [];
    let cur = found;
    while (cur) {
        path.push(cur);
        cur = visited[`${cur[0]},${cur[1]}`];
    }
    return path.reverse(); // start -> goal
}

// Recursive DFS: explores as deep as possible along one path,
// backtracking when it hits a dead end, until the goal is found.
// Keys picked up (and doors opened) along the way are kept when backtracking,
// just like a player who walks back out of a dead end.
function dfsRecursive(map, x, y, goal, visited, path, keys, taken, opened, trace) {
    // Out of bounds or wall -> dead end
    if (x < 0 || y < 0 || x >= map[0].length || y >= map.length) return false;
    if (map[y][x] === "#") return false;

    const key = `${x},${y}`;
    if (visited[key]) return false; // already been here
    visited[key] = true;

    path.push([x, y]); // take this step
    trace.push([x, y]); // and remember the order for the animation

    if (x === goal.x && y === goal.y) return true; // found the goal

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (visited[`${nx},${ny}`]) continue; // already been here
        if (!canStep(map, keys, opened, nx, ny)) continue; // wall or locked door

        const nextKeys = stepInventory(map, keys, taken, opened, nx, ny);
        if (dfsRecursive(map, nx, ny, goal, visited, path, nextKeys, taken, opened, trace)) {
            return true; // found it down this branch
        }
    }

    path.pop(); // dead end -> backtrack
    return false;
}

function dfs(map, trace = []) {
    const start = findChar(map, "S");
    const goal = findChar(map, "X");
    if (!start || !goal) return null;

    const visited = {};
    const path = [];
    const taken = new Set();
    const opened = new Set();

    const found = dfsRecursive(map, start.x, start.y, goal, visited, path, 0, taken, opened, trace);
    return found ? path : null;
}

// Recursive random walk: one random step per recursive call. There is no
// backtracking -- each call wanders into a random neighbour and recurses,
// succeeding only if it stumbles onto the exit before running out of steps.
// `keys` is the current inventory, `taken` the keys already picked up and
// `opened` the doors already opened.
function randomWalkRecursive(map, goal, x, y, prev, path, stepsLeft, keys, taken, opened, trace) {
    if (x === goal.x && y === goal.y) return true; // landed on the exit
    if (stepsLeft <= 0) return false; // gave up

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    // Collect the neighbouring cells we are allowed to walk onto.
    let options = [];
    for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (!canStep(map, keys, opened, nx, ny)) continue; // wall or locked door
        options.push([nx, ny]);
    }

    // Don't immediately bounce back where we came from (unless stuck).
    if (options.length > 1 && prev) {
        const back = options.filter(([nx, ny]) => nx === prev[0] && ny === prev[1]);
        if (back.length) options = options.filter(([nx, ny]) => !(nx === prev[0] && ny === prev[1]));
    }

    if (options.length === 0) return false; // boxed in

    const [nx, ny] = options[Math.floor(Math.random() * options.length)];
    const nextKeys = stepInventory(map, keys, taken, opened, nx, ny);
    path.push([nx, ny]);
    trace.push([nx, ny]);

    return randomWalkRecursive(map, goal, nx, ny, [x, y], path, stepsLeft - 1, nextKeys, taken, opened, trace);
}

// Random walk: takes purely random steps from the start. No search, no
// backtracking -- it just stumbles around until it happens to land on the
// exit, or runs out of steps and gives up (returns null).
// NOTE: recursion depth equals the number of steps taken, so the budget is
// kept modest and a stack overflow is caught and treated as "gave up".
function randomWalk(map, trace = [], maxSteps) {
    const start = findChar(map, "S");
    const goal = findChar(map, "X");
    if (!start || !goal) return null;

    const limit = maxSteps || map.length * map[0].length * 10;
    const path = [[start.x, start.y]];
    trace.push([start.x, start.y]);

    try {
        const found = randomWalkRecursive(map, goal, start.x, start.y, null, path, limit, 0, new Set(), new Set(), trace);
        return found ? path : null;
    } catch (e) {
        return null; // walked too deep for the JS stack
    }
}

function generateMap(){
    var width = 20;
    var height = 20;

    var map = newMap(width, height, " ");

    for(let y = 0; y < map.length; y++){
        for(let x = 0; x < map.length; x++){
            const r = Math.random();
            map[y][x] = r < 0.1 ? 'D' : r < 0.2 ? 'K' : r < 0.4 ? '#' : ' ';
        }
    }

    map[0][0] = 'S';
    map[height - 1][width - 1] = 'X';

    return map;
}

function main(){
    const button = document.getElementById("generate");
    const pathButton = document.getElementById("solve");
    const dfsButton = document.getElementById("solve-dfs");
    const randomButton = document.getElementById("solve-random");
    const keysLabel = document.getElementById("keys");

    let currentMap = null;
    let animTimer = null; // running animation, if any

    // Show how many keys the inventory holds after a walk.
    function showKeys(keys) {
        keysLabel.textContent = `Keys: ${keys}`;
    }

    function stopAnimation() {
        if (animTimer !== null) {
            clearInterval(animTimer);
            animTimer = null;
        }
    }

    // Plays the search back: `trace` is the order in which cells were visited,
    // `path` (may be null) is the answer the search ended up with.
    function animateSearch(map, trace, path, failMessage) {
        stopAnimation();

        const keys = path ? keysAfterPath(map, path) : 0;
        const frames = 120; // aim for a ~2.4s animation whatever the trace size
        const perFrame = Math.max(1, Math.ceil(trace.length / frames));
        const shown = [];
        let i = 0;

        showKeys(0); // inventory is empty until the walk is complete
        render(map, null, shown);

        if (trace.length === 0) {
            if (!path) console.log(failMessage);
            return;
        }

        animTimer = setInterval(() => {
            for (let n = 0; n < perFrame && i < trace.length; n++) {
                shown.push(trace[i++]);
            }

            if (i < trace.length) {
                render(map, null, shown); // still searching
                return;
            }

            // Search over: reveal the path it found.
            stopAnimation();
            render(map, path);
            showKeys(keys);
            if (!path) console.log(failMessage);
        }, 20);
    }

    function search(find, failMessage) {
        if (!currentMap) return;
        const trace = [];
        const path = find(currentMap, trace);
        animateSearch(currentMap, trace, path, failMessage);
    }

    button.addEventListener("click", () => {
        stopAnimation();
        currentMap = generateMap();
        render(currentMap);
        showKeys(0); // fresh map, empty inventory
    });

    pathButton.addEventListener("click", () => {
        search(bfs, "No path found (BFS) - maybe no key for a door.");
    });

    dfsButton.addEventListener("click", () => {
        search(dfs, "No path found (DFS) - maybe no key for a door.");
    });

    randomButton.addEventListener("click", () => {
        search(randomWalk, "Random walk gave up before reaching the exit.");
    });
}

document.addEventListener("DOMContentLoaded", main);