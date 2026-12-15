import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const game = readFileSync(new URL('../public/squishy.html', import.meta.url), 'utf8');
const canonical = game.match(/const CANONICAL_SHARE_URL=([^;]+);/)[0];
const shareAction = game.slice(game.indexOf("    document.querySelector('#shareBtn').onclick="), game.indexOf("    document.querySelector('#soundBtn').onclick="));
const resetAction = game.slice(game.indexOf('    function resetEnhancement()'), game.indexOf('    function tryEnhance()'));

function sharing({kakao = false, sdkError = false, native = true} = {}) {
  const button = {}, calls = [];
  const env = {
    URL, location: {href: 'https://old-preview.example/squishy.html', origin: 'https://old-preview.example'},
    document: {querySelector: () => button}, kakaoReady: kakao,
    window: {Kakao: {Share: {sendDefault(payload) {if (sdkError) throw new Error('SDK unavailable'); calls.push({kind: 'kakao', payload});}}}},
    navigator: {
      ...(native ? {async share(payload) {calls.push({kind: 'native', payload});}} : {}),
      clipboard: {async writeText(payload) {calls.push({kind: 'clipboard', payload});}},
    },
    petLevel: () => 12, pet: {enhance: 5}, renderPet() {},
  };
  runInNewContext(canonical + '\n' + shareAction, env);
  return {button, calls};
}

test('Kakao card and button always open the production site, including from old previews', async () => {
  const {button, calls} = sharing({kakao: true});
  await button.onclick();
  const message = calls[0].payload;
  assert.equal(message.content.link.webUrl, 'https://mallangi.impastoai.com/');
  assert.equal(message.content.link.mobileWebUrl, 'https://mallangi.impastoai.com/');
  assert.equal(message.buttons[0].link.webUrl, 'https://mallangi.impastoai.com/');
  assert.equal(message.buttons[0].link.mobileWebUrl, 'https://mallangi.impastoai.com/');
  assert.equal(message.content.imageUrl, 'https://mallangi.impastoai.com/og.png');
});

test('native sharing and the SDK failure fallback keep the production link', async () => {
  for (const options of [{}, {kakao: true, sdkError: true}]) {
    const {button, calls} = sharing(options);
    await button.onclick();
    assert.equal(calls[0].kind, 'native');
    assert.equal(calls[0].payload.url, 'https://mallangi.impastoai.com/');
  }
});

test('clipboard sharing keeps the production link', async () => {
  const {button, calls} = sharing({native: false});
  await button.onclick();
  assert.equal(calls[0].kind, 'clipboard');
  assert.ok(calls[0].payload.endsWith(' https://mallangi.impastoai.com/'));
});

function resetting({confirm = true, running = false, bursting = false, enhance = 7} = {}) {
  const pet = {xp: 480, coins: 123, snacks: 5, enhance, hunger: 68, mood: 81, clean: 92};
  const events = [];
  const env = {
    pet, game: {running}, bursting,
    window: {confirm: () => {events.push('confirm'); return confirm;}},
    canvas: {parentElement: {classList: {remove: value => events.push(value)}}},
    setCareAnimation: () => events.push('care'), renderPet: () => events.push('render'),
    savePet: () => events.push('save'), tone() {},
  };
  const action = runInNewContext(resetAction + '\nresetEnhancement', env);
  return {pet, events, action};
}

test('enhancement reset preserves earned XP, currency, snacks and care stats', () => {
  const {pet, events, action} = resetting();
  const before = {...pet};
  action();
  assert.deepEqual(pet, {...before, enhance: 0});
  assert.ok(events.includes('max-enhance'));
  assert.ok(events.includes('save'));
});

test('cancelling enhancement reset preserves progress', () => {
  const {pet, events, action} = resetting({confirm: false});
  action();
  assert.equal(pet.enhance, 7);
  assert.deepEqual(events, ['confirm']);
});

test('reset is blocked during games, failure animation and at +0', () => {
  for (const options of [{running: true}, {bursting: true}, {enhance: 0}]) {
    const {pet, events, action} = resetting(options), before = {...pet};
    action();
    assert.deepEqual(pet, before);
    assert.deepEqual(events, []);
  }
});

const waxStart = game.indexOf('    // Bake plate boundaries and stable IDs.');
const waxEnd = game.indexOf('    let W=0', waxStart);
const waxMaterial = game.slice(waxStart, waxEnd);

function makeWaxShell() {
  const gl = new Proxy({}, {get: (_, key) => key.startsWith('TEXTURE') ? 0 : () => ({})});
  return runInNewContext(waxMaterial + '\n({wearWaxPlates, visibleWaxPlates, waxWearPixels})',
    {gl, program: {}});
}

test('wax plates only emit a chip on their first detachment', () => {
  const {wearWaxPlates, waxWearPixels} = makeWaxShell();
  const impact = [0, 0];
  const first = wearWaxPlates(impact, .32, 1.5);
  assert.ok(first.detached.length > 0);
  const ids = new Set(first.detached.map(plate => plate.row * 24 + plate.column));
  for (let hit = 0; hit < 8; hit++) {
    const next = wearWaxPlates(impact, .32, 1.5);
    for (const plate of next.detached) {
      const id = plate.row * 24 + plate.column;
      assert.ok(!ids.has(id), 'an already detached plate shed another chip');
      ids.add(id);
    }
  }
  const wear = [...waxWearPixels];
  wearWaxPlates([.65, .3], .24, 1.5);
  for (const id of ids) assert.ok(waxWearPixels[id] >= wear[id], 'old damage must persist');
});

test('a fully peeled shell never emits more wax until reset', () => {
  const {wearWaxPlates, waxWearPixels, visibleWaxPlates} = makeWaxShell();
  for (const plate of visibleWaxPlates) wearWaxPlates([plate.surfaceX, plate.surfaceY], .12, 2);
  const bare = wearWaxPlates([0, 0], .65, 2);
  assert.equal(bare.wear, 1);
  assert.equal(bare.changed, false);
  assert.equal(bare.detached.length, 0);
  waxWearPixels.fill(0);
  assert.ok(wearWaxPlates([0, 0], .32, 1.5).detached.length > 0);
});

test('standalone game can load its accessory script when opened as a local HTML file', () => {
  const gameUrl = new URL('../public/squishy.html', import.meta.url);
  const src = game.match(/<script src="([^"]*accessory-layout\.js[^"]*)"><\/script>/)?.[1];
  assert.ok(src, 'accessory script is required for the first frame');
  const asset = new URL(src, gameUrl);
  assert.equal(asset.pathname, new URL('accessory-layout.js', gameUrl).pathname);
  assert.ok(readFileSync(asset, 'utf8').includes('globalThis.SquishyAccessories'));
});
