import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../App';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import {
  AUTH_STORAGE_KEY,
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from '../src/storage/authStorage';
import { STATIC_STORE_ID } from '../src/config/api';
import { TenantAuthData } from '../src/types/auth';

const sampleSession: TenantAuthData = {
  storeName: 'Silk & Stitch Boutique',
  storeId: STATIC_STORE_ID,
  phoneNumber: '9876544321',
  accessToken: 'dummy-token-4321-abc',
  validPlan: 'PRO',
  validUpto: '2027-12-13',
};

describe('Auth storage and persistence flow', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('saves, loads, and clears the exact tenant auth keys in AsyncStorage', async () => {
    await saveAuthSession(sampleSession);

    const raw = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string)).toEqual(sampleSession);

    const loaded = await loadAuthSession();
    expect(loaded).toEqual(sampleSession);

    await clearAuthSession();
    expect(await loadAuthSession()).toBeNull();
  });

  test('shows AuthScreen when no session is stored and signs in via demo login', async () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(<App />);
      });

      const demoButton = tree.root.findByProps({
        testID: 'demo-sign-in-button',
      });
      expect(demoButton).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        await demoButton.props.onPress();
      });

      const banner = tree.root.findByProps({ testID: 'home-store-banner' });
      expect(banner).toBeTruthy();

      const persisted = await loadAuthSession();
      expect(persisted).not.toBeNull();
      expect(persisted?.storeName).toBe('Urban Threads POS');
      expect(persisted?.phoneNumber).toBe('9876543210');
      expect(persisted?.storeId).toBe(STATIC_STORE_ID);
      expect(persisted?.validPlan).toBe('PRO');
      expect(typeof persisted?.accessToken).toBe('string');
      expect(typeof persisted?.validUpto).toBe('string');
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('restores existing session on app launch without requiring login again', async () => {
    await saveAuthSession(sampleSession);

    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(<App />);
      });

      const banner = tree.root.findByProps({ testID: 'home-store-banner' });
      expect(banner).toBeTruthy();
      expect(
        tree.root.findAllByProps({ testID: 'demo-sign-in-button' }),
      ).toHaveLength(0);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('validates phone number and password on manual sign in', async () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(<App />);
      });

      const phoneInput = tree.root.findByProps({
        testID: 'phone-number-input',
      });
      const passwordInput = tree.root.findByProps({ testID: 'password-input' });
      const signInButton = tree.root.findByProps({ testID: 'sign-in-button' });

      await ReactTestRenderer.act(async () => {
        phoneInput.props.onChangeText('123');
        passwordInput.props.onChangeText('12');
      });

      await ReactTestRenderer.act(async () => {
        await signInButton.props.onPress();
      });

      const errorBanner = tree.root.findByProps({
        testID: 'auth-error-banner',
      });
      expect(errorBanner).toBeTruthy();
      expect(await loadAuthSession()).toBeNull();
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('signs out from SettingsScreen and clears both state and local storage', async () => {
    await saveAuthSession(sampleSession);

    let authSnapshot: ReturnType<typeof useAuth> | undefined;
    function AuthProbe() {
      authSnapshot = useAuth();
      return null;
    }

    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <AuthProbe />
            <SettingsScreen />
          </AuthProvider>,
        );
      });

      expect(authSnapshot?.isAuthenticated).toBe(true);
      expect(authSnapshot?.tenant).toEqual(sampleSession);
      expect(
        tree.root.findByProps({ testID: 'settings-tenant-card' }),
      ).toBeTruthy();

      const signOutButton = tree.root.findByProps({
        testID: 'sign-out-button',
      });
      await ReactTestRenderer.act(async () => {
        await signOutButton.props.onPress();
      });

      expect(authSnapshot?.isAuthenticated).toBe(false);
      expect(authSnapshot?.tenant).toBeNull();
      expect(authSnapshot?.accessToken).toBeNull();
      expect(await loadAuthSession()).toBeNull();
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});
