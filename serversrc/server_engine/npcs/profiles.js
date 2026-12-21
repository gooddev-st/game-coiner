/**
 * Профили мобов (этап 21): сила типа при одном уровне.
 * hpX - множитель к базовому здоровью уровня, hit - урон одного удара на 1 уровне,
 * rate - атак в секунду, distance - дистанция атаки, speed - скорость движения.
 */
const PROFILES = {
    gob: {hpX: 1.00, hit: 30, rate: 2.0, distance: 50, speed: 100},
    koil: {hpX: 0.90, hit: 30, rate: 2.0, distance: 50, speed: 115},
    kroko: {hpX: 1.35, hit: 45, rate: 1.0, distance: 50, speed: 90},
    juk: {hpX: 1.15, hit: 27, rate: 2.0, distance: 50, speed: 100},
    skeleton: {hpX: 0.95, hit: 27, rate: 2.0, distance: 50, speed: 100},
    gunner: {hpX: 0.80, hit: 25.5, rate: 2.0, distance: 100, speed: 100},
    mag: {hpX: 0.75, hit: 39, rate: 1.0, distance: 250, speed: 100},
    ork: {hpX: 1.25, hit: 34.5, rate: 1.6, distance: 50, speed: 105},
    pirat: {hpX: 1.00, hit: 30, rate: 2.0, distance: 50, speed: 105},
    elf: {hpX: 0.85, hit: 34.5, rate: 2.0, distance: 50, speed: 110},
    darka: {hpX: 0.90, hit: 30, rate: 1.5, distance: 100, speed: 105},
    // Рядовой мертвец (пещеры, finish): в комнатах dead встречается только элитой (health задается в rooms.js)
    dead: {hpX: 1.20, hit: 36, rate: 1.0, distance: 50, speed: 50},
};

const DEFAULT = PROFILES.gob;


function get(family) {
    return PROFILES[family] || DEFAULT;
}


// increment оружия: 100 / increment = секунд между ударами, поэтому increment = rate * 100
function increment(profile) {
    return profile.rate * 100;
}


function baseHealth(profile) {
    return Math.round(100 * profile.hpX);
}


module.exports = {get, increment, baseHealth, all: PROFILES};
