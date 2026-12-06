import { SaveGameData } from './types';
import { deserializeGameState, serializeGameState } from './rules';

const STORAGE_KEY = 'bastion_ward_save_v1';

export function saveGameLocally(data: Omit<SaveGameData, 'version' | 'savedAt'>): boolean {
  try {
    const json = serializeGameState(data);
    window.localStorage.setItem(STORAGE_KEY, json);
    return true;
  } catch {
    return false;
  }
}

export function loadGameLocally(): SaveGameData | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return deserializeGameState(raw);
  } catch {
    return null;
  }
}

export function hasLocalSave(): boolean {
  try {
    return loadGameLocally() !== null;
  } catch {
    return false;
  }
}

export function clearLocalSave(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
