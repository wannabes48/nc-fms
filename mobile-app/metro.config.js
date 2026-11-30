const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Fewer parallel transform workers keeps memory usage down on machines with limited free RAM.
config.maxWorkers = 2;

module.exports = config;
