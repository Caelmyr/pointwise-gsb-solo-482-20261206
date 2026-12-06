# Keel Table — square-barge stability teaching bench

A normalized small-angle stability model (water density and g normalized).
The hull is a square box barge: length = beam = 4, mass 20, own vertical
moment 32. The box-shaped center of buoyancy sits at half the draft, the
transverse waterplane second moment is L·B³/12, and restoring torques keep
their sign.

## Run

```bash
python3 -m http.server 8000     # from the project root
# open http://localhost:8000
```

Tests and the handoff generator run on Node 18+ without a server:

```bash
node --test                          # full suite (50 tests)
node scripts/generate-handoff.mjs    # rebuilds artifacts/
```

## Modules

| File | Role |
| --- | --- |
| `src/stock.mjs` | Hull, rail detents, boxes, plugs, cradles, trays, rule limits |
| `src/hydro.mjs` | Solid mass/moment, floating balance (draft, KB, BM, KG, GM), signed heel torque |
| `src/bench.mjs` | Per-detent fitting actions, fitting quota, dry rating (draft ≤ 5/2, GM ≥ 1/10) |
| `src/orders.mjs` | Enumeration of every reachable high-cradle fitting, Pareto frontier, named work orders, half-way checkpoint |
| `src/receiving.mjs` | Tray marks, rigid liquid estimate, open free-surface correction, corrected-GM verdict (≥ 1/8), certificates |
| `src/archive.mjs` | Replayable event log, save/reopen (v2 reads old v1 files), work-order adoption |
| `src/record.mjs` | Original upright waterline card, tank view drawing, bench CSV |
| `src/app.mjs` | Browser wiring |

## Shift rules encoded

- Start on the pristine **high** cradle with no plugs. Boxes only move one
  rail detent downward; solid plugs fit one at a time on the empty base,
  two sockets maximum. At most four fitting moves; small-angle heel tests
  cost no moves.
- A work order is adoptable only when it is compliant and not dominated by
  another compliant fitting (no other layout is simultaneously
  shallower/equal and stiffer/equal with one strict gain).
- When the same (draft, GM) reading has two physical fittings, both real
  layouts are named on the ticket.
- Receiving first computes the rigid GM from actual liquid mass and
  vertical center, then subtracts the open free-surface effect
  `(L·B³/12) / total weight`. Zero liquid depth means no free surface; an
  unreadable depth leaves the verdict pending. A changed ship, changed
  tray or unfinished read never reuses an old signature.

## Artifacts (`artifacts/`, rebuilt by the generator)

- `handoff-report.html` — full shift narrative, open in any browser.
- `cradle-heel-checks.csv` — high/low cradles, both-side signed disturbances.
- `work-orders.csv`, `rejected-dominated.csv` — Pareto tickets and refused fittings.
- `checkpoint-halfway.json` — saved half-way fitting state (reopenable in the app).
- `adopted-wo-a-full.json`, `adopted-wo-a-bench.csv` — the sealed dry witness.
- `checkpoint-receiving-{narrow,wide}.json` — mid-read save/reopen evidence.
- `receipt-NT-042.html/.csv` (ACCEPT) and `receipt-WT-018.html/.csv` (REJECT) —
  two independent receiving certificates against the same sealed dry ship.
- `branch-covered-pending.json`, `branch-dry-no-free-surface.json` — pending
  and zero-depth branches.
