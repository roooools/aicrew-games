// Cutout rig: loads part images + pivots, solves the bone chain, draws it.
// Angles are degrees; positive = counter-clockwise on screen
// (for a limb hanging down while facing right, positive swings it forward).
const D2R = Math.PI / 180;

function rot(a, x, y) {
  const c = Math.cos(a * D2R), s = Math.sin(a * D2R);
  return [c * x + s * y, -s * x + c * y];
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

function darken(im, k) {
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k;
  }
  x.putImageData(d, 0, 0);
  return c;
}

// bottom of the boot image: heel and toe points (local px)
function findSole(im) {
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let maxY = 0;
  for (let y = c.height - 1; y >= 0 && !maxY; y--)
    for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 128) { maxY = y; break; }
  let x0 = c.width, x1 = 0;
  for (let y = maxY - 6; y <= maxY; y++)
    for (let i = 0; i < c.width; i++)
      if (d[(y * c.width + i) * 4 + 3] > 128) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); }
  return [[x0, maxY], [x1, maxY]];
}

export async function loadRig(url) {
  const data = await (await fetch(url)).json();
  data.small.parts.head.scale *= 1.36;
  for(const [name,p] of Object.entries(data.small.parts)) if(name!=="head") p.widthFactor=name==="torso"?1.35:1.24;
  for (const form of Object.values(data)) {
    for (const p of Object.values(form.parts)) {
      p.image = await loadImage(p.img);
      p.dark = darken(p.image, 0.68);
    }
    form.sole = findSole(form.parts.boot.image);
    const idle = solve(form, {});
    form.idleFeet = Math.max(...idle.soles.map(s => s[1]));
    form.idleTop = idle.top;
    form.idleHeight = form.idleFeet - idle.top;
  }
  return data;
}

// Solve the chain. Hip is the root at (0,0).
export function solve(form, pose) {
  const P = form.parts, g = k => pose[k] || 0, list = [];
  const W = (name, wp, ang, key) => {
    const p = P[name];
    const r = rot(ang, p.pts[key][0] - p.pts.pv[0], p.pts[key][1] - p.pts.pv[1]);
    return [wp[0] + p.scale * r[0], wp[1] + p.scale * r[1]];
  };
  const put = (layer, name, wp, ang, dark = false) => list.push({ layer, name, wp, ang, dark });
  const bs = P.torso.scale;

  const hipWp = [0, (pose.hipDy || 0)], hipA = g('hip');
  put(30, 'hip', hipWp, hipA);
  const tWp = W('hip', hipWp, hipA, 'top'), tA = hipA + g('torso');
  put(50, 'torso', tWp, tA);
  const nWp = W('torso', tWp, tA, 'neck'), hA = tA + g('head');
  put(60, 'head', nWp, hA);
  const sh = W('torso', tWp, tA, 'sh');
  for (const [side, lay, off, dark] of [['F', [10, 11], form.farShoulder, true], ['N', [70, 71], [0, 0], false]]) {
    const sp = [sh[0] + off[0] * bs, sh[1] + off[1] * bs];
    const ua = tA + g(`arm${side}_u`);
    put(lay[1], 'uarm', sp, ua, dark);
    put(lay[0], 'farm', W('uarm', sp, ua, 'el'), ua + g(`arm${side}_f`), dark);
  }
  const lp = W('hip', hipWp, hipA, 'leg'), soles = [];
  for (const [side, lay, off, dark] of [['F', [20, 21, 22], form.farHip, true], ['N', [40, 41, 42], [0, 0], false]]) {
    const p0 = [lp[0] + off[0] * bs, lp[1] + off[1] * bs];
    const ta = hipA + g(`leg${side}_t`);
    put(lay[2], 'thigh', p0, ta, dark);
    const kp = W('thigh', p0, ta, 'kn'), sa = ta + g(`leg${side}_s`);
    put(lay[1], 'shin', kp, sa, dark);
    const ap = W('shin', kp, sa, 'an'), ba = sa + g(`leg${side}_b`);
    put(lay[0], 'boot', ap, ba, dark);
    if (form.sole) {
      const b = P.boot;
      for (const s of form.sole) {
        const r = rot(ba, s[0] - b.pts.pv[0], s[1] - b.pts.pv[1]);
        soles.push([ap[0] + b.scale * r[0], ap[1] + b.scale * r[1]]);
      }
    }
  }
  // top of the head (for sizing)
  const hp = P.head, ht = rot(hA, hp.w / 2 - hp.pts.pv[0], 0 - hp.pts.pv[1]);
  const top = nWp[1] + ht[1] * hp.scale;
  list.sort((a, b) => a.layer - b.layer);
  return { list, soles, top };
}

// Draw with feet at (x, groundY). height = on-screen height of the idle pose.
// groundLock: the lowest sole touches the ground (walking); otherwise use idle feet (in the air).
export function drawRig(ctx, form, pose, x, groundY, height, facing, opt = {}) {
  const { list, soles } = solve(form, pose);
  const s = height / form.idleHeight;
  const feet = opt.groundLock ? Math.max(...soles.map(p => p[1])) : form.idleFeet;
  ctx.save();
  if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
  ctx.translate(x, groundY - (opt.lift || 0) * s);
  ctx.scale(facing * s, s);
  ctx.translate(0, -feet);
  for (const e of list) {
    const p = form.parts[e.name];
    ctx.save();
    ctx.translate(e.wp[0], e.wp[1]);
    ctx.rotate(-e.ang * D2R);
    ctx.scale(p.scale * (p.widthFactor || 1), p.scale);
    ctx.drawImage(e.dark ? p.dark : p.image, -p.pts.pv[0], -p.pts.pv[1]);
    ctx.restore();
  }
  ctx.restore();
}
