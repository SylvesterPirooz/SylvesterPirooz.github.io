// map.js: an OpenStreetMap map from Leaflet, with a Three.js layer drawn
// over it. L comes from leaflet.js, which map.html loads before this file.

import * as THREE from "three";

// The map: where it opens, and how close in. Leaflet takes latitude first.
const START = [49.2760, -123.1990];   // Jericho Beach, Vancouver
const START_ZOOM = 13;

const map = L.map("map").setView(START, START_ZOOM);

// The credit line is a condition of using OpenStreetMap's data and tiles.
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; <a href=\"https://www.openstreetmap.org/" +
        "copyright\">OpenStreetMap</a> contributors",
}).addTo(map);

// The places, as [latitude, longitude]: where each boat floats, and where
// the form's Fly button goes.
// The form comes before the 3D layer on purpose: if a browser cannot draw
// 3D (WebGL turned off), the 3D code stops with an error, and the form must
// already be wired up by then, or the page would reload.
const VIEWS = {
    jericho: START,
    fulford: [48.7689, -123.4530],     // head of Fulford Harbour, by the ferry, Salt Spring Island
    granville: [49.2751, -123.1350],   // 1000 Beach Marina, False Creek
};

const form = document.querySelector("#controls");

// The browser runs this only after its own checks pass (required, min,
// max, step on the zoom box).
form.addEventListener("submit", (event) => {
    event.preventDefault();   // the page handles the form; nothing is sent
    const place = document.querySelector("#place").value;
    // An input's value is always text, so Number turns it into a number.
    const zoom = Number(document.querySelector("#zoom").value);
    map.flyTo(VIEWS[place], zoom);
});

// The 3D layer. alpha: true makes the canvas see-through wherever
// nothing is drawn, so the map shows underneath.
const canvas = document.querySelector("#scene");
const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    alpha: true,
    antialias: true,
});
renderer.setPixelRatio(window.devicePixelRatio);

const scene = new THREE.Scene();

// An orthographic camera has no perspective: fit() sizes it so that one
// Three.js unit is one pixel on screen, with (0, 0) at the canvas's centre.
// That makes it easy to float a boat on a pixel the map gives us.
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000);
camera.position.z = 500;

// The sailboat: a box for the hull, a thin cylinder for the mast and a
// three-sided cone for the sail, sized in pixels (about 42 tall at zoom
// 15). Each part has its own material, in the palette from style.css.
const hullMaterial = new THREE.MeshStandardMaterial({
    color: "#a53d0c",    // --link, rust
    roughness: 0.6,
});
const mastMaterial = new THREE.MeshStandardMaterial({
    color: "#0f4c5c",    // --primary, teal
    roughness: 0.4,
});
const sailMaterial = new THREE.MeshStandardMaterial({
    color: "#f7f4ee",    // --bg, cream
    roughness: 0.8,
});

function makeBoat(place) {
    // The hull's centre is at 0, so the boat floats on its place. It is 8
    // tall, so its deck is at 4.
    const hull = new THREE.Mesh(new THREE.BoxGeometry(38, 8, 14), hullMaterial);

    // The mast is 38 tall; half that above the deck stands it on the deck.
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 38, 16), mastMaterial);
    mast.position.y = 4 + 19;

    // A cone with only 3 sides is a pyramid with a triangle base: a sail.
    // It sits on the deck, a little to one side of the mast.
    const sail = new THREE.Mesh(new THREE.ConeGeometry(11, 32, 3), sailMaterial);
    sail.position.set(7, 4 + 16, 0);

    // The inner group turns; the outer one is placed, sized, tilted and
    // rocked.
    const spinner = new THREE.Group();
    spinner.add(hull);
    spinner.add(mast);
    spinner.add(sail);

    const boat = new THREE.Group();
    boat.add(spinner);
    boat.rotation.x = 0.35;      // tipped toward us, so the deck shows
    boat.userData.place = place; // the [latitude, longitude] it floats on
    boat.userData.spinner = spinner;
    scene.add(boat);
    return boat;
}

// One boat for each place in the form, so the boats and Fly always agree.
const boats = Object.values(VIEWS).map(makeBoat);

// Right-click to place or remove a boat. The canvas lets clicks through
// to the map, so the map hears every right-click, and Leaflet stops the
// browser's own menu from opening because we listen for it.

// Is there a boat under this pixel? Each boat sits on its spot and reaches
// up about 45 pixels at zoom 15, so its box scales with the zoom too.
function boatAt(point) {
    const size = Math.pow(1.25, map.getZoom() - 15);
    return boats.find((boat) => {
        const spot = map.latLngToContainerPoint(boat.userData.place);
        const across = Math.abs(point.x - spot.x);
        const up = spot.y - point.y;
        return across < 20 * size && up > -8 * size && up < 45 * size;
    });
}

