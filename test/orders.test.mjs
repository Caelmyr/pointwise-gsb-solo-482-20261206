import test from 'node:test';
import assert from 'node:assert/strict';
import {detents,plug,rule,tanks} from '../src/stock.mjs';
import {measure,mount,rated} from '../src/bench.mjs';
import {correctedBalance,fields,readTray,receiptCsv,receiptHtml,receiptStatus,setTray,trayBalance} from '../src/receiving.mjs';
import {perform,reopen,serialize,start} from '../src/archive.mjs';
import {adoptOrder,arrangementKey,checkpoint,dominates,eligibleOrders,enumerateOrders,
  findOrder,isCompliant,readingGroups,rejectedOrders,resolveCanonical,sameReadingAlternatives} from '../src/orders.mjs';

function near(actual,expected) {assert.ok(Math.abs(actual-expected)<1e-10,`${actual} ≠ ${expected}`);}
const seal = names => names.reduce((session,name)=>perform(session,[name]),start('high','ticket-77'));
const scan = value => [0,1,2,3].reduce(current=>readTray(current),value);

// Work-order enumeration and the non-dominated frontier.
test('orders | every reachable fitting keeps the high origin and fitting quota',()=>{
  const all = enumerateOrders();
  for (const order of all) {
    assert.ok(order.moves <= rule.steps);
    assert.ok(order.sequence.length === order.moves);
    assert.equal(isCompliant(order), rated({...mount('high'),heavy:order.heavy,light:order.light,plugs:order.plugs,moves:order.moves}));
  }
  assert.equal(all.length,29);
});

test('orders | the frontier has five real layouts at three distinct reading points',()=>{
  const frontier = eligibleOrders();
  assert.equal(frontier.length,5);
  const readings = new Set(frontier.map(o=>`${o.balance.draft}|${o.balance.gm}`));
  assert.equal(readings.size,3);
  for (const order of frontier) assert.ok(isCompliant(order));
});

test('orders | canonical tickets match the three trade-off marks and their physics',()=>{
  const tickets = resolveCanonical();
  assert.deepEqual(tickets.map(t=>t.id),['WO-A','WO-B','WO-C']);
  const [a,b,c] = tickets;
  assert.deepEqual([a.heavy,a.light,a.plugs],[2,2,0]);
  assert.deepEqual([b.heavy,b.light,b.plugs],[2,1,1]);
  assert.deepEqual([c.heavy,c.light,c.plugs],[2,0,2]);
  near(a.balance.draft,2); near(a.balance.gm,7/24);
  near(b.balance.draft,2.25); near(b.balance.gm,71/216);
  near(c.balance.draft,2.5); near(c.balance.gm,23/60);
});

test('orders | tickets are pairwise non-dominated across both marks',()=>{
  const tickets = resolveCanonical();
  for (let i=0;i<tickets.length;i++) {
    for (let j=0;j<tickets.length;j++) {
      if (i!==j) assert.equal(dominates(tickets[i],tickets[j]),false);
    }
  }
  assert.ok(tickets[0].balance.draft < tickets[1].balance.draft);
  assert.ok(tickets[1].balance.gm < tickets[2].balance.gm);
});

test('orders | identical readings name two distinct real fittings',()=>{
  const groups = readingGroups();
  const pairA = groups.find(group => group.some(o=>arrangementKey(o)==='2|2|0'));
  assert.ok(pairA);
  assert.equal(pairA.length,2);
  assert.deepEqual(new Set(pairA.map(arrangementKey)),new Set(['2|2|0','3|1|0']));
  const woA = findOrder('WO-A');
  assert.deepEqual(sameReadingAlternatives(woA).map(arrangementKey),['3|1|0']);
  const pairB = groups.find(group => group.some(o=>arrangementKey(o)==='2|1|1'));
  assert.equal(pairB.length,2);
  assert.deepEqual(new Set(pairB.map(arrangementKey)),new Set(['2|1|1','3|0|1']));
});

