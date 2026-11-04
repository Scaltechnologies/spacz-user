import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const memoryStore = new Map<string, string>();

function webStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    const storage = webStorage();
    if (storage) {
      storage.setItem(key, value);
      return;
    }
    memoryStore.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    const storage = webStorage();
    if (storage) return storage.getItem(key);
    return memoryStore.get(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

export async function removeItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    const storage = webStorage();
    if (storage) {
      storage.removeItem(key);
      return;
    }
    memoryStore.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const StorageKeys = {
  authToken: 'spacz.auth.token',
  refreshToken: 'spacz.auth.refreshToken',
  userId: 'spacz.auth.userId',
} as const;

export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  await setItem(StorageKeys.authToken, accessToken);
  await setItem(StorageKeys.refreshToken, refreshToken);
}

export async function getToken(): Promise<string | null> {
  return getItem(StorageKeys.authToken);
}

export async function getRefreshToken(): Promise<string | null> {
  return getItem(StorageKeys.refreshToken);
}

export async function clearTokens(): Promise<void> {
  await removeItem(StorageKeys.authToken);
  await removeItem(StorageKeys.refreshToken);
}
