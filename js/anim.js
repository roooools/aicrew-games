// Pose generator: turns the character's state into joint angles.
// Walk and run are one gait whose stride, swing, lean and bounce grow with speed.
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const WALK = { T: 24, K0: 4, K: 40, A: 22, F: 12, torso: -2, head: 0, lift: 0 };
const RUN  = { T: 48, K0: 12, K: 88, A: 50, F: 82, torso: -11, head: 5, lift: 22 };

// stride = distance of one full cycle (two steps), in tiles
export const STRIDE_WALK = 1.6, STRIDE_RUN = 2.6;

function leg(phi, p) {
  const thigh = p.T * Math.sin(phi);
  const shin = -(p.K0 + p.K * Math.max(0, Math.cos(phi)));
  const stance = clamp(0.5 - Math.cos(phi) * 2, 0, 1); // 1 = foot on ground
  const boot = -(thigh + shin) * (0.35 + 0.65 * stance);
  return [thigh, shin, boot];
}

function mix(a, b, t) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = lerp(a[k] || 0, b[k] || 0, t);
  return o;
}

export function idlePose(t) {
  const b = Math.sin(t * 2.2);
  return { torso: 1.2 * b, head: -1.5 * Math.sin(t * 2.2 + 0.6), armN_u: 3 * b, armF_u: -3 * b,
           armN_f: 10, armF_f: 12, legN_b: 0, legF_b: 0 };
}

// phase: gait phase (radians). run: 0 = walk .. 1 = run. move: 0 = standing .. 1 = full gait.
export function gaitPose(phase, run, move, t) {
  const p = {};
  for (const k in WALK) p[k] = lerp(WALK[k], RUN[k], run);
  const [nt, ns, nb] = leg(phase, p);
  const [ft, fs, fb] = leg(phase + Math.PI, p);
  const s = Math.sin(phase);
  const g = {
    torso: p.torso, head: p.head,
    legN_t: nt, legN_s: ns, legN_b: nb, legF_t: ft, legF_s: fs, legF_b: fb,
    armN_u: -p.A * s, armF_u: p.A * s,
    armN_f: p.F + 10 * Math.max(0, -s), armF_f: p.F + 10 * Math.max(0, s),
  };
  // run: in the air while the legs are split, lowest when they pass
  const lift = p.lift * Math.max(0, -Math.cos(2 * phase));
  const pose = mix(idlePose(t), g, move);
  return { pose, lift: lift * move };
}

const RISE = { torso: -4, head: 4, legN_t: 58, legN_s: -78, legN_b: 12, legF_t: -14, legF_s: -52, legF_b: 26,
               armN_u: 155, armN_f: 20, armF_u: -35, armF_f: 30 };
const FALL = { torso: 2, head: -2, legN_t: 28, legN_s: -24, legN_b: 4, legF_t: -12, legF_s: -30, legF_b: 14,
               armN_u: 75, armN_f: 25, armF_u: -45, armF_f: 25 };
// vy: vertical speed (down = positive), scale: speed that counts as "fully falling"
export function airPose(vy, scale) {
  return mix(RISE, FALL, clamp((vy / scale + 0.4) / 0.9, 0, 1));
}

export const SKID = { torso: 15, head: -6, legN_t: 36, legN_s: -4, legN_b: -18, legF_t: -12, legF_s: -42, legF_b: 10,
                      armN_u: -42, armN_f: 30, armF_u: 50, armF_f: 40 };

export const CROUCH = { torso: -16, head: 6, legN_t: 78, legN_s: -125, legN_b: 47, legF_t: 70, legF_s: -120, legF_b: 50,
                        armN_u: 32, armN_f: 40, armF_u: 22, armF_f: 40 };

export { mix, clamp, lerp };
