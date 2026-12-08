module.exports = constants;

function constants() {

    this.FPS = 30;
    this.INTERVAL = 1000/this.FPS; //в миллисекундах
    this.STEP = this.INTERVAL/1000;//в секундах

    this.PLAYER_START_X = 500;
    this.PLAYER_START_Y = 500;
    this.PLAYER_START_ROOM = 'start';
    this.PLAYER_START_SPEED = 200;
    this.PLAYER_START_HEALTH = 100;

    this.COINS_GENERATE_INTERVAL = 2.0;

    // Комната без активных игроков засыпает через столько мс: мобы стоят, монеты и мобы не рождаются
    this.ROOM_SLEEP_DELAY = 5 * 60 * 1000;
    // Игрок в фоновой вкладке без управления дольше этого (мс) не будит комнату
    this.PLAYER_IDLE_TIME = 10 * 60 * 1000;

    // Раз во столько тиков моб заново ищет ближайший лут
    this.LOOT_SEARCH_TICKS = 6;

    this.TELEPORT_RANDOM_TARGET = true;

    // Размер игрока и мобов: для него граф обхода препятствий строится при загрузке карты
    this.UNIT_WIDTH = 44.0;
    this.UNIT_HEIGHT = 44.0;
}