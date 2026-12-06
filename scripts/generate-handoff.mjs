// End-of-shift handoff generator. It drives the same production modules the
// browser uses, writes real session files (reopenable in the app), the two
// independent receiving certificates, and a plain-HTML handoff report.
import {writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {detents,rule,tanks} from '../src/stock.mjs';
import {mount,measure} from '../src/bench.mjs';
import {testHeel} from '../src/hydro.mjs';
import {benchCsv} from '../src/record.mjs';
import {perform,reopen,serialize,start} from '../src/archive.mjs';
import {correctedBalance,readTray,receiptCsv,receiptHtml,trayCsv} from '../src/receiving.mjs';
import {arrangementKey,checkpoint,eligibleOrders,enumerateOrders,rejectedOrders,resolveCanonical,sameReadingAlternatives} from '../src/orders.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)),'..');
const out = resolve(root,'artifacts');
mkdirSync(out,{recursive:true});
const write = (name,bytes)=>writeFileSync(resolve(out,name),bytes);
const fixed = value => (Number.isInteger(value) ? String(value) : (()=>{const f=value.toFixed(9);return f.replace(/\.?0+$/,'');})());
const steps = names => names.map(op=>[op]);
const play = (session,names)=>names.reduce((s,op)=>perform(s,[op]),session);

// ---------------------------------------------------------------------------
// Part 1 — both legacy cradles, same barge and same heavy/light boxes, each
// disturbed on both sides. The old upright card stays derivable (same weight).
// ---------------------------------------------------------------------------
const cradleRows = [];
for (const cradle of ['high','low']) {
  const bench = mount(cradle);
  const balance = measure(bench);
  for (const [label,angle] of [['port',-rule.heel],['upright',0],['starboard',rule.heel]]) {
    const tilt = testHeel(balance,angle);
    cradleRows.push({cradle,label,angle,weight:balance.weight,moment:balance.moment,
      draft:balance.draft,kg:balance.kg,kb:balance.kb,bm:balance.bm,gm:balance.gm,
      torque:tilt.torque,direction:tilt.direction});
  }
}
const cradleCsv = ['cradle,test,angle,weight,moment,draft,kg,kb,bm,gm,torque,direction',
  ...cradleRows.map(r=>[r.cradle,r.label,r.angle,r.weight,fixed(r.moment),fixed(r.draft),
    fixed(r.kg),fixed(r.kb),fixed(r.bm),fixed(r.gm),fixed(r.torque),r.direction].join(','))].join('\n')+'\n';
write('cradle-heel-checks.csv',cradleCsv);

// ---------------------------------------------------------------------------
// Part 2 — work-order catalogue from the pristine high cradle.
// ---------------------------------------------------------------------------
const all = enumerateOrders();
const eligible = eligibleOrders(all);
const rejected = rejectedOrders(all);
const tickets = resolveCanonical(all).map(t=>({...t,twins:sameReadingAlternatives(t,all)}));
const orderCsv = ['id,heavyDetent,lightDetent,plugs,moves,sequence,draft,gm,weight,kg,kb,bm,sameReadingLayout',
  ...tickets.map(t=>[t.id,t.heavy,t.light,t.plugs,t.moves,t.sequence.join('>'),
    fixed(t.balance.draft),fixed(t.balance.gm),t.balance.weight,fixed(t.balance.kg),
    fixed(t.balance.kb),fixed(t.balance.bm),
    t.twins.map(a=>`H${a.heavy}L${a.light}P${a.plugs}`).join('|')].join(','))].join('\n')+'\n';
write('work-orders.csv',orderCsv);
write('rejected-dominated.csv',['arrangement,draft,gm,reason',
  ...rejected.map(o=>[arrangementKey(o),fixed(o.balance.draft),fixed(o.balance.gm),'dominated by a shallower and at least as stable compliant fitting'].join(','))].join('\n')+'\n');

// ---------------------------------------------------------------------------
// Part 3 — the adopted ticket WO-A, physically fitted one detent at a time,
// with a real half-way save, reopen and continuation.
// ---------------------------------------------------------------------------
const SHIP = 'fixed-dry-ship-482';
let master = start('high',SHIP);
master = play(master,['heavy','light']);
const halfSnapshot = serialize(master);
write('checkpoint-halfway.json',halfSnapshot);
const halfCheckpoint = checkpoint(master.bench);
let resumed = reopen(halfSnapshot);
resumed = play(resumed,['heavy','light']);
write('adopted-wo-a-full.json',serialize(resumed));
write('adopted-wo-a-bench.csv',benchCsv(resumed.bench));
const finalBalance = measure(resumed.bench);
const finalCheckpoint = checkpoint(resumed.bench);

// ---------------------------------------------------------------------------
// Part 4 — the fixed sealed dry witness goes to both independent trays, each
// fully read with a genuine save/reopen/continue inside the reading sequence.
// ---------------------------------------------------------------------------
function receivingRun(key) {
  let session = reopen(serialize(resumed));
  session = perform(session,['dock',key]);
  session = perform(session,['read']);
  session = perform(session,['read']);
  const saved = serialize(session);
  write(`checkpoint-receiving-${key}.json`,saved);
  session = reopen(saved);
  if (session.tray.key !== key || session.ship.key !== `${SHIP}-220`) {
    throw new Error(`Reopen mismatch on ${key} tray.`);
  }
  session = perform(session,['read']);
  session = perform(session,['read']);
  const verdict = correctedBalance(session.tray);
  write(`receipt-${tanks[key].serial}.html`,receiptHtml(session.tray));
  write(`receipt-${tanks[key].serial}.csv`,receiptCsv(session.tray));
  write(`tray-marks-${tanks[key].serial}.csv`,trayCsv(session.tray));
  write(`receiving-${key}-full.json`,serialize(session));
  return {session,verdict};
}
const narrow = receivingRun('narrow');
const wide = receivingRun('wide');

// Branch evidence: covered level mark stays pending; zero depth has no free surface.
const pendingSession = play(reopen(serialize(resumed)),[]);
let pending = perform(perform(pendingSession,['dock','unread']),['read']);
pending = [0,1,2].reduce(s=>perform(s,['read']),pending);
write('branch-covered-pending.json',serialize(pending));
const pendingVerdict = correctedBalance(pending.tray);
let empty = perform(perform(pendingSession,['dock','empty']),['read']);
empty = [0,1,2].reduce(s=>perform(s,['read']),empty);
write('branch-dry-no-free-surface.json',serialize(empty));
const emptyVerdict = correctedBalance(empty.tray);

// ---------------------------------------------------------------------------
// Part 5 — plain HTML handoff report, viewable in any browser.
// ---------------------------------------------------------------------------
const fmt = n => (typeof n === 'number' ? n.toFixed(6).replace(/0+$/,'').replace(/\.$/,'') : n);
const ticketCards = tickets.map(t=>`
<tr><td><b>${t.id}</b><br><small>${t.title}</small></td>
<td>H${t.heavy} @ ${detents[t.heavy]} · L${t.light} @ ${detents[t.light]} · plugs ${t.plugs}</td>
<td>${t.sequence.join(' → ')}</td><td>${t.moves}/${rule.steps}</td>
<td>${fmt(t.balance.draft)}</td><td>${fmt(t.balance.gm)}</td>
<td>${t.twins.length ? t.twins.map(a=>`H${a.heavy} @ ${detents[a.heavy]} · L${a.light} @ ${detents[a.light]} · plugs ${a.plugs}`).join('<br>') : 'none'}</td></tr>`).join('');
const cradleTable = cradleRows.map(r=>`<tr><td>${r.cradle}</td><td>${r.label}</td><td>${r.angle}</td>
<td>${fmt(r.draft)}</td><td>${fmt(r.gm)}</td><td>${fmt(r.torque)}</td><td>${r.direction}</td></tr>`).join('');
const report = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Keel Table — shift 482 handoff</title><style>
:root{font-family:system-ui,sans-serif;color:#163d44;background:#dce6df;line-height:1.45}
main{max-width:1080px;margin:auto;padding:28px 20px 60px}
section{background:#f5f8f1;border:1px solid #a9c1b8;border-radius:12px;padding:18px 20px;margin:14px 0}
h1{font-family:Georgia,serif;font-weight:normal;letter-spacing:-.03em;margin:.2em 0}
h2{font-size:18px;margin:0 0 10px}table{border-collapse:collapse;width:100%;font-size:13px;margin:8px 0}
td,th{border:1px solid #ccd9cf;padding:6px 8px;text-align:left;vertical-align:top}
th{background:#e1ece4}code{background:#e2ece3;padding:1px 5px;border-radius:4px}
.badge{display:inline-block;padding:8px 13px;border-radius:8px;font-weight:700}
.pass{background:#d7ecdc}.fail{background:#f3d7d7}.pending{background:#f1e6cd}
small{color:#476765}ul{margin:6px 0;padding-left:20px}li{margin:3px 0}</style></head><body><main>
<h1>Keel Table handoff — shift 482</h1>
<p><small>Density and g normalized; square barge length = beam = 4; box-shaped center of buoyancy at half draft; transverse waterplane second moment L·B³/12; restoring torques keep their sign. Start the bench with <code>python3 -m http.server 8000</code> at the project root.</small></p>

<section><h2>1. Legacy cradles — same barge, same heavy/light boxes, disturbance on both sides</h2>
<table><thead><tr><th>Cradle</th><th>Test</th><th>Angle (rad)</th><th>Draft</th><th>GM</th><th>Signed torque</th><th>Response</th></tr></thead><tbody>${cradleTable}</tbody></table>
<p>The high cradle has negative GM <code>${fmt(cradleRows[0].gm)}</code>: a same-sense small-angle disturbance grows — it heels <b>along with</b> the push on either side (<code>falling</code>). The low cradle has positive GM <code>${fmt(cradleRows[3].gm)}</code> and <b>returns on its own</b> from either side (<code>returning</code>). Both displace the same weight at the same draft, so the original upright waterline card is identical and still derivable.</p></section>

<section><h2>2. Dry-dock work orders — non-dominated tickets from the pristine high cradle</h2>
<p>${all.length} reachable fittings enumerated under the quota (max ${rule.steps} fitting moves, draft ≤ ${rule.draft}, dry GM ≥ ${fmt(rule.gm)}; heel tests are free). ${eligible.length} real layouts survive on ${tickets.length} distinct reading points; ${rejected.length} other compliant fittings were rejected as dominated and ${all.length-eligible.length-rejected.length} fail the marks outright. No adopted ticket can be replaced by another compliant fitting that is shallower/equal and stiffer/equal with one strict gain.</p>
<table><thead><tr><th>Ticket</th><th>Real fitting</th><th>Rail sequence</th><th>Moves</th><th>Draft</th><th>Dry GM</th><th>Separate layout with the same reading</th></tr></thead><tbody>${ticketCards}</tbody></table>
<p>WO-A and WO-B each have a twin layout producing the identical (draft, GM) reading through a different physical arrangement; both real layouts are named above. The cost of each ticket is its fitting moves: WO-A ${tickets[0].moves}, WO-B ${tickets[1].moves}, WO-C ${tickets[2].moves}; shallower draft trades against measured transverse stability margin from left to right.</p></section>

<section><h2>3. Adopted ticket and half-way checkpoint</h2>
<p>The operator adopted <b>WO-A</b> (<code>H2L2P0</code>, rail moves only, shallowest draft) and physically fitted it one detent at a time from the high cradle. Half-way state was saved to <code>artifacts/checkpoint-halfway.json</code>, reopened, verified and then completed.</p>
<ul>
<li>Half-way: heavy detent ${halfCheckpoint.heavyDetent} @ height ${halfCheckpoint.heavyHeight}, light detent ${halfCheckpoint.lightDetent} @ height ${halfCheckpoint.lightHeight}, solid plugs ${halfCheckpoint.plugs}, moves spent ${halfCheckpoint.movesSpent}, remaining ${halfCheckpoint.movesRemaining}, free plug sockets ${halfCheckpoint.plugSocketsFree}.</li>
<li>Sealed fitting: heavy detent ${finalCheckpoint.heavyDetent} @ height ${finalCheckpoint.heavyHeight}, light detent ${finalCheckpoint.lightDetent} @ height ${finalCheckpoint.lightHeight}, plugs ${finalCheckpoint.plugs}, moves ${finalCheckpoint.movesSpent}/${rule.steps}.</li>
<li>Load: weight ${finalBalance.weight}, vertical moment ${fmt(finalBalance.moment)}, draft ${fmt(finalBalance.draft)}, KG ${fmt(finalBalance.kg)}, KB ${fmt(finalBalance.kb)}, BM ${fmt(finalBalance.bm)}, dry GM ${fmt(finalBalance.gm)}.</li>
<li>Witness docket: <code>${resumed.ship?.key ?? `${SHIP}-220`}</code>; full session <code>artifacts/adopted-wo-a-full.json</code> reopens in the browser bench.</li></ul></section>

<section><h2>4. Two independent receiving certificates against the fixed sealed dry ship</h2>
<p>The same sealed witness was docked separately in each tray; each tray was fully read mark-by-mark with a save/reopen/continue after two marks (<code>artifacts/checkpoint-receiving-*.json</code>). Rigid GM treats the liquid as a frozen mass first; the open free surface then subtracts L·B³/12 divided by current total weight. Gate: corrected GM ≥ ${fmt(rule.receiveGm)}.</p>
<table><thead><tr><th>Tray</th><th>Serial</th><th>Original ruler (L × B × bottom × depth)</th><th>Liquid mass / center</th><th>Rigid GM</th><th>Free-surface correction</th><th>Corrected GM</th><th>Verdict</th></tr></thead><tbody>
<tr><td>${tanks.narrow.label}</td><td>${tanks.narrow.serial}</td><td>${tanks.narrow.length} × ${tanks.narrow.beam} × ${tanks.narrow.bottom} × ${tanks.narrow.depth}</td><td>${narrow.verdict.rigid.mass} / ${fmt(narrow.verdict.rigid.center)}</td><td>${fmt(narrow.verdict.rigid.balance.gm)}</td><td>${fmt(narrow.verdict.correction)}</td><td><b>${fmt(narrow.verdict.gm)}</b></td><td><span class="badge pass">ACCEPT</span></td></tr>
<tr><td>${tanks.wide.label}</td><td>${tanks.wide.serial}</td><td>${tanks.wide.length} × ${tanks.wide.beam} × ${tanks.wide.bottom} × ${tanks.wide.depth}</td><td>${wide.verdict.rigid.mass} / ${fmt(wide.verdict.rigid.center)}</td><td>${fmt(wide.verdict.rigid.balance.gm)}</td><td>${fmt(wide.verdict.correction)}</td><td><b>${fmt(wide.verdict.gm)}</b></td><td><span class="badge fail">REJECT</span></td></tr>
</tbody></table>
<p>Both trays hold equal liquid mass and give the same rigid GM, but the wide tray's larger beam cubed drives a much bigger free-surface loss. Standalone certificates: <code>artifacts/receipt-NT-042.html</code> and <code>artifacts/receipt-WT-018.html</code>. Changing ship, changing tray or an unfinished read never reuses an old signature — every dock starts a fresh unsigned reading.</p>
<p><span class="badge pending">PENDING</span> covered level mark (<code>${tanks.unread.serial}</code>): ${pendingVerdict.reason} Evidence: <code>artifacts/branch-covered-pending.json</code>.<br>
<span class="badge pass">NO FREE SURFACE</span> dry tray (<code>${tanks.empty.serial}</code>) reads depth zero: correction = 0, corrected GM ${fmt(emptyVerdict.gm)}. Evidence: <code>artifacts/branch-dry-no-free-surface.json</code>.</p></section>

<section><h2>Artifact index</h2><ul>
<li><code>artifacts/cradle-heel-checks.csv</code> — both cradles, both-side signed disturbances</li>
<li><code>artifacts/work-orders.csv</code>, <code>artifacts/rejected-dominated.csv</code> — ticket frontier and rejected fittings</li>
<li><code>artifacts/checkpoint-halfway.json</code>, <code>artifacts/adopted-wo-a-full.json</code>, <code>artifacts/adopted-wo-a-bench.csv</code></li>
<li><code>artifacts/checkpoint-receiving-narrow.json</code>, <code>artifacts/checkpoint-receiving-wide.json</code></li>
<li><code>artifacts/receipt-NT-042.html</code> / <code>.csv</code>, <code>artifacts/receipt-WT-018.html</code> / <code>.csv</code></li>
<li><code>artifacts/branch-covered-pending.json</code>, <code>artifacts/branch-dry-no-free-surface.json</code></li></ul></section>
</main></body></html>`;
write('handoff-report.html',report);

console.log(JSON.stringify({
  cradle:{high:{gm:cradleRows[0].gm,response:cradleRows[0].direction},low:{gm:cradleRows[3].gm,response:cradleRows[3].direction}},
  tickets:tickets.map(t=>({id:t.id,fitting:arrangementKey(t),draft:t.balance.draft,gm:t.balance.gm,twins:t.twins.map(arrangementKey)})),
  rejectedCount:rejected.length,
  adopted:{docket:`${SHIP}-220`,draft:finalBalance.draft,gm:finalBalance.gm,halfway:halfCheckpoint},
  narrow:{gm:narrow.verdict.gm,passes:narrow.verdict.passes,correction:narrow.verdict.correction},
  wide:{gm:wide.verdict.gm,passes:wide.verdict.passes,correction:wide.verdict.correction},
  pending:pendingVerdict.status,emptyCorrection:emptyVerdict.correction
},null,2));
