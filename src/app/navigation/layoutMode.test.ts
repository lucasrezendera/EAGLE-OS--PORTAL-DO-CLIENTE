import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LAYOUT_MODE,
  LAYOUT_MODE_OPTIONS,
  LAYOUT_MODE_STORAGE_KEY,
  loadLayoutMode,
  parseLayoutMode,
  saveLayoutMode,
  type StorageLike,
} from './layoutMode';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('parseLayoutMode accepts the 3 valid layout modes and defaults safely otherwise', () => {
  assert.equal(LAYOUT_MODE_OPTIONS.length, 3);
  assert.equal(parseLayoutMode('navbar'), 'navbar');
  assert.equal(parseLayoutMode('floating_sidebar'), 'floating_sidebar');
  assert.equal(parseLayoutMode('dock'), 'dock');
  assert.equal(parseLayoutMode('invalid'), DEFAULT_LAYOUT_MODE);
  assert.equal(parseLayoutMode(null), DEFAULT_LAYOUT_MODE);
});

test('saveLayoutMode and loadLayoutMode persist and restore user layout choice safely', () => {
  const storage = createMemoryStorage();
  assert.equal(loadLayoutMode(storage), DEFAULT_LAYOUT_MODE);

  assert.equal(saveLayoutMode('floating_sidebar', storage), true);
  assert.equal(storage.getItem(LAYOUT_MODE_STORAGE_KEY), 'floating_sidebar');
  assert.equal(loadLayoutMode(storage), 'floating_sidebar');

  assert.equal(saveLayoutMode('dock', storage), true);
  assert.equal(loadLayoutMode(storage), 'dock');

  const failingStorage: StorageLike = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(saveLayoutMode('dock', failingStorage), false);
  assert.equal(loadLayoutMode(failingStorage), DEFAULT_LAYOUT_MODE);
});
