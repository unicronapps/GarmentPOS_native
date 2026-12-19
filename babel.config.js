module.exports = {
  presets: ['module:@react-native/babel-preset'],
  env: {
    production: {
      // Bundles only the Paper components that are actually used
      plugins: ['react-native-paper/babel'],
    },
  },
};
