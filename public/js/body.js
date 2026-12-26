// A body made of bars.
//
// Segment masses, lengths and centres of mass come from de Leva (1996),
// "Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters",
// J. Biomechanics 29(9). Masses are in % of body mass, lengths in millimetres
// for a person of the given stature. We use the mean of the men's and the
// women's tables: the ratios we need move by less than three points between them.

const MEN = {
  stature: 1741,
  trunk: { m: 43.46, L: 515.5, c: 0.4310 },      // mid-shoulder to mid-hip
  head: { m: 6.94, beyond: 603.3 - 515.5 + (1 - 0.5002) * 242.9 },
  upperArm: { m: 2.71, L: 281.7, c: 0.5772 },
  forearm: { m: 1.62, L: 268.9, c: 0.4574 },
  hand: { m: 0.61, L: 86.2, c: 0.79 },
  thigh: { m: 14.16, L: 422.2, c: 0.4095 },
  shank: { m: 4.33, L: 440.3, c: 0.4395 },
  foot: { m: 1.37, L: 258.1, c: 0.4415 },
};
const WOMEN = {
  stature: 1735,
  trunk: { m: 42.57, L: 497.9, c: 0.3782 },
  head: { m: 6.68, beyond: 614.8 - 497.9 + (1 - 0.4841) * 243.7 },
  upperArm: { m: 2.55, L: 275.1, c: 0.5754 },
  forearm: { m: 1.38, L: 264.3, c: 0.4559 },
  hand: { m: 0.56, L: 78.0, c: 0.7474 },
  thigh: { m: 14.78, L: 368.5, c: 0.3612 },
  shank: { m: 4.81, L: 438.6, c: 0.4352 },
  foot: { m: 1.29, L: 228.3, c: 0.4014 },
};

const mean = (a, b) => {
  const out = {};
  for (const k of Object.keys(a)) {
    out[k] = typeof a[k] === 'number' ? (a[k] + b[k]) / 2 : mean(a[k], b[k]);
  }
  return out;
};

export const TABLES = { men: MEN, women: WOMEN, mean: mean(MEN, WOMEN) };

// The ankle sits about a quarter of the way along the foot, from the heel.
const ANKLE_ON_FOOT = 0.25;
const rad = (d) => (d * Math.PI) / 180;

/**
 * Where every segment is, for a body held level.
 * Origin at the shoulder, x along the trunk towards the feet, y towards the
 * front of the body. Lengths come back as fractions of stature.
 *
 * @param {{legs: {hip:number, knee:number, spread?:number}[]}} pose
 *   One entry for both legs, or two entries when the legs differ.
 *   hip and knee are flexion angles in degrees, 0 is straight.
 */
export function layout(pose, table = TABLES.mean) {
  const H = table.stature;
  const T = table.trunk.L;
  const parts = [
    { name: 'head', m: table.head.m, x: -table.head.beyond, y: 0 },
    { name: 'trunk', m: table.trunk.m, x: table.trunk.c * T, y: 0 },
  ];
  const legs = pose.legs.length === 2 ? pose.legs : [pose.legs[0], pose.legs[0]];
  const joints = [];
  for (const leg of legs) {
    const flat = Math.cos(rad(leg.spread || 0)); // straddled legs shorten in x
    const a = rad(leg.hip);
    const b = rad(leg.hip - leg.knee);
    const dir = (t) => [Math.cos(t) * flat, Math.sin(t)];
    const [tx, ty] = dir(a);
    const [sx, sy] = dir(b);
    const knee = [T + table.thigh.L * tx, table.thigh.L * ty];
    const ankle = [knee[0] + table.shank.L * sx, knee[1] + table.shank.L * sy];
    const footOut = table.foot.L * (1 - ANKLE_ON_FOOT);
    const toe = [ankle[0] + footOut * sx, ankle[1] + footOut * sy];
    const footC = table.foot.L * (table.foot.c - ANKLE_ON_FOOT);
    parts.push(
      { name: 'thigh', m: table.thigh.m, x: T + table.thigh.c * table.thigh.L * tx, y: table.thigh.c * table.thigh.L * ty },
      { name: 'shank', m: table.shank.m, x: knee[0] + table.shank.c * table.shank.L * sx, y: knee[1] + table.shank.c * table.shank.L * sy },
      { name: 'foot', m: table.foot.m, x: ankle[0] + footC * sx, y: ankle[1] + footC * sy },
    );
    joints.push({ hip: [T / H, 0], knee: knee.map((v) => v / H), ankle: ankle.map((v) => v / H), toe: toe.map((v) => v / H), spread: leg.spread || 0 });
  }
  for (const p of parts) { p.x /= H; p.y /= H; }
  return { parts, joints, arm: (table.upperArm.L + table.forearm.L + table.hand.L) / H };
}

