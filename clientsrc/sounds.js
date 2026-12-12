/**
 * Декларация звуков. Единый источник истины
 * для игры и static/sound-test.html.
 *
 * Поля:
 *   id        — идентификатор, совпадает с тем, что шлёт сервер в onSound
 *   src       — путь к файлу
 *   volume    — базовая громкость (0..1)
 *   group     — группа для UI тестилки
 *   max       — максимум одновременных экземпляров (по умолчанию 4)
 *   cooldown  — минимальный интервал между запусками, мс (по умолчанию 60)
 *   randomRate— рандомизация высоты ±N (для частых SFX)
 *   refDistance / maxDistance — для затухания по расстоянию
 */
export const SOUND_DEFS = [
    { id: "level_up", src: "sound/cash.mp3", volume: 0.4, group: "Общее" },

    { id: "npc_eat_coin", src: "sound/coin/coin3.wav", volume: 0.1, group: "Монеты", max: 3, cooldown: 100, randomRate: 0.05 },
    { id: "eat_coin_gold", src: "sound/coin/coin.wav", volume: 0.2, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },
    { id: "eat_coin_silver", src: "sound/coin/eat2.mp3", volume: 0.2, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },
    { id: "eat_coin_copper", src: "sound/coin/eat1.mp3", volume: 0.4, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },
    { id: "eat_coin0", src: "sound/coin/coin4.wav", volume: 0.4, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },
    { id: "eat_coin1", src: "sound/coin/coin5.wav", volume: 0.4, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },
    { id: "eat_coin2", src: "sound/coin/coin6.wav", volume: 0.4, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },
    { id: "eat_coin3", src: "sound/coin/coin7.wav", volume: 0.4, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },
    { id: "eat_coin4", src: "sound/coin/coin8.wav", volume: 0.4, group: "Монеты", max: 4, cooldown: 50, randomRate: 0.05 },

    { id: "teleport", src: "sound/teleport/flaunch.wav", volume: 0.1, group: "Телепорт" },
    { id: "push-effect", src: "sound/hit/dropLeather.ogg", volume: 0.4, group: "Эффекты" },
    { id: "freeze-effect", src: "sound/hit/frost.wav", volume: 0.4, group: "Эффекты" },
    { id: "holera-effect", src: "sound/hit/holera.wav", volume: 0.4, group: "Эффекты" },
    { id: "shield-effect", src: "sound/shield.wav", volume: 0.4, group: "Эффекты" },

    { id: "weapon-claws1", src: "sound/hit/claws1.wav", volume: 0.4, group: "Когти" },
    { id: "weapon-claws2", src: "sound/hit/claws2.wav", volume: 0.4, group: "Когти" },
    { id: "weapon-claws3", src: "sound/hit/claws3.wav", volume: 0.4, group: "Когти" },

    { id: "weapon-chewing1", src: "sound/hit/bite-small.wav", volume: 0.4, group: "Кусание" },
    { id: "weapon-chewing2", src: "sound/hit/bite-small2.wav", volume: 0.4, group: "Кусание" },
    { id: "weapon-chewing3", src: "sound/hit/bite-small3.wav", volume: 0.4, group: "Кусание" },

    { id: "weapon-paw1", src: "sound/hit/mnstr6.wav", volume: 0.4, group: "Лапы" },
    { id: "weapon-paw2", src: "sound/hit/mnstr10.wav", volume: 0.4, group: "Лапы" },
    { id: "weapon-paw3", src: "sound/hit/mnstr12.wav", volume: 0.4, group: "Лапы" },
    { id: "weapon-paw4", src: "sound/hit/mnstr15.wav", volume: 0.4, group: "Лапы" },

    { id: "weapon-slime1", src: "sound/hit/slime1.wav", volume: 0.4, group: "Слизни" },
    { id: "weapon-slime2", src: "sound/hit/slime2.wav", volume: 0.4, group: "Слизни" },
    { id: "weapon-slime3", src: "sound/hit/slime3.wav", volume: 0.4, group: "Слизни" },
    { id: "weapon-slime4", src: "sound/hit/slime4.wav", volume: 0.4, group: "Слизни" },

    { id: "weapon-sword1", src: "sound/hit/sword1.wav", volume: 0.4, group: "Мечи" },
    { id: "weapon-sword2", src: "sound/hit/sword2.wav", volume: 0.4, group: "Мечи" },
    { id: "weapon-sword3", src: "sound/hit/sword3.wav", volume: 0.4, group: "Мечи" },

    { id: "weapon-pistol1", src: "sound/hit/pistol.wav", volume: 0.4, group: "Огнестрел" },
    { id: "weapon-shotgun1", src: "sound/hit/shotgun.wav", volume: 0.4, group: "Огнестрел" },

    { id: "heal-up", src: "sound/hit/insect.ogg", volume: 1.0, group: "Лечение" },
];
