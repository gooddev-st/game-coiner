import characters from "../../characters";
import {RARITY_COLORS} from "./ui/inventory";

// Вещь на земле (character_id 'item_<редкость>'): мешок со свечением цвета редкости
// Трофей на земле (character_id 'trophy-<вид>'): картинка из static/i/items
const ITEM_PREFIX = 'item_',
    TROPHY_PREFIX = 'trophy-';

function isTrophy(character_id) {
    return String(character_id).startsWith(TROPHY_PREFIX);
}

function trophyImage(character_id) {
    const image = new Image();
    image.src = 'i/items/' + character_id + '.png';
    return image;
}

function lootCharacter(character_id) {
    if (String(character_id).startsWith(ITEM_PREFIX)) return characters.get('sack');
    return characters.get(character_id) || characters.get('coin_gold');
}

function lootGlow(character_id) {
    return String(character_id).startsWith(ITEM_PREFIX) ? RARITY_COLORS[character_id.slice(ITEM_PREFIX.length)] || null : null;
}

/**
 * @class Loot
 */
export default class {
    constructor(room_id, x, y, character_id, ID, width, height){
        this.ID = ID;
        this.room_id = room_id;
        this.x = x;
        this.y = y;

        this.width = width;
        this.height = height;

        this.character_id = character_id;
        this.character = lootCharacter(character_id);
        this.image = isTrophy(character_id) ? trophyImage(character_id) : null;
        this.glow = lootGlow(character_id);

        this.state = 'default';

        this.animateSpeed = this.character.sprite.speed;
        if(!this.animateSpeed) this.animateSpeed = 14;

        this.faza = 0;
        this.currentSpriteNum = 0;
    }

    set(room_id, x, y, character_id, ID){
        this.ID = ID;
        this.room_id = room_id;
        this.x = x;
        this.y = y;
        this.character_id = character_id;
        this.character = lootCharacter(character_id);
        this.image = isTrophy(character_id) ? trophyImage(character_id) : null;
        this.glow = lootGlow(character_id);
    }

    draw(camera){
        if(!this.character) return false;

        if(!this.character.sprite.states[this.state]){
            this.state = 'default'
        }
        if(!this.character.sprite.states[this.state]){
            return false;
        }

        let x = this.x - camera.x,
            y = this.y - camera.y;


        // не рисуем вне камеры
        let xdiff = (this.width - this.character.width)/2;//выступ чарактера за объект
        if(
            x < - this.character.width  - xdiff||
            y < 0 ||
            x > camera.width + xdiff ||
            y > camera.height + this.character.height
        ) {
            return true;
        }


        if (this.glow) this.drawGlow(camera, x, y);

        this.drawCharacter(camera, x, y);

        if(camera.isShowCollision) {
            // Рисуем пятно коллизий
            this.drawBox(camera, x, y);
        }
    }


    drawCharacter(camera, x, y){
        if (this.image) {
            if (this.image.complete && this.image.naturalWidth) {
                const size = Math.max(this.width, this.height);
                camera.context.drawImage(this.image, x + (this.width - size) / 2, y - size, size, size);
            }
            return;
        }
        x = x - (this.character.width-this.width)/2;
        y = y - this.character.height;
        this.character.draw(camera.context, x, y, this.state, null, this.currentSpriteNum, this.width, this.height);
    }


    /**
     * Свечение и кольцо под вещью цветом редкости; свечение мягко "дышит"
     */
    drawGlow(camera, x, y){
        const context = camera.context,
            cx = x + this.width / 2,
            cy = y - 4,
            radius = 26,
            pulse = 0.75 + 0.25 * Math.sin(performance.now() / 300);

        context.save();
        context.translate(cx, cy);
        context.scale(1, 0.45);

        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius);
        gradient.addColorStop(0, this.glow);
        gradient.addColorStop(1, this.glow + '00');

        context.globalAlpha = 0.85 * pulse;
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(0, 0, radius, 0, 2 * Math.PI);
        context.fill();

        // Кольцо цвета редкости с темной обводкой - видно и на светлой земле, отличает вещь от мешка монет
        context.globalAlpha = 1;
        context.beginPath();
        context.arc(0, 0, radius - 6, 0, 2 * Math.PI);
        context.lineWidth = 6;
        context.strokeStyle = 'rgba(0,0,0,0.55)';
        context.stroke();
        context.lineWidth = 3;
        context.strokeStyle = this.glow;
        context.stroke();
        context.restore();
    }


    drawBox(camera, x, y){

        let chx = x - (this.character.width-this.width)/2,
            chy = y - this.character.height;

        camera.context.save();
        camera.context.beginPath();
        camera.context.fillStyle = "rgba(255,255,67,0.4)";
        camera.context.fillRect(x, y - this.height, this.width, this.height);
        camera.context.rect(chx, chy, this.character.width, this.character.height);
        camera.context.stroke();

        camera.context.beginPath();
        camera.context.fillStyle = "rgba(255,0,0,0.8)";
        camera.context.arc(x, y, 2, 0, Math.PI*2);
        camera.context.fill();

        camera.context.restore();
    }


    animate(step){
        this.faza += this.animateSpeed * step;
        this.currentSpriteNum = Math.floor(this.faza);

        if(this.currentSpriteNum < 0 || this.currentSpriteNum >= this.character.sprite.states[this.state].length){
            this.faza = 0;
            this.currentSpriteNum = 0;
        }
    }
}