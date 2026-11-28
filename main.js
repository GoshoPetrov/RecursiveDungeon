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

function render(map) {
    const container = document.getElementById("map");
    container.replaceChildren();

    container.style.gridTemplateColumns = `repeat(${map[0].length}, 24px)`;

    for (let y = 0; y < map.length; y++) {
        for (let x = 0; x < map[y].length; x++) {
            const c = map[y][x];
            const cell = document.createElement("div");
            cell.className = "cell";

            if (c === "#") cell.classList.add("wall");
            else if (c === "S") cell.classList.add("start");
            else if (c === "X") cell.classList.add("exit");

            cell.textContent = c === "#" ? "" : c;
            container.appendChild(cell);
        }
    }
}

function generateMap(){
    var width = 20;
    var height = 20;

    var map = newMap(width, height, " ");

    for(let y = 0; y < map.length; y++){
        for(let x = 0; x < map.length; x++){
            map[y][x] = Math.random() > 0.8 ? '#' : ' ';
        }
    }

    map[0][0] = 'S';
    map[height - 1][width - 1] = 'X';

    return map;
}

function main(){
    const button = document.getElementById("generate");
    button.addEventListener("click", () => print(generateMap()));
}

document.addEventListener("DOMContentLoaded", main);