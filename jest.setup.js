/* eslint-env jest */

jest.setTimeout(30000);

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('react-native-camera-kit', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Camera = React.forwardRef((props, _ref) =>
    React.createElement(View, props),
  );
  return {
    Camera,
    CameraType: { Front: 'front', Back: 'back' },
  };
});

jest.mock('react-native-toast-message', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Toast = props =>
    React.createElement(View, { testID: 'toast-root', ...props });
  Toast.show = jest.fn();
  Toast.hide = jest.fn();
  return {
    __esModule: true,
    default: Toast,
  };
});

global.fetch = jest.fn(async () => ({
  ok: true,
  status: 200,
  json: async () => [],
  text: async () => '[]',
}));
