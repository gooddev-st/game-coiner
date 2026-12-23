import account from "../account";

export default {start, stop};


const login_panelElement = document.getElementById("login-panel");
const login_formElement = document.getElementById("login-form");
const login_inputElement = document.getElementById("login-input");
const password_inputElement = document.getElementById("password-input");
const login_errorElement = document.getElementById("login-error");
// Повтор пароля есть только на странице игры: в чате учетки не создаются
const repeat_inputElement = document.getElementById("password-repeat-input");
const show_inputElement = document.getElementById("password-show");
const login_buttonElement = document.getElementById("login-button");
const hint_element = document.querySelector("#login-form .login-hint");


let finalCallback = null;

let
    timeout = null,
    timeout_p = null,
    timeout_r = null;

// Логин, для которого ждем подтверждения новой учетки; null - обычный вход
let newLogin = null;

if (show_inputElement) show_inputElement.addEventListener('change', () => {
    const type = show_inputElement.checked ? 'text' : 'password';
    password_inputElement.type = type;
    if (repeat_inputElement) repeat_inputElement.type = type;
}, false);


// Выведем окно авторизации. Модальное. error - причина, по которой спрашиваем снова;
// rejected - отклоненный вход, если учетки с таким логином нет
function start(callback, error, rejected) {

    finalCallback = callback;

    login_errorElement.textContent = error || '';

    if (rejected && repeat_inputElement) {
        login_inputElement.value = rejected.login;
        password_inputElement.value = rejected.password;
        setNewLogin(rejected.login);
    }
    else {
        setNewLogin(null);
    }

    //Получим из локал стора
    let userAccount = account.get();

    //если есть - ок
    if(userAccount) {
        finalCallback(userAccount);
    }
    //иначе - запросим
    else{

        document.addEventListener("click", clickHandler, false);
        document.addEventListener("keyup", keyupHandler, false);

        show();

        (newLogin === null ? login_inputElement : repeat_inputElement).focus();
    }
    
}


function setNewLogin(login) {
    newLogin = login;

    if (repeat_inputElement) {
        repeat_inputElement.value = '';
        repeat_inputElement.style.display = login === null ? 'none' : '';
    }
    if (login_buttonElement) login_buttonElement.textContent = login === null ? 'Войти' : 'Создать учётку';
    if (hint_element) {
        hint_element.textContent = login === null ?
            'Нет учётки? Придумайте логин и пароль' :
            'Повторите пароль, чтобы создать учётку';
    }
}


function submit() {
    const login = login_inputElement.value.trim();
    login_inputElement.value = login;

    if (!validate(login, password_inputElement.value)) return;

    const accountData = {login, password: password_inputElement.value};

    if (newLogin !== null) {
        if (repeat_inputElement.value !== accountData.password) {
            login_errorElement.textContent = repeat_inputElement.value ? 'Пароли не совпадают' : 'Повторите пароль';
            repeat_inputElement.focus();
            repeat_inputElement.style.backgroundColor = '#ff0008';
            clearTimeout(timeout_r);
            timeout_r = setTimeout(() => repeat_inputElement.style.backgroundColor = '', 200);
            return;
        }
    }

    stop();

    // Получив сохраним
    account.set(accountData);

    finalCallback(newLogin === null ? accountData : Object.assign({create: true}, accountData));
}


// Закроем окно авторизации
function stop() {
    document.removeEventListener("click", clickHandler, false);
    document.removeEventListener("keyup", keyupHandler, false);
    hide();
}


// Обработчик клавиш
function keyupHandler(e) {
    let obj = e.target || e.srcElement;
    let key = e.keyCode;

    // Правка логина отменяет подтверждение новой учетки
    if (newLogin !== null && obj === login_inputElement && obj.value.trim() !== newLogin) {
        setNewLogin(null);
        login_errorElement.textContent = '';
    }

    if(key===13){
        // Enter на кнопке сам дает клик
        if (obj !== login_buttonElement) submit();
    }
    //Если таб - по-умолчанию
    else if (key===9){

    }

    else if (
        // Пароль - любые символы, логин - буквы (в том числе кириллица), цифры и немного знаков
        obj !== login_inputElement ?
            obj.value.length <= 64 :
            /^[a-zA-Zа-яА-ЯёЁ0-9 +.\-_:"()]*$/.test(obj.value) && obj.value.length <= 20
    ) {
        obj.defaultValue = obj.value;

        login_inputElement.style.backgroundColor = '#f4cb4a';
    }
    else
        obj.value = obj.defaultValue;
}

// Проверка введенного и индикация ошибки
function validate(login, password) {

    if(login.length===0) {
        login_inputElement.focus();
        login_inputElement.style.backgroundColor = '#ff0008';
        clearTimeout(timeout);
        timeout = setTimeout(function () {
            login_inputElement.style.backgroundColor = '#f4cb4a';
        }, 200);
        
        return false;
    }

    if(password.length===0) {
        password_inputElement.focus();
        password_inputElement.style.backgroundColor = '#ff0008';
        clearTimeout(timeout_p);
        timeout_p = setTimeout(function () {
            password_inputElement.style.backgroundColor = '#f4cb4a';
        }, 200);

        return false;
    }
    
    return true;

}


// Обработка кликов
function clickHandler(e) {
    let target = e.target || e.srcElement;


    if(target.id==='login-button'){
        submit();
    }
    else if(target.tagName==='INPUT' || (target.closest && target.closest('.login-show'))){
        // Поля и «показать пароль» работают сами
        return;
    }
    else {
        if(login_inputElement.value==='') {
            login_inputElement.focus();
        }
        else if(password_inputElement.value===''){
            password_inputElement.focus();
        }
        else {
            login_inputElement.focus();
        }
    }

    e.preventDefault();
    e.stopPropagation();
    return false;
}

//Показать окно входа
function show() {
    login_panelElement.style.display = 'block';
    login_formElement.style.display = 'block';
}

//скрыть окно входа
function hide() {
    login_panelElement.style.display = 'none';
    login_formElement.style.display = 'none';
}