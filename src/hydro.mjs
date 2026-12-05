import {boxMass,detents,hull,plug,rule} from './stock.mjs';

export function solid(cargo) {
  const heavy = detents[cargo.heavy];
  const light = detents[cargo.light];
  if (heavy === undefined || light === undefined) throw new RangeError('Box detent lies outside the rail.');
  const plugs = cargo.plugs;
  if (!Number.isInteger(plugs) || plugs < 0 || plugs > plug.count) throw new RangeError('Invalid plug count.');
  return {weight:hull.mass+boxMass.heavy+boxMass.light+plugs*plug.mass,
    moment:hull.moment+boxMass.heavy*heavy+boxMass.light*light+plugs*plug.mass*plug.height};
}

export function floating({weight,moment}) {
  if (!Number.isFinite(weight) || !Number.isFinite(moment) || weight <= 0 || moment < 0) {
    throw new RangeError('Floating balance requires measured mass and vertical moment.');
  }
  const area = hull.length*hull.beam;
  const waterplane = hull.length*hull.beam**3/12;
  const draft = weight/area;
  const kb = draft/2;
  const bm = waterplane/weight;
  const kg = moment/weight;
  return {weight,moment,area,waterplane,draft,kb,bm,kg,gm:kb+bm-kg};
}

export function testHeel(result,angle) {
  if (![0,rule.heel,-rule.heel].includes(angle)) throw new RangeError('Select one calibrated small angle.');
  const torque = angle === 0 ? 0 : -result.weight*result.gm*angle;
  const direction = angle === 0 || torque === 0 ? 'neutral' : Math.sign(torque) === Math.sign(angle) ? 'falling' : 'returning';
  return {angle,torque,direction};
}
