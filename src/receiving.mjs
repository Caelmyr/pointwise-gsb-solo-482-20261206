import {rule,tanks} from './stock.mjs';
import {floating} from './hydro.mjs';

export const fields = Object.freeze(['length','beam','bottom','depth']);

export function setTray(ship,key) {
  if (!Object.hasOwn(tanks,key)) throw new RangeError('Unknown tray.');
  if (!ship?.key || !ship.balance) throw new RangeError('Dock the dry witness first.');
  return {key,ship,readings:[]};
}

export function readTray(tray) {
  const field = fields[tray.readings.length];
  if (!field) throw new RangeError('All marks are already read.');
  const tank = tanks[tray.key];
  return {...tray,readings:[...tray.readings,{step:tray.readings.length+1,serial:tank.serial,field,value:tank[field]}]};
}

export function trayBalance(tray) {
  if (tray.readings.length !== fields.length || tray.readings.some(reading=>reading.value === null)) return null;
  const {length,beam,bottom,depth} = Object.fromEntries(tray.readings.map(row=>[row.field,row.value]));
  const mass = length*beam*depth;
  const center = bottom+depth/2;
  const balance = floating({weight:tray.ship.balance.weight+mass,moment:tray.ship.balance.moment+mass*center});
  return {mass,center,balance};
}

function readingValue(tray,field) {
  return tray.readings.find(row=>row.field===field)?.value;
}

// Open-tray free-surface correction. All marks must be read; a covered level
// mark (depth === null) leaves the verdict pending and never reuses an old
// signature. Zero depth is a genuine reading: no free surface exists there.
export function correctedBalance(tray) {
  if (!tray?.ship?.balance) throw new RangeError('Dock the dry witness before judging the tray.');
  if (tray.readings.length !== fields.length) return {status:'partial'};
  const length = readingValue(tray,'length');
  const beam = readingValue(tray,'beam');
  const depth = readingValue(tray,'depth');
  if (depth === null) {
    return {status:'pending', reason:'Liquid depth mark is covered; corrected GM stays open.',
      rigid: trayBalance(tray)};
  }
  const rigid = trayBalance(tray);
  const weight = rigid.balance.weight;
  const freeSurfaceMoment = length*beam**3/12;
  const correction = depth === 0 ? 0 : freeSurfaceMoment/weight;
  const gm = rigid.balance.gm - correction;
  return {status:'measured', rigid, length, beam, depth, freeSurfaceMoment, correction,
    gm, passes: gm >= rule.receiveGm};
}

export function receiptStatus(tray) {
  if (!tray) return {status:'none'};
  if (tray.readings.length !== fields.length) return {status:'partial', read: tray.readings.length};
  return correctedBalance(tray);
}

export function receiptCsv(tray) {
  const verdict = correctedBalance(tray);
  const tank = tanks[tray.key];
  const lines = [
    ['ship',tray.ship.key],
    ['traySerial',tank.serial],
    ['trayLabel',tank.label],
    ['marksRead',tray.readings.length],
    ['status',verdict.status],
  ];
  if (verdict.status === 'measured') {
    lines.push(['liquidMass',verdict.rigid.mass],
      ['liquidCenter',verdict.rigid.center],
      ['rigidGm',verdict.rigid.balance.gm],
      ['freeSurfaceMoment',verdict.freeSurfaceMoment],
      ['freeSurfaceCorrection',verdict.correction],
      ['correctedGm',verdict.gm],
      ['requiredGm',rule.receiveGm],
      ['verdict',verdict.passes?'ACCEPT':'REJECT']);
  } else if (verdict.status === 'pending') {
    lines.push(['reason',verdict.reason]);
  }
  return lines.map(([k,v])=>`${k},${v}`).join('\n')+'\n';
}

export function receiptHtml(tray) {
  const tank = tanks[tray.key];
  const verdict = correctedBalance(tray);
  const fmt = value => (typeof value === 'number' ? value.toFixed(6) : value);
  const rows = tray.readings.map(row => `<tr><td>${row.step}</td><td>${row.serial}</td><td>${row.field}</td><td>${row.value ?? 'unreadable'}</td></tr>`).join('');
  let body;
  if (verdict.status === 'partial') {
    body = `<p class="badge pending">PARTIAL — ${tray.readings.length}/${fields.length} marks read; no signature may issue.</p>`;
  } else if (verdict.status === 'pending') {
    body = `<p class="badge pending">PENDING — ${verdict.reason}</p>
      <p>Rigid estimate only: GM ${fmt(verdict.rigid.balance.gm)}. Free surface cannot be corrected.</p>`;
  } else {
    body = `<p class="badge ${verdict.passes?'pass':'fail'}">${verdict.passes?'ACCEPT':'REJECT'} — corrected GM ${fmt(verdict.gm)} against required ${fmt(rule.receiveGm)}</p>
      <table><thead><tr><th>Term</th><th>Value</th></tr></thead><tbody>
      <tr><td>Liquid mass (L·B·d)</td><td>${fmt(verdict.rigid.mass)}</td></tr>
      <tr><td>Liquid vertical center (bottom + d/2)</td><td>${fmt(verdict.rigid.center)}</td></tr>
      <tr><td>Rigid GM before free-surface correction</td><td>${fmt(verdict.rigid.balance.gm)}</td></tr>
      <tr><td>Transverse free-surface moment L·B&sup3;/12</td><td>${fmt(verdict.freeSurfaceMoment)}</td></tr>
      <tr><td>Correction = moment / total weight</td><td>${fmt(verdict.correction)}</td></tr>
      <tr><td>Corrected GM</td><td><b>${fmt(verdict.gm)}</b></td></tr>
      </tbody></table>`;
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Receipt ${tank.serial}</title>
<style>body{font-family:system-ui,sans-serif;margin:32px;color:#163d44;background:#f5f8f1}
table{border-collapse:collapse;width:100%;margin:10px 0}td,th{border:1px solid #a9c1b8;padding:7px;text-align:left}
.badge{padding:10px 14px;border-radius:8px;font-weight:700;display:inline-block}
.pass{background:#d7ecdc}.fail{background:#f3d7d7}.pending{background:#f1e6cd}
small{color:#476765}</style></head><body>
<h1>Independent receiving certificate</h1>
<p><small>Dry witness docket: <code>${tray.ship.key}</code> &middot; Tray: ${tank.label} <code>${tank.serial}</code></small></p>
<h2>Raw marks</h2><table><thead><tr><th>Order</th><th>Tray</th><th>Mark</th><th>Value</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Verdict</h2>${body}
<p><small>Density and g normalized; transverse free-surface second moment L&middot;B&sup3;/12; zero depth carries no free surface, covered depth stays pending.</small></p>
</body></html>`;
}

export function trayCsv(tray) {
  const lines = tray.readings.map(row=>[tray.ship.key,row.step,row.serial,row.field,row.value??''].join(','));
  return ['ship,order,tray,mark,value',...lines].join('\n')+'\n';
}
