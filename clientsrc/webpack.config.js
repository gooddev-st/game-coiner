const path = require("path");
const production = process.env.WEBPACK_MODE === "production";

const base = {
    context: __dirname,
    module: {
        rules: [{
            test: /\.js$/,
            exclude: /node_modules/,
            loader: 'babel-loader',
            options: { presets: [['@babel/preset-env', { targets: 'defaults' }]] }
        }],
    },
    devtool: production ? false : 'eval-cheap-module-source-map',
    watch: !production && process.env.WEBPACK_WATCH === '1',
    mode: production ? 'production' : 'development',
    performance: { hints: 'warning' },
};

// Основные бандлы — как раньше (script src)
const mainConfig = {
    ...base,
    name: 'main',
    entry: {
        client: './index',
        chat: './chat-page',
        'minimap-render': './minimap-render',
    },
    output: {
        path: path.resolve(__dirname, '../static/js'),
        filename: '[name].js',
        publicPath: '/js/',
        clean: false,
    },
};

// ESM-бандл только для sound-test.html
const soundConfig = {
    ...base,
    name: 'sound',
    entry: { 'sound-engine': './sound-engine-entry' },
    output: {
        path: path.resolve(__dirname, '../static/js'),
        filename: '[name].js',
        publicPath: '/js/',
        clean: false,
        library: { type: 'module' },
    },
    experiments: { outputModule: true },
};

module.exports = [mainConfig, soundConfig];