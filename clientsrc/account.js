export default {get, set, signout}

const LOGIN = 'game_account_login',
    TOKEN = 'game_account_token',
    // Нужен только до первого успешного входа: потом вместо него токен
    PASSWORD = 'game_account_password';

function get() {
    const login = localStorage.getItem(LOGIN),
        token = localStorage.getItem(TOKEN),
        password = localStorage.getItem(PASSWORD);

    if (!login || !(token || password)) return null;

    return token ? {login, token} : {login, password};
}

function set(account) {
    localStorage.setItem(LOGIN, account.login);
    localStorage.setItem(account.token ? TOKEN : PASSWORD, account.token || account.password);
    localStorage.removeItem(account.token ? PASSWORD : TOKEN);
}

function signout() {
    localStorage.removeItem(LOGIN);
    localStorage.removeItem(TOKEN);
    localStorage.removeItem(PASSWORD);
}
