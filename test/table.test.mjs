import test from 'node:test';
import assert from 'node:assert/strict';
import {boxMass,detents,hull,mounts,plug,rule,tanks} from '../src/stock.mjs';
import {floating,solid,testHeel} from '../src/hydro.mjs';
import {action,measure,mount,rated} from '../src/bench.mjs';
import {benchCsv,cardSize,drawWaterline,hullGeometry} from '../src/record.mjs';
import {perform,reopen,serialize,start} from '../src/archive.mjs';
import {readTray,setTray,trayBalance,trayCsv} from '../src/receiving.mjs';

function near(actual,expected) {assert.ok(Math.abs(actual-expected)<1e-10,`${actual} ≠ ${expected}`);}
const run = (names,origin='high')=>names.reduce((state,name)=>action(state,name),mount(origin));
const dry = ['heavy','heavy','light','light'];
const sealed = (names=dry)=>names.reduce((session,name)=>perform(session,[name]),start('high','trial-42'));
const tray = key=>perform(sealed(),['dock',key]).tray;
const scan = value=>[0,1,2,3].reduce(current=>readTray(current),value);

// Hull, stock and calibration.
test('stock | square waterplane and stated lightbox vertical moment',()=>assert.deepEqual(hull,{length:4,beam:4,height:3,mass:20,moment:32}));
test('stock | unequal weights in the same calibrated detents',()=>{assert.deepEqual(detents,[3,2,1,.5]);assert.deepEqual(boxMass,{heavy:8,light:4});});
test('stock | separate cradle origins with equal plug counts',()=>{assert.deepEqual(mounts,{high:0,low:3});assert.deepEqual(plug,{mass:4,height:.5,count:2});});
test('stock | tray serials differ even for equal four-unit volume',()=>{assert.notEqual(tanks.narrow.serial,tanks.wide.serial);assert.equal(tanks.narrow.length*tanks.narrow.beam*tanks.narrow.depth,tanks.wide.length*tanks.wide.beam*tanks.wide.depth);assert.equal(tanks.wide.beam/tanks.narrow.beam,2);});
test('stock | uncovered dry mark is zero while covered mark is absent',()=>{assert.equal(tanks.empty.depth,0);assert.equal(tanks.unread.depth,null);assert.equal(rule.heel,.05);});

// Displacement, moments and signed perturbation.
test('hydro | high and low fit have same buoyancy and different GM',()=>{const h=measure(mount('high')),l=measure(mount('low'));assert.equal(h.draft,l.draft);assert.equal(h.weight,l.weight);near(h.gm,-11/24);near(l.gm,23/48);});
test('hydro | BM uses transverse second moment and displaced volume',()=>{const x=floating({weight:40,moment:56}); near(x.waterplane,64/3);near(x.draft,5/2);near(x.bm,8/15);near(x.kb,5/4);near(x.kg,7/5);});
test('hydro | two fitted plugs add mass and their own moment',()=>{assert.deepEqual(solid({heavy:2,light:0,plugs:2}),{weight:40,moment:56});});
test('hydro | signed response changes with angle and physical GM',()=>{const h=measure(mount('high')),l=measure(mount('low'));assert.equal(testHeel(h,.05).direction,'falling');assert.equal(testHeel(l,.05).direction,'returning');near(testHeel(l,.05).torque,-testHeel(l,-.05).torque);});
test('hydro | bad measuring domains fail instead of yielding a result',()=>{assert.throws(()=>floating({weight:0,moment:50}),RangeError);assert.throws(()=>solid({heavy:4,light:0,plugs:0}),RangeError);assert.throws(()=>testHeel({weight:32,gm:.2},.4),RangeError);});

// Fitting actions and operating limits.
test('bench | moving a single heavy detent preserves light box and draft',()=>{const x=measure(run(['heavy']));assert.deepEqual([x.heavy,x.light,x.moves,x.draft],[2,3,1,2]);});
test('bench | serious imbalance cannot dock; tuned shallow sample can',()=>{assert.equal(rated(mount('high')),false);assert.equal(rated(run(dry)),true);});
test('bench | unequal physical routes trade actual draft for dry stability',()=>{const a=measure(run(dry)),b=measure(run(['heavy','heavy','light','plug'])),c=measure(run(['heavy','heavy','plug','plug']));assert.deepEqual([a.draft,b.draft,c.draft],[2,2.25,2.5]);near(a.gm,7/24);near(b.gm,71/216);near(c.gm,23/60);});
test('bench | the four fitting moves and third socket are enforced',()=>{assert.throws(()=>run([...dry,'plug']),/four fitting/);assert.throws(()=>run(['plug','plug','plug']),/socket/);});
test('bench | a heel stop does not spend a fitting move and the following fit resets it',()=>{const x=run(['port','heavy']);assert.equal(x.angle,0);assert.equal(x.moves,1);assert.equal(x.history[0].angle,-.05);assert.equal(x.history[1].angle,0);});

