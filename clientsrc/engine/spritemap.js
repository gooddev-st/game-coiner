/**
 * Карта спрайта для LPC
 */
const spriteMap = {
    "states": {
        "default": {
            "north": [
                {"name": "sprite61", "x": 0, "y": 512, "width": 64, "height": 64},
            ],
            "west": [
                {"name": "sprite70", "x": 0, "y": 576, "width": 64, "height": 64},
            ],
            "south": [
                {"name": "sprite79", "x": 0, "y": 640, "width": 64, "height": 64},
            ],
            "east": [
                {"name": "sprite88", "x": 0, "y": 704, "width": 64, "height": 64},
            ]
        },
        "spellcast": {
            "north": [
                {"name": "sprite1", "x": 0, "y": 0, "width": 64, "height": 64},
                {"name": "sprite2", "x": 64, "y": 0, "width": 64, "height": 64},
                {"name": "sprite3", "x": 128, "y": 0, "width": 64, "height": 64},
                {"name": "sprite4", "x": 192, "y": 0, "width": 64, "height": 64},
                {"name": "sprite5", "x": 256, "y": 0, "width": 64, "height": 64},
                {"name": "sprite6", "x": 320, "y": 0, "width": 64, "height": 64},
                {"name": "sprite7", "x": 384, "y": 0, "width": 64, "height": 64},
            ],
            "west": [
                {"name": "sprite8", "x": 0, "y": 64, "width": 64, "height": 64},
                {"name": "sprite9", "x": 64, "y": 64, "width": 64, "height": 64},
                {"name": "sprite10", "x": 128, "y": 64, "width": 64, "height": 64},
                {"name": "sprite11", "x": 192, "y": 64, "width": 64, "height": 64},
                {"name": "sprite12", "x": 256, "y": 64, "width": 64, "height": 64},
                {"name": "sprite13", "x": 320, "y": 64, "width": 64, "height": 64},
                {"name": "sprite14", "x": 384, "y": 64, "width": 64, "height": 64},
            ],
            "south": [
                {"name": "sprite15", "x": 0, "y": 128, "width": 64, "height": 64},
                {"name": "sprite16", "x": 64, "y": 128, "width": 64, "height": 64},
                {"name": "sprite17", "x": 128, "y": 128, "width": 64, "height": 64},
                {"name": "sprite18", "x": 192, "y": 128, "width": 64, "height": 64},
                {"name": "sprite19", "x": 256, "y": 128, "width": 64, "height": 64},
                {"name": "sprite20", "x": 320, "y": 128, "width": 64, "height": 64},
                {"name": "sprite21", "x": 384, "y": 128, "width": 64, "height": 64},
            ],
            "east": [
                {"name": "sprite22", "x": 0, "y": 192, "width": 64, "height": 64},
                {"name": "sprite23", "x": 64, "y": 192, "width": 64, "height": 64},
                {"name": "sprite24", "x": 128, "y": 192, "width": 64, "height": 64},
                {"name": "sprite25", "x": 192, "y": 192, "width": 64, "height": 64},
                {"name": "sprite26", "x": 256, "y": 192, "width": 64, "height": 64},
                {"name": "sprite27", "x": 320, "y": 192, "width": 64, "height": 64},
                {"name": "sprite28", "x": 384, "y": 192, "width": 64, "height": 64},
            ]
        },
        "thrust": {
            "north": [
                {"name": "sprite29", "x": 0, "y": 256, "width": 64, "height": 64},
                {"name": "sprite30", "x": 64, "y": 256, "width": 64, "height": 64},
                {"name": "sprite31", "x": 128, "y": 256, "width": 64, "height": 64},
                {"name": "sprite32", "x": 192, "y": 256, "width": 64, "height": 64},
                {"name": "sprite33", "x": 256, "y": 256, "width": 64, "height": 64},
                {"name": "sprite34", "x": 320, "y": 256, "width": 64, "height": 64},
                {"name": "sprite35", "x": 384, "y": 256, "width": 64, "height": 64},
                {"name": "sprite36", "x": 448, "y": 256, "width": 64, "height": 64},
            ],
            "west": [
                {"name": "sprite37", "x": 0, "y": 320, "width": 64, "height": 64},
                {"name": "sprite38", "x": 64, "y": 320, "width": 64, "height": 64},
                {"name": "sprite39", "x": 128, "y": 320, "width": 64, "height": 64},
                {"name": "sprite40", "x": 192, "y": 320, "width": 64, "height": 64},
                {"name": "sprite41", "x": 256, "y": 320, "width": 64, "height": 64},
                {"name": "sprite42", "x": 320, "y": 320, "width": 64, "height": 64},
                {"name": "sprite43", "x": 384, "y": 320, "width": 64, "height": 64},
                {"name": "sprite44", "x": 448, "y": 320, "width": 64, "height": 64},
            ],
            "south": [
                {"name": "sprite45", "x": 0, "y": 384, "width": 64, "height": 64},
                {"name": "sprite46", "x": 64, "y": 384, "width": 64, "height": 64},
                {"name": "sprite47", "x": 128, "y": 384, "width": 64, "height": 64},
                {"name": "sprite48", "x": 192, "y": 384, "width": 64, "height": 64},
                {"name": "sprite49", "x": 256, "y": 384, "width": 64, "height": 64},
                {"name": "sprite50", "x": 320, "y": 384, "width": 64, "height": 64},
                {"name": "sprite51", "x": 384, "y": 384, "width": 64, "height": 64},
                {"name": "sprite52", "x": 448, "y": 384, "width": 64, "height": 64},
            ],
            "east": [
                {"name": "sprite53", "x": 0, "y": 448, "width": 64, "height": 64},
                {"name": "sprite54", "x": 64, "y": 448, "width": 64, "height": 64},
                {"name": "sprite55", "x": 128, "y": 448, "width": 64, "height": 64},
                {"name": "sprite56", "x": 192, "y": 448, "width": 64, "height": 64},
                {"name": "sprite57", "x": 256, "y": 448, "width": 64, "height": 64},
                {"name": "sprite58", "x": 320, "y": 448, "width": 64, "height": 64},
                {"name": "sprite59", "x": 384, "y": 448, "width": 64, "height": 64},
                {"name": "sprite60", "x": 448, "y": 448, "width": 64, "height": 64},
            ]
        },
        "run": {
            "north": [
                {"name": "sprite61", "x": 0, "y": 512, "width": 64, "height": 64},
                {"name": "sprite62", "x": 64, "y": 512, "width": 64, "height": 64},
                {"name": "sprite63", "x": 128, "y": 512, "width": 64, "height": 64},
                {"name": "sprite64", "x": 192, "y": 512, "width": 64, "height": 64},
                {"name": "sprite65", "x": 256, "y": 512, "width": 64, "height": 64},
                {"name": "sprite66", "x": 320, "y": 512, "width": 64, "height": 64},
                {"name": "sprite67", "x": 384, "y": 512, "width": 64, "height": 64},
                {"name": "sprite68", "x": 448, "y": 512, "width": 64, "height": 64},
                {"name": "sprite69", "x": 512, "y": 512, "width": 64, "height": 64},
            ],
            "west": [
                {"name": "sprite70", "x": 0, "y": 576, "width": 64, "height": 64},
                {"name": "sprite71", "x": 64, "y": 576, "width": 64, "height": 64},
                {"name": "sprite72", "x": 128, "y": 576, "width": 64, "height": 64},
                {"name": "sprite73", "x": 192, "y": 576, "width": 64, "height": 64},
                {"name": "sprite74", "x": 256, "y": 576, "width": 64, "height": 64},
                {"name": "sprite75", "x": 320, "y": 576, "width": 64, "height": 64},
                {"name": "sprite76", "x": 384, "y": 576, "width": 64, "height": 64},
                {"name": "sprite77", "x": 448, "y": 576, "width": 64, "height": 64},
                {"name": "sprite78", "x": 512, "y": 576, "width": 64, "height": 64},
            ],
            "south": [
                {"name": "sprite79", "x": 0, "y": 640, "width": 64, "height": 64},
                {"name": "sprite80", "x": 64, "y": 640, "width": 64, "height": 64},
                {"name": "sprite81", "x": 128, "y": 640, "width": 64, "height": 64},
                {"name": "sprite82", "x": 192, "y": 640, "width": 64, "height": 64},
                {"name": "sprite83", "x": 256, "y": 640, "width": 64, "height": 64},
                {"name": "sprite84", "x": 320, "y": 640, "width": 64, "height": 64},
                {"name": "sprite85", "x": 384, "y": 640, "width": 64, "height": 64},
                {"name": "sprite86", "x": 448, "y": 640, "width": 64, "height": 64},
                {"name": "sprite87", "x": 512, "y": 640, "width": 64, "height": 64},
            ],
            "east": [
                {"name": "sprite88", "x": 0, "y": 704, "width": 64, "height": 64},
                {"name": "sprite89", "x": 64, "y": 704, "width": 64, "height": 64},
                {"name": "sprite90", "x": 128, "y": 704, "width": 64, "height": 64},
                {"name": "sprite91", "x": 192, "y": 704, "width": 64, "height": 64},
                {"name": "sprite92", "x": 256, "y": 704, "width": 64, "height": 64},
                {"name": "sprite93", "x": 320, "y": 704, "width": 64, "height": 64},
                {"name": "sprite94", "x": 384, "y": 704, "width": 64, "height": 64},
                {"name": "sprite95", "x": 448, "y": 704, "width": 64, "height": 64},
                {"name": "sprite96", "x": 512, "y": 704, "width": 64, "height": 64},
            ]
        },
        "slash": {
            "north": [
                {"name": "sprite97", "x": 0, "y": 768, "width": 64, "height": 64},
                {"name": "sprite98", "x": 64, "y": 768, "width": 64, "height": 64},
                {"name": "sprite99", "x": 128, "y": 768, "width": 64, "height": 64},
                {"name": "sprite100", "x": 192, "y": 768, "width": 64, "height": 64},
                {"name": "sprite101", "x": 256, "y": 768, "width": 64, "height": 64},
                {"name": "sprite102", "x": 320, "y": 768, "width": 64, "height": 64},
            ],
            "west": [
                {"name": "sprite103", "x": 0, "y": 832, "width": 64, "height": 64},
                {"name": "sprite104", "x": 64, "y": 832, "width": 64, "height": 64},
                {"name": "sprite105", "x": 128, "y": 832, "width": 64, "height": 64},
                {"name": "sprite106", "x": 192, "y": 832, "width": 64, "height": 64},
                {"name": "sprite107", "x": 256, "y": 832, "width": 64, "height": 64},
                {"name": "sprite108", "x": 320, "y": 832, "width": 64, "height": 64},
            ],
            "south": [
                {"name": "sprite109", "x": 0, "y": 896, "width": 64, "height": 64},
                {"name": "sprite110", "x": 64, "y": 896, "width": 64, "height": 64},
                {"name": "sprite111", "x": 128, "y": 896, "width": 64, "height": 64},
                {"name": "sprite112", "x": 192, "y": 896, "width": 64, "height": 64},
                {"name": "sprite113", "x": 256, "y": 896, "width": 64, "height": 64},
                {"name": "sprite114", "x": 320, "y": 896, "width": 64, "height": 64},
            ],
            "east": [
                {"name": "sprite115", "x": 0, "y": 960, "width": 64, "height": 64},
                {"name": "sprite116", "x": 64, "y": 960, "width": 64, "height": 64},
                {"name": "sprite117", "x": 128, "y": 960, "width": 64, "height": 64},
                {"name": "sprite118", "x": 192, "y": 960, "width": 64, "height": 64},
                {"name": "sprite119", "x": 256, "y": 960, "width": 64, "height": 64},
                {"name": "sprite120", "x": 320, "y": 960, "width": 64, "height": 64},
            ]
        },
        "shoot": {
            "north": [
                {"name": "sprite121", "x": 0, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite122", "x": 64, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite123", "x": 128, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite124", "x": 192, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite125", "x": 256, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite126", "x": 320, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite127", "x": 384, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite128", "x": 448, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite129", "x": 512, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite130", "x": 576, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite131", "x": 640, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite132", "x": 704, "y": 1024, "width": 64, "height": 64},
                {"name": "sprite133", "x": 768, "y": 1024, "width": 64, "height": 64},
            ],
            "west": [
                {"name": "sprite134", "x": 0, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite135", "x": 64, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite136", "x": 128, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite137", "x": 192, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite138", "x": 256, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite139", "x": 320, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite140", "x": 384, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite141", "x": 448, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite142", "x": 512, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite143", "x": 576, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite144", "x": 640, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite145", "x": 704, "y": 1088, "width": 64, "height": 64},
                {"name": "sprite146", "x": 768, "y": 1088, "width": 64, "height": 64},
            ],
            "south": [
                {"name": "sprite147", "x": 0, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite148", "x": 64, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite149", "x": 128, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite150", "x": 192, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite151", "x": 256, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite152", "x": 320, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite153", "x": 384, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite154", "x": 448, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite155", "x": 512, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite156", "x": 576, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite157", "x": 640, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite158", "x": 704, "y": 1152, "width": 64, "height": 64},
                {"name": "sprite159", "x": 768, "y": 1152, "width": 64, "height": 64},
            ],
            "east": [
                {"name": "sprite160", "x": 0, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite161", "x": 64, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite162", "x": 128, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite163", "x": 192, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite164", "x": 256, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite165", "x": 320, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite166", "x": 384, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite167", "x": 448, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite168", "x": 512, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite169", "x": 576, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite170", "x": 640, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite171", "x": 704, "y": 1216, "width": 64, "height": 64},
                {"name": "sprite172", "x": 768, "y": 1216, "width": 64, "height": 64},
            ]
        },
        "hurt": {
            "south": [
                {"name": "sprite173", "x": 0, "y": 1280, "width": 64, "height": 64},
                {"name": "sprite174", "x": 64, "y": 1280, "width": 64, "height": 64},
                {"name": "sprite175", "x": 128, "y": 1280, "width": 64, "height": 64},
                {"name": "sprite176", "x": 192, "y": 1280, "width": 64, "height": 64},
                {"name": "sprite177", "x": 256, "y": 1280, "width": 64, "height": 64},
                {"name": "sprite178", "x": 320, "y": 1280, "width": 64, "height": 64}
            ]
        }
    }
};


// Лечение: начало каста до кадра с вытянутой к цели рукой; на последнем кадре юнит замирает (unit.js, HOLD_STATES)
const HEAL_FRAMES = 5;
spriteMap.states.heal = {};
for (const direction in spriteMap.states.spellcast) {
    spriteMap.states.heal[direction] = spriteMap.states.spellcast[direction].slice(0, HEAL_FRAMES);
}

export default spriteMap;
