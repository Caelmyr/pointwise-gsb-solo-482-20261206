import {tanks} from './stock.mjs';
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

export function trayCsv(tray) {
  const lines = tray.readings.map(row=>[tray.ship.key,row.step,row.serial,row.field,row.value??''].join(','));
  return ['ship,order,tray,mark,value',...lines].join('\n')+'\n';
}
