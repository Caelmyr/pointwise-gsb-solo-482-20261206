import {detents,plug,rule,tanks} from './stock.mjs';
import {measure,rated} from './bench.mjs';
import {testHeel} from './hydro.mjs';
import {benchCsv,cardSize,drawBench,drawWaterline} from './record.mjs';
import {fields,trayBalance,trayCsv} from './receiving.mjs';
import {perform,reopen,serialize,start,storage} from './archive.mjs';

const $ = key=>document.getElementById(key);
const fitting = [...document.querySelectorAll('[data-action]')];
let session = start('high',crypto.randomUUID());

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
$('remount').onclick=()=>attempt(()=>{session=start($('mount').value,crypto.randomUUID());},'Cargo remounted.');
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
},'Saved bench reopened.');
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
render();