test('orders | compliant but dominated fittings are refused adoption',()=>{
  const rejected = rejectedOrders();
  assert.ok(rejected.some(o=>arrangementKey(o)==='3|0|0'));
  for (const order of rejected) {
    assert.ok(isCompliant(order));
    assert.ok(eligibleOrders().some(better=>dominates(better,order)));
  }
});

test('orders | adoption runs the real rail sequence from the pristine high cradle',()=>{
  const fitted = adoptOrder(mount('high'),'WO-A');
  assert.deepEqual([fitted.heavy,fitted.light,fitted.plugs,fitted.moves],[2,2,0,4]);
  near(measure(fitted).gm,7/24);
  assert.throws(()=>adoptOrder(fitted,'WO-B'),/pristine high cradle/);
});

test('orders | the half-way checkpoint reports remaining moves, both racks and plugs',()=>{
  const halfway = seal(['heavy','light']);
  const mark = checkpoint(halfway.bench);
  assert.deepEqual([mark.heavyDetent,mark.lightDetent,mark.plugs],[1,1,0]);
  assert.equal(mark.heavyHeight,detents[1]);
  assert.equal(mark.lightHeight,detents[1]);
  assert.equal(mark.movesSpent,2);
  assert.equal(mark.movesRemaining,2);
  assert.equal(mark.plugSocketsFree,plug.count);
});

// Adoption provenance through the archive.
test('archive | adopting a ticket replays the per-detent fitting events',()=>{
  const session = perform(start('high','ticket-77'),['adopt','WO-A']);
  assert.equal(session.adopted,'WO-A');
  assert.deepEqual(session.events,[['adopt','WO-A']]);
  assert.deepEqual([session.bench.heavy,session.bench.light,session.bench.plugs],[2,2,0]);
  const reopened = reopen(serialize(session));
  assert.equal(reopened.adopted,'WO-A');
  assert.deepEqual(reopened.bench.history.length,4);
});

test('archive | half-way save reopens on the same rack and continues the ticket',()=>{
  const half = seal(['heavy','light']);
  const resumed = ['heavy','light'].reduce((s,op)=>perform(s,[op]),reopen(serialize(half)));
  const adopted = perform(start('high','ticket-77'),['adopt','WO-A']);
  assert.deepEqual(resumed.bench.heavy,adopted.bench.heavy);
  assert.deepEqual(resumed.bench.light,adopted.bench.light);
  assert.equal(resumed.bench.plugs,adopted.bench.plugs);
  assert.equal(resumed.bench.moves,adopted.bench.moves);
});

test('archive | unknown ticket identifiers cannot replay',()=>{
  assert.throws(()=>perform(start('high','ticket-77'),['adopt','WO-Z']),/Unknown work order/);
});

// Free-surface receiving verdicts against the fixed sealed dry witness.
const sealedShip = () => {
  const run = perform(start('high','fixed-ship-9'),['adopt','WO-A']);
  return perform(run,['dock','narrow']).ship;
};

test('receive | narrow tray passes once the open free surface is corrected',()=>{
  const tray = scan(setTray(sealedShip(),'narrow'));
  const verdict = correctedBalance(tray);
  assert.equal(verdict.status,'measured');
  near(verdict.rigid.mass,4);
  near(verdict.freeSurfaceMoment,2*2**3/12);
  near(verdict.correction,4/3/36);
  near(verdict.gm,7/24);
  assert.equal(verdict.passes,true);
  assert.ok(verdict.gm >= rule.receiveGm);
});

test('receive | same liquid mass in the wide tray fails on the free surface',()=>{
  const tray = scan(setTray(sealedShip(),'wide'));
  const narrow = correctedBalance(scan(setTray(sealedShip(),'narrow')));
  const verdict = correctedBalance(tray);
  assert.equal(verdict.status,'measured');
  near(verdict.rigid.balance.gm,narrow.rigid.balance.gm);
  near(verdict.freeSurfaceMoment,2*4**3/12);
  near(verdict.correction,(32/3)/36);
  near(verdict.gm,7/216);
  assert.equal(verdict.passes,false);
});