/** Everything the shoulders hold up: mass share and centre of mass (fractions). */
export function carried(pose, table = TABLES.mean) {
  const { parts } = layout(pose, table);
  let m = 0, mx = 0, my = 0;
  for (const p of parts) { m += p.m; mx += p.m * p.x; my += p.m * p.y; }
  return { share: m / 100, x: mx / m, y: my / m, moment: mx / 100 };
}

const STRAIGHT = { legs: [{ hip: 0, knee: 0 }] };

/** Load on the shoulders in this pose, as a share of the full, straight lever. */
export function leverShare(pose, table = TABLES.mean) {
  return carried(pose, table).moment / carried(STRAIGHT, table).moment;
}

/** Torque at the shoulders in newton-metres, both arms together. */
export function leverTorque(pose, bodyKg, heightM, table = TABLES.mean) {
  return carried(pose, table).moment * bodyKg * heightM * 9.81;
}

/** Same idea at the hip, for L-sits: the legs hanging out from the hip joint. */
export function legsShare(pose, table = TABLES.mean) {
  const moment = (p) => layout(p, table).parts
    .filter((s) => ['thigh', 'shank', 'foot'].includes(s.name))
    .reduce((sum, s) => sum + s.m * (s.x - table.trunk.L / table.stature), 0);
  return moment(pose) / moment(STRAIGHT);
}

/** Share of body mass that moves in a pull-up or a dip: all but forearms and hands. */
export function movedShare(table = TABLES.mean) {
  return 1 - (2 * (table.forearm.m + table.hand.m)) / 100;
}

/** Share of body mass one leg lifts in a pistol: all but its own shank and foot. */
export function oneLegShare(table = TABLES.mean) {
  return 1 - (table.shank.m + table.foot.m) / 100;
}

/** Same for a two-legged squat, per leg. */
export function twoLegShare(table = TABLES.mean) {
  return (1 - (2 * (table.shank.m + table.foot.m)) / 100) / 2;
}

/**
 * Share of body weight on the hands in a pike, from plain statics.
 * lean: angle of arms and trunk from the vertical (degrees);
 * box: height of the feet above the hands, as a fraction of stature.
 */
export function pikeShare({ lean, box = 0 }, table = TABLES.mean) {
  const H = table.stature;
  const arm = (table.upperArm.L + table.forearm.L) / H;
  const T = table.trunk.L / H;
  const leg = (table.thigh.L + table.shank.L + table.foot.L * 0.35) / H;
  const s = Math.sin(rad(lean)), c = Math.cos(rad(lean));
  const hipX = (arm + T) * s, hipY = (arm + T) * c;
  const drop = hipY - box;
  const run = Math.sqrt(Math.max(0, leg * leg - drop * drop));
  const feet = hipX + run;
  const along = (d) => hipX + (d / leg) * run;
  const arms = 2 * (table.upperArm.m + table.forearm.m + table.hand.m);
  const m = [
    [arms, (arm / 2) * s],
    [table.head.m, (arm - table.head.beyond / H) * s],
    [table.trunk.m, (arm + table.trunk.c * T) * s],
    [2 * table.thigh.m, along((table.thigh.c * table.thigh.L) / H)],
    [2 * table.shank.m, along((table.thigh.L + table.shank.c * table.shank.L) / H)],
    [2 * table.foot.m, along(leg * 0.97)],
  ];
  const x = m.reduce((sum, [w, at]) => sum + w * at, 0) / m.reduce((sum, [w]) => sum + w, 0);
  return 1 - x / feet;
}
