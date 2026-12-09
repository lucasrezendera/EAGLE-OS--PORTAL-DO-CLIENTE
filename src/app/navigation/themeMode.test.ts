import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_MODE,
  THEME_MODE_OPTIONS,
  THEME_MODE_STORAGE_KEY,
  isThemeMode,
  loadThemeMode,
  parseThemeMode,
  saveThemeMode,
  type ThemeStorageAdapter,
} from './themeMode';

function createMemoryStorage(): ThemeStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('themeMode persistence & validation', () => {
  it('exposes dark and light theme options', () => {
    assert.deepEqual(
      THEME_MODE_OPTIONS.map((o) => o.id),
      ['dark', 'light'],
    );
  });

  it('validates theme modes and falls back to default on invalid inputs', () => {
    assert.equal(isThemeMode('dark'), true);
    assert.equal(isThemeMode('light'), true);
    assert.equal(isThemeMode('system'), false);
    assert.equal(parseThemeMode('light'), 'light');
    assert.equal(parseThemeMode('dark'), 'dark');
    assert.equal(parseThemeMode('invalid'), DEFAULT_THEME_MODE);
    assert.equal(parseThemeMode(null), DEFAULT_THEME_MODE);
  });

  it('persists and loads theme preference cleanly', () => {
    const storage = createMemoryStorage();
    assert.equal(loadThemeMode(storage), DEFAULT_THEME_MODE);

    saveThemeMode('light', storage);
    assert.equal(storage.getItem(THEME_MODE_STORAGE_KEY), 'light');
    assert.equal(loadThemeMode(storage), 'light');

    saveThemeMode('dark', storage);
    assert.equal(loadThemeMode(storage), 'dark');
  });

  it('handles storage failures gracefully', () => {
    const brokenStorage: ThemeStorageAdapter = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    assert.equal(loadThemeMode(brokenStorage), DEFAULT_THEME_MODE);
    assert.doesNotThrow(() => saveThemeMode('light', brokenStorage));
  });
});
