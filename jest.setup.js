/* eslint-env jest */

jest.setTimeout(30000);

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

global.fetch = jest.fn(async () => ({
  ok: true,
  status: 200,
  json: async () => [],
  text: async () => '[]',
}));
