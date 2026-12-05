import {detents,mounts,plug,rule} from './stock.mjs';
import {floating,solid,testHeel} from './hydro.mjs';

export function mount(id) {
  if (!Object.hasOwn(mounts,id)) throw new RangeError('Unknown cargo mounting cradle.');
  return {origin:id,heavy:mounts[id],light:mounts[id],plugs:0,moves:0,angle:0,history:[]};
}

export function measure(bench) {
  return {...floating(solid(bench)),heavy:detents[bench.heavy],light:detents[bench.light],plugs:bench.plugs,moves:bench.moves};
}

export function action(bench,op) {
  let next;
  if (op === 'port' || op === 'starboard' || op === 'upright') {
    next = {...bench,angle:{port:-rule.heel,starboard:rule.heel,upright:0}[op]};
  } else {
    if (bench.moves === rule.steps) throw new RangeError('The four fitting moves are spent.');
    if (op === 'plug' && bench.plugs < plug.count) next = {...bench,plugs:bench.plugs+1};
    if ((op === 'heavy' || op === 'light') && bench[op] < detents.length-1) next = {...bench,[op]:bench[op]+1};
    if (!next) throw new RangeError('No lower detent or free plug socket for this fitting.');
    next = {...next,moves:bench.moves+1,angle:0};
  }
  const balance = measure(next);
  const tilt = testHeel(balance,next.angle);
  return {...next,history:[...bench.history,{step:bench.history.length+1,op,...balance,...tilt}]};
}

export function rated(bench) {
  const result = measure(bench);
  return result.draft <= rule.draft && result.gm >= rule.gm;
}
