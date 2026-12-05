import {hull} from './stock.mjs';
import {measure} from './bench.mjs';
import {testHeel} from './hydro.mjs';

const ink = '#123840';
const cyan = '#57a9a3';
const brass = '#c68a3b';
const paper = '#edf3ed';
const water = '#d7e8e6';
export const cardSize = Object.freeze({width:384,height:240});

export function hullGeometry(width,height,draft) {
  const scale = Math.min(width/7,height/5);
  const center = width/2;
  const floor = height*.76;
  return {scale,center,floor,waterline:floor-draft*scale,left:center-hull.beam*scale/2,
    right:center+hull.beam*scale/2,deck:floor-hull.height*scale};
}

function body(ctx,geometry) {
  const {left,right,deck,floor} = geometry;
  ctx.beginPath();ctx.moveTo(left,deck);ctx.lineTo(right,deck);ctx.lineTo(right,floor);
  ctx.lineTo(left,floor);ctx.closePath();ctx.fillStyle='#f5e1b7';ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.stroke();
}

function waterline(ctx,width,height,geometry) {
  ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
  ctx.fillStyle=water;ctx.fillRect(0,geometry.waterline,width,height-geometry.waterline);
  ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(0,geometry.waterline);ctx.lineTo(width,geometry.waterline);
  ctx.strokeStyle=cyan;ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
}

export function drawWaterline(canvas,bench) {
  const {width,height} = canvas;
  const balance = measure(bench);
  const geometry = hullGeometry(width,height,balance.draft);
  const ctx = canvas.getContext('2d');
  waterline(ctx,width,height,geometry);body(ctx,geometry);
  ctx.fillStyle=ink;ctx.font='16px monospace';ctx.fillText(`T ${balance.draft.toFixed(2)}   W ${balance.weight.toFixed(0)}`,16,height-15);
  return geometry;
}

export function drawBench(canvas,bench) {
  const {width,height} = canvas;
  const balance = measure(bench);
  const g = hullGeometry(width,height,balance.draft);
  const ctx = canvas.getContext('2d');
  const tilt = testHeel(balance,bench.angle);
  waterline(ctx,width,height,g);
  ctx.save();ctx.translate(g.center,g.floor);ctx.rotate(tilt.angle*3);ctx.translate(-g.center,-g.floor);
  body(ctx,g);
  for (const [side,level,color] of [[-1,balance.heavy,ink],[1,balance.light,cyan]]) {
    const spot = g.center+side*g.scale*.9;
    ctx.strokeStyle=brass;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(spot,g.deck-12);ctx.lineTo(spot,g.floor-4);ctx.stroke();
    for (const mark of [3,2,1,.5]) {
      const y = g.floor-mark*g.scale;
      ctx.beginPath();ctx.moveTo(spot-7,y);ctx.lineTo(spot+7,y);ctx.stroke();
    }
    ctx.fillStyle=color;ctx.fillRect(spot-15,g.floor-level*g.scale-10,30,20);
  }
  ctx.fillStyle=brass;
  for(let i=0;i<bench.plugs;i++) ctx.fillRect(g.center+(i===0?-22:6),g.floor-g.scale*.5-7,16,14);
  ctx.restore();
  ctx.fillStyle=ink;ctx.font='15px monospace';ctx.fillText(`0° REFERENCE   /   ${tilt.direction.toUpperCase()}`,16,height-14);
}

export function benchCsv(bench) {
  const keys = ['step','op','heavy','light','plugs','moves','weight','moment','draft','kb','bm','kg','gm','angle','torque','direction'];
  return [keys.join(','),...bench.history.map(row=>keys.map(key=>row[key]).join(','))].join('\n')+'\n';
}