test('receive | zero depth reads no free surface while covered depth stays pending',()=>{
  const dry = correctedBalance(scan(setTray(sealedShip(),'empty')));
  assert.equal(dry.status,'measured');
  assert.equal(dry.correction,0);
  near(dry.gm,dry.rigid.balance.gm);
  assert.equal(dry.passes,true);
  const covered = correctedBalance(scan(setTray(sealedShip(),'unread')));
  assert.equal(covered.status,'pending');
  assert.equal(receiptStatus(scan(setTray(sealedShip(),'unread'))).status,'pending');
});

test('receive | partial reads cannot judge and cannot sign',()=>{
  const partial = readTray(setTray(sealedShip(),'narrow'));
  assert.equal(correctedBalance(partial).status,'partial');
  assert.equal(receiptStatus(partial).read,1);
  assert.match(receiptCsv(partial),/status,partial/);
});

test('receive | each certificate names its own dry docket and tray serial',()=>{
  const narrow = scan(setTray(sealedShip(),'narrow'));
  const wide = scan(setTray(sealedShip(),'wide'));
  const narrowHtml = receiptHtml(narrow);
  const wideHtml = receiptHtml(wide);
  assert.match(narrowHtml,/fixed-ship-9-220/);
  assert.match(narrowHtml,/NT-042/);
  assert.match(narrowHtml,/ACCEPT/);
  assert.match(wideHtml,/WT-018/);
  assert.match(wideHtml,/REJECT/);
  assert.match(receiptCsv(wide),/verdict,REJECT/);
});

test('receive | a mid-read save reopens on the same witness and same tray',()=>{
  const docked = perform(perform(seal(['heavy','heavy','light','light']),['dock','narrow']),['read']);
  const reopened = reopen(serialize(docked));
  assert.equal(reopened.ship.key,docked.ship.key);
  assert.equal(reopened.tray.key,'narrow');
  assert.deepEqual(reopened.tray.readings,docked.tray.readings);
  const finished = [0,1,2].reduce(s=>perform(s,['read']),reopened);
  assert.equal(finished.tray.readings.length,fields.length);
  assert.equal(correctedBalance(finished.tray).passes,true);
});

test('receive | changing ship or tray starts a fresh unsigned reading',()=>{
  const ship = seal(['heavy','heavy','light']);
  assert.equal(rated(ship.bench),true);
  const narrow = perform(perform(ship,['dock','narrow']),['read']);
  const wide = perform(narrow,['dock','wide']);
  assert.equal(wide.ship.key,narrow.ship.key);
  assert.equal(wide.tray.readings.length,0);
  const changed = perform(wide,['light']);
  assert.equal(changed.ship,null);
  assert.equal(changed.tray,null);
  assert.equal(receiptStatus(null).status,'none');
});

test('receive | verdict uses the one-eighth receiving gate, not the dry tenth',()=>{
  assert.ok(rule.receiveGm > rule.gm);
  near(rule.receiveGm,1/8);
  const tray = scan(setTray(sealedShip(),'wide'));
  const verdict = correctedBalance(tray);
  assert.ok(verdict.gm < rule.receiveGm);
  assert.ok(verdict.gm < rule.gm);
  near(verdict.gm,7/216);
});

// Keep the rigid baseline contract intact alongside the new verdict.
test('receive | rigid estimate still agrees for trays of equal liquid volume',()=>{
  const a = trayBalance(scan(setTray(sealedShip(),'narrow')));
  const b = trayBalance(scan(setTray(sealedShip(),'wide')));
  assert.deepEqual(a,b);
  assert.equal(a.mass,tanks.narrow.length*tanks.narrow.beam*tanks.narrow.depth);
});