map.on("contextmenu", (event) => {
    const boat = boatAt(event.containerPoint);

    // The menu is one button inside a small Leaflet popup.
    const button = document.createElement("button");
    button.type = "button";
    button.className = "boat-menu-button";

    if (boat) {
        button.textContent = "Remove this boat";
        button.addEventListener("click", () => {
            scene.remove(boat);
            boats.splice(boats.indexOf(boat), 1);
            map.closePopup();
        });
    } else {
        button.textContent = "Place a boat here";
        button.addEventListener("click", () => {
            const place = [event.latlng.lat, event.latlng.lng];
            boats.push(makeBoat(place));
            map.closePopup();
        });
    }

    L.popup().setLatLng(event.latlng).setContent(button).openOn(map);
    button.focus();   // so Enter works straight away from the keyboard
});

scene.add(new THREE.AmbientLight("#ffffff", 1.2));
const sun = new THREE.DirectionalLight("#ffffff", 2.5);
sun.position.set(3, 6, 5);
scene.add(sun);

// The canvas is drawn at its size on the page; this runs again whenever
// the window changes size, so one unit stays one pixel.
let width = 0;
let height = 0;
function fit() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    renderer.setSize(width, height, false);
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
}
fit();
window.addEventListener("resize", fit);

// A visitor who asked the system for less motion gets still boats. They
// still follow the map, because that is position, not decoration.
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Leaflet zooms two ways. Fly moves the map frame by frame, so the boats
// follow it already. The + and - keys, the zoom buttons and the mouse
// wheel instead jump the map to the new zoom at once, then stretch the old
// picture over 0.25 s with CSS to catch up. Without help the boats would
// jump straight to their new spot while the map is still stretching.
// zoomanim fires just before that jump, so we note where the map was, and
// glide each boat from its old spot to its new one over the same 0.25 s.
const GLIDE_TIME = 250;   // milliseconds, the same as Leaflet's stretch
let glide = null;
map.on("zoomanim", () => {
    // start stays null until the stretch really begins, a frame or two later.
    glide = {
        noted: performance.now(),
        start: null,
        zoom: map.getZoom(),
        center: map.getCenter(),
    };
});
// The browser fires transitionstart when a CSS animation begins, so the
// boats start gliding at the same moment as the map's stretch.
map.getContainer().addEventListener("transitionstart", () => {
    if (glide && glide.start === null) {
        glide.start = performance.now();
    }
});
map.on("zoomend", () => {
    glide = null;
});

// Where a place was on screen, in pixels, before the zoom started.
function pointBeforeGlide(place) {
    const middle = map.getSize().divideBy(2);
    return map.project(place, glide.zoom)
        .subtract(map.project(glide.center, glide.zoom))
        .add(middle);
}

renderer.setAnimationLoop(() => {
    // Each zoom level makes the boats 25% bigger: small zoomed out, easy to
    // see at the form's zoom of 15 and above.
    let size = Math.pow(1.25, map.getZoom() - 15);
    // Math.sin swings smoothly between -1 and 1 as time passes: a bob of
    // up to 3 pixels.
    const bob = still ? 0 : Math.sin(Date.now() * 0.003) * 3;
    // The same idea, slower, rocks the boats side to side.
    const rock = still ? 0 : Math.sin(Date.now() * 0.0015) * 0.08;

    // During a stretch, how far along it is: 0 at the start, 1 at the end,
    // fast at first and slowing down, like Leaflet's own animation.
    let k = 1;
    if (glide) {
        // A safety net: if transitionstart never comes, start after 50 ms.
        if (glide.start === null && performance.now() - glide.noted > 50) {
            glide.start = performance.now();
        }
        // Before the stretch begins, t is 0, so the boats wait at the start.
        const t = glide.start === null ? 0
            : Math.min((performance.now() - glide.start) / GLIDE_TIME, 1);
        k = 1 - Math.pow(1 - t, 3);
        // map.getZoom() is already the new zoom; start from the old size.
        const startSize = Math.pow(1.25, glide.zoom - 15);
        size = startSize + (size - startSize) * k;
    }

    for (const boat of boats) {
        // Where the boat's place is on the map, in pixels from the top-left.
        let point = map.latLngToContainerPoint(boat.userData.place);
        if (glide) {
            // Part of the way from where it was to where it is now.
            const start = pointBeforeGlide(boat.userData.place);
            point = start.add(point.subtract(start).multiplyBy(k));
        }
        // Three.js counts from the centre with y going up, so convert.
        boat.position.set(point.x - width / 2, height / 2 - point.y + bob, 0);
        boat.scale.setScalar(size);
        boat.rotation.z = rock;
        if (!still) {
            boat.userData.spinner.rotation.y += 0.01;
        }
    }
    renderer.render(scene, camera);
});

// AI disclosure: the map, tile layer and Three.js renderer setup come from the course's Example A. Claude (Anthropic) wrote the Fly to form handler, the sailboats, the pixel-sized camera that keeps each boat on its place with latLngToContainerPoint, the zoom-based sizing, the glide that keeps the boats in step with Leaflet's zoom animation, and the right-click menu that places and removes boats.
