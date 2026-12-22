import * as SecureStore from 'expo-secure-store';

/** The phone's own locked storage, for the key that signs you in. */
export const load = (name: string) => SecureStore.getItem(name);
export const save = (name: string, value: string) => SecureStore.setItem(name, value);
export const drop = (name: string) => void SecureStore.deleteItemAsync(name);
