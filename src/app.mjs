import {detents,plug,rule,tanks} from './stock.mjs';
import {measure,rated} from './bench.mjs';
import {testHeel} from './hydro.mjs';
import {benchCsv,cardSize,drawBench,drawWaterline} from './record.mjs';
import {correctedBalance,fields,receiptCsv,receiptHtml,trayBalance,trayCsv} from './receiving.mjs';
import {perform,reopen,serialize,start,storage} from './archive.mjs';
import {arrangementKey,checkpoint,eligibleOrders,enumerateOrders,rejectedOrders,resolveCanonical,sameReadingAlternatives} from './orders.mjs';

const $ = key=>document.getElementById(key);
const fitting = [...document.querySelectorAll('[data-action]')];
let session = start('high',crypto.randomUUID());
let catalog = null;
let selectedTicket = 'WO-A';

function rows(container,records) {
  const fragment = document.createDocumentFragment();
  for (const record of records) {
    const tr = document.createElement('tr');
    for (const value of record) {
      const td = document.createElement('td');td.textContent = value;tr.append(td);
    }
    fragment.append(tr);
  }
  $(container).replaceChildren(fragment);
}

function fittingLabel(order) {
  return `H${order.heavy}@${detents[order.heavy]} · L${order.light}@${detents[order.light]} · plugs ${order.plugs}`;
}

function buildCatalog() {
  const all = enumerateOrders();
  const eligible = new Set(eligibleOrders(all).map(arrangementKey));
  const canonical = resolveCanonical(all).map(order => ({...order,
    twins: sameReadingAlternatives(order,all),
    dominated: rejectedOrders(all)}));
  return {all,eligible,canonical};
}

function renderOrders() {
  if (!catalog) {
    $('orders-note').textContent = `Tickets are not built yet. The shift opens on the pristine high cradle, no plugs, ${rule.steps} fitting moves available.`;
    rows('order-rows',[]);
    $('adopt-order').disabled = true;
    return;
  }
  const total = catalog.all.length;
  const rejected = catalog.canonical[0].dominated.length;
  $('orders-note').textContent = `${total} reachable fittings enumerated; only the non-dominated compliant frontier is ticketed. ${rejected} compliant fittings were rejected because another compliant fitting is shallower and at least as stable. Build cost = fitting moves spent (heel tests are free).`;
  const fragment = document.createDocumentFragment();
  catalog.canonical.forEach(order => {
    const tr = document.createElement('tr');
    const pick = document.createElement('td');
    const radio = document.createElement('input');
    radio.type='radio';radio.name='ticket';radio.value=order.id;radio.checked=order.id===selectedTicket;
    radio.onchange=()=>{selectedTicket=order.id;renderOrders();};
    pick.append(radio,document.createTextNode(` ${order.id}`));
    tr.append(pick);
    for (const value of [fittingLabel(order),order.sequence.join(' → '),`${order.moves}/${rule.steps}`,
      order.balance.draft.toFixed(2),order.balance.gm.toFixed(6),
      order.twins.map(alt=>fittingLabel(alt)).join('; ')||'none']) {
      const td=document.createElement('td');td.textContent=value;tr.append(td);
    }
    fragment.append(tr);
  });
  $('order-rows').replaceChildren(fragment);
  const pristine = session.bench.origin==='high'&&session.bench.heavy===0&&session.bench.light===0&&session.bench.plugs===0&&session.bench.moves===0;
  $('adopt-order').disabled = !pristine;
  $('adopt-status').textContent = session.adopted ? `Adopted ticket ${session.adopted}.` : (pristine?'Choose one non-dominated ticket and adopt it.':'Adoption is only legal from the untouched high cradle; remount to reset.');
}

function renderCheckpoint() {
  const mark = checkpoint(session.bench);
  const balance = measure(session.bench);
  $('checkpoint').textContent = `Checkpoint: heavy @ ${mark.heavyHeight} (detent ${mark.heavyDetent}), light @ ${mark.lightHeight} (detent ${mark.lightDetent}), solid plugs ${mark.plugs}/${plug.count}, moves spent ${mark.movesSpent}, remaining ${mark.movesRemaining}, plug sockets free ${mark.plugSocketsFree}. Current draft ${balance.draft.toFixed(2)}, dry GM ${balance.gm.toFixed(6)}.`;
}

function renderVerdict() {
  if (!session.tray) {
    $('verdict').textContent = '';
    $('receipt-html').disabled = true;
    return;
  }
  const verdict = correctedBalance(session.tray);
  $('receipt-html').disabled = false;
  if (verdict.status === 'partial') {
    $('verdict').textContent = `Receiving open: ${session.tray.readings.length}/${fields.length} marks read; no signature may issue until the tray is fully read. A changed ship, changed tray or incomplete read never reuses an old signature.`;
  } else if (verdict.status === 'pending') {
    $('verdict').textContent = `PENDING: ${verdict.reason}`;
  } else {
    $('verdict').textContent = `Free-surface moment L·B³/12 = ${verdict.freeSurfaceMoment.toFixed(6)}, correction ÷ total weight = ${verdict.correction.toFixed(6)}, corrected GM = ${verdict.gm.toFixed(6)} (need ≥ ${rule.receiveGm.toFixed(6)}). Verdict: ${verdict.passes?'ACCEPT':'REJECT'}.`;
  }
}

