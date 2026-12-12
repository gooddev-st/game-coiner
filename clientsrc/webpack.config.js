const path = require("path");

// Для прода (то, что коммитится и уходит в деплой) - npm run build: сжатый бандл без карт исходников.
// npx webpack без WEBPACK_MODE - отладочная сборка с картами исходников и отслеживанием изменений
const production = process.env.WEBPACK_MODE === "production";

module.exports = {

    context: __dirname,
    entry: {
        client: './index',
        chat: './chat-page',
        // Только для tools/minimap: рисование подложек миникарты
        'minimap-render': './minimap-render',
    },
    output: {
        path: path.resolve(__dirname, '../static/js'),
        filename: '[name].js'
    },
    module: {
        rules: [
            {
                test: /\.js$/,
                exclude: /node_modules/,
                loader: 'babel-loader',
                options: {
                    presets: ['@babel/preset-env']
                }
            }
        ],
    },
    devtool: production ? false : "inline-source-map",
    watch: !production && process.env.WEBPACK_WATCH !== "0",
    mode: production ? "production" : "development",
    performance: {hints: false}
};
