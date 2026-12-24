/**
 * Открытые окна переживают обрыв связи и перезагрузку страницы: раз в секунду запоминаем их
 * во вкладке браузера и после входа тем же героем открываем снова
 */
import account from "../../account";
import side from "./ui/side";
import settings from "./ui/settings";
import top10 from "./ui/top10";
import shop from "./ui/shop";
import merge from "./ui/merge";
import dialog from "./ui/dialog";
import tracker from "./ui/tracker";
import circle from "./ui/circle";

export default {resume, suspend, clear, allowCircle};

const KEY = 'coiner_ui',
    MAX_AGE = 30 * 60 * 1000,
    EVERY = 1000,
    // Пока не дошли до NPC, его окно из прошлого раза не забываем
    NPC_WAIT = 12000,
    // Герой вернулся стоя на круге: столько ждем, что сервер снова откроет окно круга
    CIRCLE_WAIT = 3000;

let timer = null,
    hero = null,
    waiting = null,
    noCircleUntil = 0;

window.addEventListener('pagehide', () => timer && save(), false);


function collect() {
    const state = {
        side: side.isOpen() ? side.currentTab() : null,
        settings: settings.isActive(),
        top10: top10.getState(),
        tracker: tracker.getState(),
        circle: circle.isOpen(),
    };

    const npc = dialog.openNpc();

    if (merge.getState()) state.npc = {window: 'merge', merge: merge.getState()};
    else if (shop.getState()) state.npc = {window: 'shop', shop: shop.getState()};
    else if (npc) state.npc = {window: 'dialog'};

    if (state.npc) state.npc.character = dialog.nearNpc();
    else if (waiting && Date.now() < waiting.until) state.npc = waiting.npc;

    return state;
}


function save() {
    try {
        sessionStorage.setItem(KEY, JSON.stringify({hero, at: Date.now(), state: collect()}));
    } catch (e) {}
}


function load() {
    try {
        const saved = JSON.parse(sessionStorage.getItem(KEY));
        return saved && saved.hero === hero && Date.now() - saved.at < MAX_AGE ? saved.state : null;
    } catch (e) {
        return null;
    }
}


/**
 * Герой в игре: открываем то, что было, и дальше запоминаем
 * @param name - имя героя
 */
function resume(name) {
    if (timer) return;

    const saved = account.get();
    hero = (saved ? saved.login : '') + '/' + name;

    const state = load();
    if (state) restore(state);
    // Окна круга не было - возвращение на круг не должно его открыть поверх остальных
    noCircleUntil = state && !state.circle ? Date.now() + CIRCLE_WAIT : 0;

    timer = setInterval(save, EVERY);
}


// Открывать ли окно круга, присланное сервером; глушим только первое после возвращения
function allowCircle() {
    const quiet = Date.now() < noCircleUntil;
    noCircleUntil = 0;
    return !quiet;
}


// Игра останавливается: запоминаем до того, как окна закроются
function suspend() {
    if (!timer) return;

    save();
    clearInterval(timer);
    timer = null;
}


// Сам ушел к выбору персонажа или вышел - открывать нечего
function clear() {
    clearInterval(timer);
    timer = null;
    waiting = null;
    try { sessionStorage.removeItem(KEY); } catch (e) {}
}


function restore(state) {
    if (state.side) side.open(state.side);
    if (state.settings) settings.show();
    if (state.top10) top10.setState(state.top10);
    if (state.tracker) tracker.setState(state.tracker);

    const npc = state.npc;
    if (!npc || !npc.character) return;

    waiting = {npc, until: Date.now() + NPC_WAIT};
    dialog.whenNear(npc.character, NPC_WAIT, () => {
        waiting = null;
        if (npc.window === 'dialog') return dialog.show();

        shop.open();
        if (npc.window === 'shop') shop.setState(npc.shop);
        else shop.openMerge(npc.merge);
    });
}
