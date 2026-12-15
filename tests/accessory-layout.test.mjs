import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/accessory-layout.js';

const {layout} = globalThis.SquishyAccessories;
const scene = {width: 760, height: 590, growth: .55};

for (const mode of [0, 1, 2]) {
  test(`accessories follow growth and evolution in mode ${mode}`, () => {
    const small = layout({...scene, mode, evolution: 1});
    const large = layout({...scene, mode, growth: 1.066, evolution: 4});
    assert.ok(large.head.y < small.head.y);
    assert.ok(large.foot.y > small.foot.y);
    assert.ok(large.stem.height > small.stem.height);
    assert.ok(large.crown.y < small.crown.y);
    assert.ok(large.ring.width > small.ring.width);
    assert.equal(large.ring.y, large.center.y);
    // The stem's root touches the head; its box is positioned by its bottom.
    assert.ok(large.stem.y >= large.head.y);
    assert.ok(large.stem.y - large.head.y < large.stem.height * .1);
  });

  test(`accessories follow viewport resizing and movement in mode ${mode}`, () => {
    const normal = layout({...scene, mode});
    const half = layout({...scene, mode, width: 380, height: 295});
    assert.ok(Math.abs(half.head.y - normal.head.y / 2) < 1e-9);
    assert.ok(Math.abs(half.stem.height - normal.stem.height / 2) < 1e-9);
    const moved = layout({...scene, mode, gameX: .7});
    assert.ok(moved.center.x > normal.center.x);
    assert.ok(moved.stem.x > normal.stem.x);
  });
}

test('slime uses its own lower and flatter silhouette', () => {
  const gel = layout({...scene, mode: 0});
  const slime = layout({...scene, mode: 2});
  assert.ok(slime.head.y > gel.head.y);
  assert.ok(slime.center.y > gel.center.y);
  assert.ok(slime.foot.y - slime.head.y < gel.foot.y - gel.head.y);
});

test('unmeasured canvases do not produce invalid CSS coordinates', () => {
  assert.equal(layout({...scene, width: 0}), null);
  assert.equal(layout({...scene, height: 0}), null);
});

for (const mode of [0, 1, 2]) {
  test(`accessories follow play and feeding without another level change in mode ${mode}`, () => {
    const frame = {...scene, mode, time: 10};
    const idle = layout(frame);
    const playing = layout({...frame, care: 2, careStart: 9.8});
    const feeding = layout({...frame, care: 1, careStart: 9.9});
    assert.ok(playing.stem.y < idle.stem.y - 5);
    // Slime's foot stays attached to its floor during the play bounce.
    assert.ok(mode === 2 ? Math.abs(playing.cloud.y - idle.cloud.y) < 2 : playing.cloud.y < idle.cloud.y - 5);
    assert.ok(Math.abs(playing.ring.y - idle.ring.y) > 5);
    assert.ok(feeding.ring.width > idle.ring.width);
    assert.ok(feeding.stem.y > idle.stem.y);
    const settled = layout({...frame, time: 12, care: 2, careStart: 9.8});
    const idleLater = layout({...frame, time: 12});
    assert.deepEqual(settled, idleLater);
  });

  test(`accessories follow a stretched head at fixed growth in mode ${mode}`, () => {
    const frame = {...scene, mode, time: 10};
    const idle = layout(frame);
    const stretched = layout({...frame, grab: [0, .75], drag: [.45, .75], press: .4, wobble: [.2, -.2, .3]});
    assert.ok(stretched.head.x > idle.head.x + 10);
    assert.ok(stretched.head.y < idle.head.y - 10);
    assert.ok(Math.abs(stretched.stem.y - stretched.head.y) < stretched.stem.height * .1);
    for (const accessory of ['stem', 'crown', 'ring', 'cloud', 'stars']) {
      assert.ok(Object.values(stretched[accessory]).every(Number.isFinite));
    }
  });
}

for (const mode of [0, 1, 2]) {
  test(`fully grown pet and all decorations fit desktop and mobile in mode ${mode}`, () => {
    for (const [width, height] of [[1100, 820], [986, 656], [460, 500], [346, 440], [292, 360]]) {
      const frame = {width, height, growth: 1.066, evolution: 4, mode};
      const view = globalThis.SquishyAccessories.framing(frame);
      for (const care of [0, 1, 2]) for (let time = 0; time <= 1.25; time += .125) {
        const body = layout({...frame, ...view, care, time});
        const bounds = globalThis.SquishyAccessories.visualBounds(body);
        assert.ok(bounds.top >= 10, `top: ${bounds.top} at ${width}x${height}`);
        assert.ok(bounds.bottom <= height - 40, `bottom: ${bounds.bottom} at ${width}x${height}`);
        assert.ok(bounds.left >= 8 && bounds.right <= width - 8);
      }
    }
  });

  test(`pointer and overlay projection agree after camera fitting in mode ${mode}`, () => {
    for (const [width, height] of [[1100, 820], [346, 440]]) for (const growth of [.55, .75, 1.066]) {
      const frame = {width, height, growth, evolution: 4, mode};
      Object.assign(frame, globalThis.SquishyAccessories.framing(frame));
      for (const point of [[0, 0, 0], [.7, .6, 0], [-.7, -.5, 0]]) {
        const screen = globalThis.SquishyAccessories.projectPoint(frame, point);
        const pointer = globalThis.SquishyAccessories.pointerPoint(frame, screen.x, screen.y);
        assert.ok(Math.abs(pointer[0] / growth - point[0]) < 1e-10);
        assert.ok(Math.abs(pointer[1] / growth - point[1]) < 1e-10);
      }
    }
  });
}