// Old card and genuine per-action exports.
test('record | legacy card has a stable output size',()=>assert.deepEqual(cardSize,{width:384,height:240}));
test('record | deeper displacement raises the line in screen coordinates',()=>assert.ok(hullGeometry(384,240,2.5).waterline<hullGeometry(384,240,2).waterline));
test('record | different true cradles make identical old rendering commands',()=>{const image=bench=>{const calls=[];const ctx=new Proxy({}, {get:(_,key)=>(...args)=>calls.push([key,args])});drawWaterline({...cardSize,getContext:()=>ctx},bench);return calls;};assert.deepEqual(image(mount('high')),image(mount('low')));});
test('record | upright old geometry is unaffected by real heel reading',()=>{const canvas={...cardSize,getContext:()=>new Proxy({},{get:()=>()=>{}})};assert.deepEqual(drawWaterline(canvas,mount('low')),drawWaterline(canvas,run(['port'],'low')));});
test('record | CSV carries true two operations, angle and direction',()=>{const csv=benchCsv(run(['port','heavy']));const [head,row1,row2,blank]=csv.split('\n');assert.match(head,/gm,angle,torque,direction$/);assert.match(row1,/^1,port,3,3,0,0,32,68,2,/);assert.match(row2,/^2,heavy,2,3,0,1,32,60,2,/);assert.equal(blank,'');});

// Archive and provenance across both benches.
test('archive | a partial dry fit reopens at the same detent and can continue',()=>{const p=reopen(serialize(sealed(['heavy'])));const end=['heavy','light','light'].reduce((s,step)=>perform(s,[step]),p);assert.deepEqual(end,sealed());});
test('archive | partial tray reads reopen on the same witness',()=>{let x=perform(perform(sealed(),['dock','narrow']),['read']);assert.deepEqual(reopen(serialize(x)),x);x=perform(x,['read']);assert.equal(x.tray.readings[1].field,'beam');});
test('archive | dock again keeps the same witness but resets raw marks',()=>{const a=perform(perform(sealed(),['dock','narrow']),['read']);const b=perform(a,['dock','wide']);assert.equal(a.ship.key,b.ship.key);assert.equal(b.tray.readings.length,0);});
test('archive | a physical fitting change invalidates the earlier dock',()=>{const a=perform(start('low','fitting-change'),['dock','narrow']);const b=perform(a,['plug']);assert.equal(b.ship,null);assert.equal(b.tray,null);});
test('archive | wrong version and forged read order cannot replay',()=>{assert.throws(()=>reopen('{"version":0,"events":[]}'),TypeError);assert.throws(()=>reopen(serialize({...sealed(),events:[['read']]})),/Dock a tray/);});

// Independent tray gauges and rigid baseline estimate.
test('receiving | a tray cannot be read before there is a ship',()=>assert.throws(()=>setTray(null,'narrow'),/dry witness/));
test('receiving | serial and four marks come from the installed tray',()=>{const x=scan(tray('wide'));assert.deepEqual(x.readings.map(({serial,field,value})=>[serial,field,value]),[['WT-018','length',2],['WT-018','beam',4],['WT-018','bottom',1.25],['WT-018','depth',.5]]);});
test('receiving | two independent trays share the old rigid estimate',()=>{const a=trayBalance(scan(tray('narrow'))),b=trayBalance(scan(tray('wide')));assert.deepEqual(a,b);assert.equal(a.mass,4);assert.equal(a.center,1.5);near(a.balance.gm,71/216);});
test('receiving | missing depth stays unknown but zero has zero mass',()=>{assert.equal(trayBalance(scan(tray('unread'))),null);const dryTray=trayBalance(scan(tray('empty')));assert.equal(dryTray.mass,0);near(dryTray.balance.gm,7/24);});
test('receiving | partial rows export raw values and cannot supply a balance',()=>{const a=readTray(tray('narrow'));assert.equal(trayBalance(a),null);assert.match(trayCsv(a),/trial-42-220,1,NT-042,length,2\n$/);assert.throws(()=>readTray(scan(tray('wide'))),/already read/);});
