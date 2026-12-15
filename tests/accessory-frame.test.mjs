import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../public/accessory-layout.js';

const gameSource = readFileSync(new URL('../public/squishy.html', import.meta.url), 'utf8');
const section = (start, end) => {
  const begin = gameSource.indexOf(start), finish = gameSource.indexOf(end, begin);
  assert.ok(begin >= 0 && finish > begin);
  return gameSource.slice(begin, finish);
};
const runtime = [
  section('    const careState=', '    let audioContext='),
  section('    const accessoryStyleValues=', '    function renderSkinFx'),
  section('    function tick(now)', '    function getAudio'),
].join('\n');

function renderer(mode = 0) {
  const css = {}, uniforms = {}, captures = [], frames = [], queued = [];
  const state = {growth: .55, evolution: 1};
  const gl = new Proxy({
    uniform1f: (name, value) => { uniforms[name] = value; },
    uniform2fv: (name, value) => { uniforms[name] = Array.from(value); },
    uniform3fv: (name, value) => { uniforms[name] = Array.from(value); },
    drawElements: () => captures.push({css: {...css}, uniforms: {...uniforms}}),
  }, {get: (target, key) => target[key] ?? (() => {})});
  const env = {
    SquishyAccessories: {framing: globalThis.SquishyAccessories.framing, layout(frame) {
      frames.push(JSON.parse(JSON.stringify(frame)));
      return globalThis.SquishyAccessories.layout(frame);
    }},
    W: 760, H: 590, soft: .8, crunch: mode === 1 ? 1 : 0, slangi: mode === 2 ? 1 : 0,
    press: 0, pressTarget: 0, pressVelocity: 0, pointerDown: false,
    drag: [0, 0], dragTarget: [0, 0], dragVelocity: [0, 0],
    wobble: [0, 0, 0], wobbleVelocity: [0, 0, 0], tilt: [0, 0], grab: [0, 0],
    damage: 0, crackPoints: [], burst: 0, bursting: false, burstStart: 0,
    game: {visualX: 0}, updateWax() {}, updateMiniGame() {},
    growthScale: () => state.growth, evolutionStage: () => state.evolution,
    canvas: {parentElement: {style: {setProperty: (key, value) => { css[key] = value; }}}},
    gl, U: new Proxy({}, {get: (_, key) => key}), program: {}, vao: {}, faceTexture: {},
    hasPhoto: 0, eyePosition: [.245, .16], color: [1, .28, .45], gloss: .72, indices: [],
    skinState: {equipped: 'classic'}, skinById: () => ({style: 0}),
    frames: 0, lastFps: 0, document: {querySelector: () => ({})},
    performance: {now: () => 1000}, requestAnimationFrame: callback => queued.push(callback),
  };
  const api = runInNewContext(runtime + '\n({tick,setCareAnimation})', env);
  const step = now => { (queued.shift() || api.tick)(now); return captures.at(-1); };
  return {state, env, api, step, frames};
}

for (const mode of [0, 1, 2]) {
  test(`render loop synchronizes consecutive growth frames in mode ${mode}`, () => {
    const render = renderer(mode);
    let previous;
    for (let index = 0; index < 7; index++) {
      render.state.growth = .55 + index * .04;
      render.state.evolution = index < 4 ? 1 : 2;
      const draw = render.step(1000 + index * 16), frame = render.frames.at(-1);
      assert.equal(draw.uniforms.uGrowth, frame.growth);
      assert.equal(draw.uniforms.uEvolution, frame.evolution);
      assert.equal(draw.uniforms.uTime, frame.time);
      assert.equal(draw.uniforms.uCameraDistance, frame.cameraDistance);
      assert.equal(draw.uniforms.uOffsetY, frame.offsetY);
      const expected = globalThis.SquishyAccessories.layout(frame);
      assert.equal(draw.css['--stem-y'], expected.stem.y.toFixed(2) + 'px');
      assert.equal(draw.css['--ring-width'], expected.ring.width.toFixed(2) + 'px');
      if (previous) {
        // Growth keeps updating even when framing holds a decoration at the safe edge.
        assert.ok(frame.growth > previous.uniforms.uGrowth);
        assert.ok(frame.cameraDistance >= 4.7);
        assert.ok(Number.isFinite(parseFloat(draw.css['--stem-y'])));
      }
      previous = draw;
    }
    assert.equal(render.frames.length, 7);
  });

  test(`render loop updates care and dragging while growth stays unchanged in mode ${mode}`, () => {
    const render = renderer(mode);
    const idle = render.step(1000);
    render.api.setCareAnimation(2, 1000);
    const playing = render.step(1200);
    assert.equal(playing.uniforms.uGrowth, idle.uniforms.uGrowth);
    assert.equal(playing.uniforms.uCare, 2);
    assert.equal(playing.uniforms.uCareStart, 1);
    assert.notEqual(playing.css['--stem-y'], idle.css['--stem-y']);
    assert.notEqual(playing.css['--ring-y'], idle.css['--ring-y']);
    render.api.setCareAnimation(0, 1200);
    render.env.grab = [0, .75];
    render.env.pressTarget = .8;
    render.env.dragTarget = [.45, .75];
    let moved;
    for (let i = 0; i < 16; i++) moved = render.step(1300 + i * 16);
    const frame = render.frames.at(-1);
    assert.deepEqual(moved.uniforms.uDrag, frame.drag);
    assert.equal(moved.uniforms.uPress, frame.press);
    assert.notEqual(moved.css['--stem-x'], idle.css['--stem-x']);
    assert.notEqual(moved.css['--stem-y'], idle.css['--stem-y']);
    assert.equal(moved.uniforms.uGrowth, idle.uniforms.uGrowth);
  });
}
