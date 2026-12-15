// Keep these deformations in step with the vertex shader in squishy.html.
// The body and its accessories consume the same simulation snapshot each frame.
globalThis.SquishyAccessories = (() => {
  const clamp = v => Math.max(0, Math.min(1, v));
  const smooth = (lo, hi, v) => { const t = clamp((v - lo) / (hi - lo)); return t * t * (3 - 2 * t); };
  const fract = v => v - Math.floor(v);
  const samples = [];
  for (let latitude = 0; latitude <= 12; latitude++) {
    const theta = latitude * Math.PI / 12;
    for (let longitude = 0; longitude < 24; longitude++) {
      const phi = longitude * Math.PI * 2 / 24;
      samples.push([Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)]);
    }
  }

  function layout({width, height, growth, evolution = 1, mode = 0, gameX = 0,
    tiltX = 0, tiltY = 0, time = 0, softness = .8, press = 0, grab = [0, 0],
    drag = [0, 0], wobble = [0, 0, 0], care = 0, careStart = 0,
    damage = 0, cracks = [], burst = 0, offsetY = .43, cameraDistance = 4.7, fov = .62}) {
    if (!(width > 0 && height > 0 && growth > 0)) return null;
    const slime = mode === 2 ? 1 : 0, wax = mode === 1 ? 1 : 0;
    const shape = slime ? [.8, .7, .8] : wax ? [1, 1, 1] : [.96, 1.08, 1];
    shape[0] *= 1 + evolution * .008;
    shape[1] *= 1 + evolution * .014;
    const focal = height / (2 * Math.tan(fov / 2));
    const cy = Math.cos(tiltY * .18), sy = Math.sin(tiltY * .18);
    const cx = Math.cos(-tiltX * .2), sx = Math.sin(-tiltX * .2);
    const dragLength = Math.hypot(...drag), dragScale = Math.min(dragLength, slime ? 1.08 : .92) / Math.max(dragLength, .0001);
    const dx = drag[0] * dragScale, dy = drag[1] * dragScale;
    const careAge = Math.max(0, time - careStart), careFade = Math.max(0, 1 - careAge / 1.25);
    const feed = care === 1 ? 1 : 0, play = care === 2 ? 1 : 0;
    const munch = Math.abs(Math.sin(careAge * 15)) * careFade;
    const careAngle = play * Math.sin(careAge * 10) * careFade * .14;
    const cc = Math.cos(careAngle), sc = Math.sin(careAngle);

    function project(point) {
      const bx = point[0] * shape[0], by = point[1] * shape[1] - slime * .3, bz = point[2] * shape[2];
      let x = bx, y = by, z = bz;
      const stick = slime ? smooth(-1, -.72, by) : 1;
      const front = smooth(-.35, .45, z), back = 1 - smooth(-.72, .12, z);
      const d = Math.hypot(x - grab[0], y - grab[1]);
      const influence = Math.exp(-d * d * (4.8 - softness * 2.2)) * front;
      const follow = influence * (.55 + softness * .18 + slime * .12) + back * (.06 + slime * .06);
      x += dx * follow; y += dy * follow;
      const core = Math.exp(-d * d * 12) * front * slime;
      const neck = Math.exp(-((d - .24) ** 2) * 28) * front * slime * Math.min(dragLength, 1);
      x += dx * core * .22; y += dy * core * .22;
      z += core * dragLength * .11; z *= 1 - neck * .17;
      z -= press * influence * (.36 + softness * .3 + slime * .18) * (wax ? .7 + damage * .95 : 1);
      const rx = x - grab[0] + .0001, ry = y - grab[1] + .0001, radialLength = Math.hypot(rx, ry) || 1;
      const ring = Math.exp(-((d - .38) ** 2) * 24) * front;
      const mush = slime * clamp(press + dragLength * .45) * influence;
      const spread = press * influence * (.075 + ring * .13) + mush * (.11 + ring * .1);
      x += rx / radialLength * spread; y += ry / radialLength * spread;
      const lower = slime * (1 - smooth(-.5, .28, by));
      x *= 1 + lower * .12; z *= 1 + lower * .08;
      y -= mush * .065; z -= mush * .045;
      x *= 1 + press * .045; y *= 1 + press * .045;
      z -= press * back * .12;
      x += wobble[0] * y * z * .13;
      y += wobble[1] * x * z * .12;
      z += wobble[2] * (x * x - y * y) * .075;
      if (wax && cracks.length) {
        let fracture = 0, wear = 0;
        for (const crack of cracks) {
          const distance = Math.hypot(bx - crack[0], by - crack[1]);
          fracture += Math.exp(-distance * distance * 18) * (.03 + damage * .04);
          wear = Math.max(wear, 1 - smooth(.08, .3 + damage * 1.15, distance));
        }
        z -= Math.min(fracture, .15) * front + clamp(wear + damage * .36) * damage * front * .08;
      }
      const wave = 1 + Math.sin(time * 2.4 + y * 4 + x * 2) * .004 * softness;
      x *= wave; y *= wave; z *= wave;
      x *= 1 + feed * munch * .075; y *= 1 - feed * munch * .09;
      y += play * Math.abs(Math.sin(careAge * 7.5)) * careFade * .18;
      const careX = cc * x + sc * y;
      y = -sc * x + cc * y; x = careX + gameX;
      if (burst) {
        const seed = fract(Math.sin(Math.floor((bx + 1) * 7) * 127.1 + Math.floor((by + 1) * 7) * 311.7) * 43758.5453);
        const bounce = 1 + Math.sin(burst * 3.14159) * .22;
        const nx = bx + (seed - .5) * .7, ny = by + (.5 - seed) * .35;
        const distance = Math.hypot(nx, ny, bz) || 1, scatter = burst * (.12 + seed * 1.05) / distance;
        x = x * bounce + nx * scatter; y = y * bounce + ny * scatter; z = z * bounce + bz * scatter;
      }
      x = bx + (x - bx) * stick; y = -1 + (y + 1) * stick;
      if (slime) y = Math.max(-1.15, y);
      const rotatedY = cy * y + sy * z, rotatedZ = -sy * y + cy * z;
      const rotatedX = cx * x + sx * rotatedZ;
      const depth = cameraDistance - (-sx * x + cx * rotatedZ) * growth;
      return {x: width / 2 + focal * rotatedX * growth / depth,
        y: height / 2 - focal * (rotatedY * growth + offsetY) / depth};
    }

    // Search the moving surface, then refine each silhouette extremum.
    // Fixed great circles miss the head when play/drag rotates or stretches it.
    const extremes = [null, null, null, null];
    const score = (p, axis) => axis === 0 ? p.y : axis === 1 ? -p.y : axis === 2 ? p.x : -p.x;
    function consider(point, axis) {
      const pixel = project(point), current = extremes[axis];
      if (!current || score(pixel, axis) < score(current.pixel, axis)) extremes[axis] = {point, pixel};
    }
    for (const point of samples) {
      const pixel = project(point);
      for (let axis = 0; axis < 4; axis++) if (!extremes[axis] || score(pixel, axis) < score(extremes[axis].pixel, axis)) extremes[axis] = {point, pixel};
    }
    for (let axis = 0; axis < 4; axis++) {
      for (let step = .1; step > .001; step *= .5) {
        const origin = extremes[axis].point;
        for (let component = 0; component < 3; component++) for (const direction of [-1, 1]) {
          const point = [...origin]; point[component] += step * direction;
          const length = Math.hypot(...point);
          consider(point.map(value => value / length), axis);
        }
      }
    }
    const head = extremes[0].pixel, foot = extremes[1].pixel, center = project([0, 0, 0]);
    const bodyWidth = extremes[3].pixel.x - extremes[2].pixel.x, unit = bodyWidth / 180;
    return {
      head, foot, center, bodyWidth,
      stem: {x: head.x, y: head.y + 2 * unit, width: 26 * unit, height: 36 * unit},
      crown: {x: head.x, y: head.y - 12 * unit, size: 44 * unit},
      ring: {x: center.x, y: center.y, width: bodyWidth * 1.5, height: bodyWidth * .5},
      cloud: {x: foot.x, y: foot.y - 6 * unit, size: 56 * unit},
      stars: {x: head.x, y: head.y - 5 * unit, size: 22 * unit},
    };
  }

  // Reserve space for every skin so switching skins keeps the same framing.
  function visualBounds(body) {
    const rx = body.ring.width / 2, ry = body.ring.height / 2, angle = Math.PI / 10;
    const ringX = Math.hypot(rx * Math.cos(angle), ry * Math.sin(angle));
    const ringY = Math.hypot(rx * Math.sin(angle), ry * Math.cos(angle));
    return {
      left: Math.min(body.ring.x - ringX - 4, body.crown.x - body.crown.size / 2, body.cloud.x - body.cloud.size / 2),
      right: Math.max(body.ring.x + ringX + 4, body.crown.x + body.crown.size / 2, body.cloud.x + body.cloud.size / 2),
      top: Math.min(body.crown.y - body.crown.size - 6, body.stem.y - body.stem.height - 2, body.ring.y - ringY - 4),
      bottom: Math.max(body.cloud.y + body.cloud.size * .9 + 4, body.foot.y, body.ring.y + ringY + 4),
    };
  }

  let framingKey = '', framingValue;
  function framing({width, height, growth, evolution = 1, mode = 0}) {
    const key = [width, height, growth, evolution, mode].join(':');
    if (key === framingKey) return framingValue;
    const fov = .62, focal = height / (2 * Math.tan(fov / 2));
    const padding = Math.max(18, Math.min(30, width * .04));
    const safeTop = Math.max(20, height * .04) + height * .04;
    const safeBottom = height - Math.max(64, height * .09);
    const neutral = {width, height, growth, evolution, mode, softness: 0};
    function candidate(cameraDistance) {
      let offsetY = .43, bounds;
      for (let i = 0; i < 5; i++) {
        bounds = visualBounds(layout({...neutral, cameraDistance, offsetY, fov}));
        const room = safeBottom - safeTop;
        let shift = 0;
        if (bounds.bottom - bounds.top > room) shift = (bounds.top + bounds.bottom - safeTop - safeBottom) / 2;
        else if (bounds.top < safeTop) shift = bounds.top - safeTop;
        else if (bounds.bottom > safeBottom) shift = bounds.bottom - safeBottom;
        if (Math.abs(shift) < .02) break;
        offsetY += shift * cameraDistance / focal;
      }
      bounds = visualBounds(layout({...neutral, cameraDistance, offsetY, fov}));
      const fits = bounds.left >= padding && bounds.right <= width - padding &&
        bounds.top >= safeTop - .1 && bounds.bottom <= safeBottom + .1;
      return {cameraDistance, offsetY, fov, fits};
    }
    if (!(width > 0 && height > 0 && growth > 0)) return {cameraDistance: 4.7, offsetY: .43, fov};
    let view = candidate(4.7);
    if (!view.fits) {
      let near = 4.7, far = 16;
      view = candidate(far);
      for (let i = 0; i < 13; i++) {
        const middle = (near + far) / 2, next = candidate(middle);
        if (next.fits) { far = middle; view = next; } else near = middle;
      }
    }
    framingKey = key;
    framingValue = Object.freeze({cameraDistance: view.cameraDistance, offsetY: view.offsetY, fov});
    return framingValue;
  }

  function projectPoint(frame, point) {
    const {width, height, growth, cameraDistance = 4.7, offsetY = .43, fov = .62} = frame;
    const focal = height / (2 * Math.tan(fov / 2)), depth = cameraDistance - (point[2] || 0) * growth;
    return {x: width / 2 + focal * point[0] * growth / depth,
      y: height / 2 - focal * (point[1] * growth + offsetY) / depth};
  }

  // Invert the same camera projection at the body's centre plane.
  function pointerPoint(frame, x, y) {
    const {width, height, cameraDistance = 4.7, offsetY = .43, fov = .62} = frame;
    const scale = cameraDistance * Math.tan(fov / 2);
    return [(x / width * 2 - 1) * scale * width / height,
      (1 - y / height * 2) * scale - offsetY];
  }
  return Object.freeze({layout, framing, visualBounds, projectPoint, pointerPoint});

})();
