import {action,measure,mount,rated} from './bench.mjs';
import {readTray,setTray} from './receiving.mjs';
import {findOrder} from './orders.mjs';

export const storage = 'keel-table/bench/v1';
const version = 'keel-table/bench/v2';
const actionLimit = 300;

export function start(origin,id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(id)) throw new TypeError('Invalid ship identifier.');
  return {bench:mount(origin),origin,id,ship:null,tray:null,events:[],adopted:null};
}

export function perform(session,event) {
  if (!Array.isArray(event) || typeof event[0] !== 'string' ||
      event.length !== (event[0] === 'dock' || event[0] === 'adopt' ? 2 : 1)) {
    throw new TypeError('Unrecognized bench record.');
  }
  if (session.events.length >= actionLimit) throw new RangeError('Remount before recording more than 300 actions.');
  const [op,arg] = event;
  if (op === 'adopt') {
    const order = findOrder(arg);
    const bench = order.sequence.reduce((current,step)=>action(current,step),session.bench);
    return {...session,bench,ship:null,tray:null,adopted:arg,
      events:[...session.events,['adopt',arg]]};
  }
  let state;
  if (op === 'dock') {
    if (!rated(session.bench)) throw new RangeError('Fit the dry hull within its marks before docking.');
    const ship = session.ship ?? {key:`${session.id}-${session.bench.heavy}${session.bench.light}${session.bench.plugs}`,
      balance:measure(session.bench)};
    state = {...session,ship,tray:setTray(ship,arg)};
  } else if (op === 'read') {
    if (!session.tray) throw new RangeError('Dock a tray before measuring it.');
    state = {...session,tray:readTray(session.tray)};
  } else {
    const bench = action(session.bench,op);
    const modified = bench.moves !== session.bench.moves;
    state = {...session,bench,ship:modified?null:session.ship,tray:modified?null:session.tray};
  }
  return {...state,events:[...session.events,[...event]]};
}

export function serialize(session) {
  return JSON.stringify({version,origin:session.origin,id:session.id,
    events:session.events},null,2)+'\n';
}

export function reopen(text) {
  const record = JSON.parse(text);
  if (![version,'keel-table/bench/v1'].includes(record?.version) || !Array.isArray(record.events) || record.events.length > actionLimit) {
    throw new TypeError('Open a Keel Table bench file with at most 300 actions.');
  }
  return record.events.reduce(perform,start(record.origin,record.id));
}
