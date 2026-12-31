const { transformIgnorePatterns } = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  // Allow the Expo Babel transformer to load the ESM-only hash implementation in Jest.
  transformIgnorePatterns: transformIgnorePatterns.map(pattern =>
    pattern.replace('@expo-google-fonts|', '@expo-google-fonts|@noble/hashes|')),
};
