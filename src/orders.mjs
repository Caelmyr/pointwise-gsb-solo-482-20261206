import {detents, plug, rule} from './stock.mjs';
import {measure, mount} from './bench.mjs';
import {action} from './bench.mjs';

const EPS = 1e-12;

export function arrangementKey(order) {
  return `${order.heavy}|${order.light}|${order.plugs}`;
}

// Every final arrangement reachable from the pristine high cradle within the
// fitting quota: boxes only travel one rail detent downward, plugs fit one at a
// time on the empty base.
export function enumerateOrders() {
  const found = new Map();
  const walk = (heavy, light, plugs, moves, sequence) => {
    const key = `${heavy}|${light}|${plugs}`;
    if (!found.has(key)) {
      found.set(key, {heavy, light, plugs, moves, sequence, alternatives: []});
    } else {
      const known = found.get(key);
      const signature = sequence.join('>');
      if (sequence.length === known.sequence.length &&
          known.sequence.join('>') !== signature &&
          !known.alternatives.some(route => route.join('>') === signature)) {
        known.alternatives.push([...sequence]);
      }
    }
    if (moves === rule.steps) return;
    if (heavy < detents.length - 1) {
      walk(heavy + 1, light, plugs, moves + 1, [...sequence, 'heavy']);
    }
    if (light < detents.length - 1) {
      walk(heavy, light + 1, plugs, moves + 1, [...sequence, 'light']);
    }
    if (plugs < plug.count) {
      walk(heavy, light, plugs + 1, moves + 1, [...sequence, 'plug']);
    }
  };
  walk(0, 0, 0, 0, []);
  return [...found.values()].map(order => {
    const bench = {...mount('high'), heavy: order.heavy, light: order.light,
      plugs: order.plugs, moves: order.moves};
    return {...order, balance: measure(bench)};
  });
}

export function isCompliant(order) {
  return order.balance.draft <= rule.draft + EPS && order.balance.gm >= rule.gm - EPS;
}

// A dominates B when it is no worse on both marks and strictly better on one.
export function dominates(candidate, other) {
  const a = candidate.balance;
  const b = other.balance;
  const noWorse = a.draft <= b.draft + EPS && a.gm >= b.gm - EPS;
  const strictlyBetter = a.draft < b.draft - EPS || a.gm > b.gm + EPS;
  return noWorse && strictlyBetter;
}

// Only compliant arrangements count, and a compliant arrangement is rejectable
// when another compliant one dominates it.
export function eligibleOrders(orders = enumerateOrders()) {
  const compliant = orders.filter(isCompliant);
  return compliant
    .filter(order => !compliant.some(other => other !== order && dominates(other, order)))
    .sort((a, b) => (a.balance.draft - b.balance.draft) || (b.balance.gm - a.balance.gm));
}

export function rejectedOrders(orders = enumerateOrders()) {
  const eligible = new Set(eligibleOrders(orders).map(arrangementKey));
  return orders.filter(order => isCompliant(order) && !eligible.has(arrangementKey(order)));
}

// Group arrangements that produce the identical (draft, GM) reading through
// different physical fittings, so each real layout can be named separately.
export function readingGroups(orders = enumerateOrders()) {
  const groups = new Map();
  for (const order of orders) {
    const key = `${order.balance.draft.toFixed(9)}|${order.balance.gm.toFixed(9)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(order);
  }
  return [...groups.values()].filter(group => group.length > 1);
}

export function sameReadingAlternatives(order, orders = enumerateOrders()) {
  const self = arrangementKey(order);
  return orders.filter(other => arrangementKey(other) !== self &&
    Math.abs(other.balance.draft - order.balance.draft) < EPS &&
    Math.abs(other.balance.gm - order.balance.gm) < EPS);
}

// The named shift tickets. Each is checked against the real enumeration before use.
export const canonical = Object.freeze([
  Object.freeze({id: 'WO-A', title: 'Shallowest draft, rail moves only', heavy: 2, light: 2, plugs: 0}),
  Object.freeze({id: 'WO-B', title: 'One solid plug, middle trade', heavy: 2, light: 1, plugs: 1}),
  Object.freeze({id: 'WO-C', title: 'Two solid plugs, largest GM margin', heavy: 2, light: 0, plugs: 2}),
]);

export function resolveCanonical(orders = enumerateOrders()) {
  const byKey = new Map(orders.map(order => [arrangementKey(order), order]));
  return canonical.map(spec => {
    const order = byKey.get(arrangementKey(spec));
    if (!order || !isCompliant(order)) throw new RangeError(`Canonical ticket ${spec.id} is not a reachable compliant fitting.`);
    return {...order, id: spec.id, title: spec.title};
  });
}

export function findOrder(id, orders = enumerateOrders()) {
  const spec = canonical.find(item => item.id === id);
  if (!spec) throw new RangeError('Unknown work order identifier.');
  const order = orders.find(item => item.heavy === spec.heavy && item.light === spec.light && item.plugs === spec.plugs);
  if (!order) throw new RangeError(`Work order ${id} cannot be reached inside the fitting quota.`);
  return {...order, id: spec.id, title: spec.title};
}

// Adoption is only legal from the untouched high cradle with no plugs.
export function adoptOrder(bench, id) {
  if (bench.origin !== 'high' || bench.heavy !== 0 || bench.light !== 0 ||
      bench.plugs !== 0 || bench.moves !== 0) {
    throw new RangeError('Adopt a ticket only from the pristine high cradle with no plugs.');
  }
  const order = findOrder(id);
  return order.sequence.reduce((state, op) => action(state, op), bench);
}

export function checkpoint(bench) {
  return {
    origin: bench.origin,
    heavyDetent: bench.heavy,
    lightDetent: bench.light,
    heavyHeight: detents[bench.heavy],
    lightHeight: detents[bench.light],
    plugs: bench.plugs,
    movesSpent: bench.moves,
    movesRemaining: rule.steps - bench.moves,
    plugSocketsFree: plug.count - bench.plugs,
  };
}