function render() {
  const {bench,ship,tray} = session;
  const balance = measure(bench);
  const tilt = testHeel(balance,bench.angle);
  drawBench($('live'),bench);
  $('mount').value=bench.origin;
  $('draft').textContent=balance.draft.toFixed(2);
  $('weight').textContent=String(balance.weight);
  $('gm').textContent=balance.gm.toFixed(6);
  $('torque').textContent=tilt.torque.toFixed(6);
  $('direction').textContent=tilt.direction;
  $('configuration').textContent=`Heavy ${balance.heavy} · Light ${balance.light} · Plugs ${balance.plugs} · Moves ${balance.moves}/${rule.steps}`;
  $('rating').textContent=rated(bench)?'Inside dry fitting marks':'Outside dry fitting marks';
  for (const button of fitting) {
    const key=button.dataset.action;
    button.disabled=(key==='plug'&&(bench.plugs===plug.count||bench.moves===rule.steps))||
      ((key==='heavy'||key==='light')&&(bench[key]===detents.length-1||bench.moves===rule.steps));
  }
  rows('operations',bench.history.map(row=>[row.step,row.op,row.draft.toFixed(2),row.gm.toFixed(6),row.direction]));
  $('csv').disabled=bench.history.length===0;
  $('dock').disabled=!rated(bench);
  $('read').disabled=!tray||tray.readings.length===fields.length;
  $('receipt').disabled=!tray||tray.readings.length===0;
  $('dock-id').textContent=ship?.key??'No dry witness docketed';
  if (tray) {
    $('tray-status').textContent=`${tanks[tray.key].label} · ${tray.readings.length}/${fields.length} marks read`;
    const rigid = trayBalance(tray);
    $('rigid').textContent=rigid?`Liquid mass ${rigid.mass} · Center ${rigid.center} · Rigid estimate GM ${rigid.balance.gm.toFixed(6)}`:
      tray.readings.length===fields.length?'Level mark unreadable':'Measure all tray marks';
    rows('readings',tray.readings.map(row=>[row.step,row.serial,row.field,row.value??'unreadable']));
  } else {
    $('tray-status').textContent='Dock a tray against the current dry witness.';
    $('rigid').textContent='';rows('readings',[]);
  }
  renderOrders();
  renderCheckpoint();
  renderVerdict();
}

function attempt(run,message='') {
  try {run();$('status').textContent=message;render();}
  catch(error) {$('status').textContent=error.message;}
}

function download(bytes,type,name) {
  const object=new Blob([bytes],{type});
  const href=URL.createObjectURL(object);
  const link=document.createElement('a');link.href=href;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(href),3000);
}

for(const button of fitting) button.onclick=()=>attempt(()=>{session=perform(session,[button.dataset.action]);});
$('remount').onclick=()=>attempt(()=>{session=start($('mount').value,crypto.randomUUID());catalog=null;},'Cargo remounted.');
$('build-orders').onclick=()=>attempt(()=>{catalog=buildCatalog();},'Shift tickets built from the reachable high-cradle fittings.');
$('adopt-order').onclick=()=>attempt(()=>{session=perform(session,['adopt',selectedTicket]);},`Ticket ${selectedTicket} adopted and physically fitted.`);
$('picture').onclick=()=>{
  const canvas=document.createElement('canvas');canvas.width=cardSize.width;canvas.height=cardSize.height;
  drawWaterline(canvas,session.bench);
  canvas.toBlob(blob=>download(blob,'image/png','keel-waterline.png'));
};
$('csv').onclick=()=>download(benchCsv(session.bench),'text/csv','keel-bench.csv');
$('save').onclick=()=>attempt(()=>localStorage.setItem(storage,serialize(session)),'Bench saved.');
$('reopen').onclick=()=>attempt(()=>{
  const text=localStorage.getItem(storage);
  if(!text) throw new RangeError('No bench file was saved in this browser.');
  session=reopen(text);$('tray').value=session.tray?.key??'narrow';
},'Saved bench reopened on the same dry ship and marks.');
$('file').onclick=()=>download(serialize(session),'application/json','keel-table-run.json');
$('open').onchange=async()=>{
  const file=$('open').files[0];if(!file)return;
  try{
    if(file.size>64_000) throw new RangeError('Bench file is too large.');
    const text=await file.text();
    attempt(()=>{session=reopen(text);$('tray').value=session.tray?.key??'narrow';},'Bench file reopened.');
  }catch(error){$('status').textContent=error.message;}
  finally{$('open').value='';}
};
$('dock').onclick=()=>attempt(()=>{session=perform(session,['dock',$('tray').value]);});
$('read').onclick=()=>attempt(()=>{session=perform(session,['read']);});
$('receipt').onclick=()=>download(trayCsv(session.tray),'text/csv','keel-tray.csv');
$('receipt-html').onclick=()=>{
  const tank=tanks[session.tray.key];
  download(receiptHtml(session.tray),'text/html',`receipt-${tank.serial}.html`);
};
render();
