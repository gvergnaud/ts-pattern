# Independent review — PR #390 "fix: initialize selections for empty Maps and Sets"

**Verdict: NEEDS CHANGES** — one blocking issue (runtime performance regression on populated
collections, with a proven drop-in remedy). Correctness, security, and architecture lenses pass.

- Reviewed head: `bf905c170304bc9813c4d9e7e5c7774ea29cd493` (`lfhwnqe/ts-pattern` branch `fix/empty-map-set-selections`) — re-fetched and verified.
- Reviewed base: `529fbf47b589d232871c2cc54b63bd193ccc70d3` (`origin/main`, re-fetched; equals the merge-base, so the PR is cleanly rebased on the #406 merge).
- Diff verified: exactly 3 files — `src/patterns.ts` (+12/−2, set + map matchers only), `tests/maps.test.ts` (+50), `tests/sets.test.ts` (+34). `src/match.ts` is byte-identical to main, as required.

---

## 1. Correctness lens — PASS

Method: a 44-scenario differential harness run against compiled builds of main, the PR head, and a
scratch alternative (section 4), comparing full handler-facing value graphs (prototypes, own keys,
property descriptors, array contents) plus errors.

- **The bug is real and the fix works.** On main, empty `P.set`/`P.map` with `P.select` hand the
  original collection to the handler (e.g. an empty `Set` where the type says `{ values: string[] }`).
  All 5 new test cases fail on main; on the PR head they pass and the handler receives the selection
  arrays. Inferred handler types were extracted with tsc 5.9.2 and match the runtime shapes:
  `{ values: string[] }`, `string[]` (anonymous), `{ keys: string[]; values: number[] }` (both Map
  sides), `{ a: Set<string>[]; b: string[][] }` (nested), `{ __proto__: string[] }`.
- **Internal null-prototype objects never leak to handlers.** The only consumer of
  `matcher.match()` results is `matchPattern` (`src/internals/helpers.ts:39-44`), which copies entries
  key-by-key through `Object.keys(selections)` + the `select` callback. The handler-facing object is
  always `MatchExpression.with`'s own `{}` written via `setSelectionKey` (`src/match.ts`). Verified
  empirically: named selections arrive with `Object.getPrototypeOf(...) === Object.prototype`;
  anonymous selections arrive as real arrays (`Array.prototype`); `__proto__` arrives as an own,
  enumerable, writable, configurable property with the prototype intact.
- **Controls preserved:** no-selection patterns (`P.set()`, `P.set(P.string)`, `P.map()`) still hand
  the original collection by identity, on empty and populated inputs, main and PR alike.
- **Populated ordinary paths are behavior-identical** main vs PR (named, anonymous, both Map sides).
- **Union interactions:** rejected-branch rollback (post-#406) and multi-pattern `.with` show no
  selection leakage on either tree; empty set-of-union now yields `{ a: [], b: [] }` where main yielded
  the original Set — consistent with the inferred type (whose array elements include `undefined`) and
  with `P.array`'s existing empty-branch convention.
- **Nested selections:** the PR also fixes a related main bug — populated outer Set with empty inner
  Sets omitted the inner key entirely (`b` absent) although the inferred type requires it
  (`{ a: Set<string>[]; b: string[][] }`); the PR now produces `b: [[]]`.
- Symbol-keyed object fields containing set/map patterns work on the PR.

## 2. Security lens — PASS (with notes)

- **Special keys** (`__proto__`, `constructor`, `toString`, `valueOf`, `hasOwnProperty`), empty and
  populated, Set and Map, both Map sides: on the PR head every key becomes an own enumerable property
  on a handler-facing object whose prototype remains `Object.prototype`. No global pollution:
  `({}).polluted === undefined` and `Object.getPrototypeOf(Object.prototype) === null` after all
  scenarios. `JSON.stringify`, spread, `Object.keys` all behave on `__proto__`-keyed results.
- **Selection isolation:** separate match calls receive distinct arrays; mutating one result does not
  affect others; failed alternatives do not leak into later ones.
- **Main crashes on populated Set/Map with any of these keys** — `(selections[key] || []).concat is
  not a function` (TypeError) because the selector reads inherited `Object.prototype` members. The PR
  fixes this as a side effect of the null-prototype object. Positive, but undocumented in the PR
  description (scope note, non-blocking).
- **#406 interaction is load-bearing (verified empirically):** applying the PR's `patterns.ts` to a
  pre-#406 tree makes the handler-facing object's prototype get silently swapped to an Array for
  `__proto__` keys (pre-#406 `match.ts` used plain assignment). On the submitted post-#406 base this
  cannot happen — the rebase on #406 is required for the PR's security properties, and the PR's own
  `__proto__` tests would fail on a pre-#406 base. As submitted: safe.
- Non-blocking: the same special-key hazard class pre-exists on main in `P.array` (populated-path
  crash; empty-branch `__proto__` prototype swap) and `P.optional` — out of scope here, suggested as a
  follow-up issue.

## 3. Architecture lens — PASS (with observations)

- **Public API unchanged:** all `dist` `.d.ts`/`.d.cts` files are byte-identical between main and PR
  builds; only JS bundles differ. No type-signature changes.
- **Scope:** appropriately limited to the set/map matchers; does not touch `src/match.ts` or the
  record matcher addressed by #371.
- **Maintainability observation (non-blocking):** three mechanisms for special-key-safe selection
  writes now coexist — `setSelectionKey` in `match.ts`, `setSelectionKey` in `union` (`patterns.ts`),
  and `Object.create(null)` in set/map (with #371 proposing per-key `defineProperty` for records).
  Reusing the existing `setSelectionKey` helper in set/map would converge the codebase on one
  mechanism (see section 4 — the alternative does exactly this).
- **PR description staleness (non-blocking):** claims "50 suites, 470 tests" and "three regression
  tests"; actual is 55 suites / 540 tests with 5 new cases. It also discusses only compile-time
  `npm run perf`, with no runtime performance analysis despite a runtime-affecting change.

## 4. Performance lens — BLOCKING

**Method.** Paired interleaved same-process benchmark (main vs PR vs scratch alternative), 35 rounds
with rotated measurement order, median ns/op plus per-round ratio MAD; two noise controls on untouched
code paths (populated `P.array` select, literal match) bound measurement noise at ±1–2%. Node
v22.24.0. Two independent runs produced consistent numbers. Root cause confirmed directly with
`--allow-natives-syntax`: `Object.create(null)` objects **never have fast properties** (dictionary
mode from birth, even fresh), while `{}` stays fast-mode even after `defineProperty('__proto__')`.
Microbenchmark: null-proto allocation costs **2.08×** `{}`; with 1 write **1.68×**; with 2 writes
**1.55×**.

**Replication of the author's numbers (direction confirmed, magnitude workload-dependent):**

| scenario (populated) | PR vs main (run 1 / run 2) | alternative vs main |
|---|---|---|
| Set select, size 1 | +33.4% / +34.6% | +4.9% / +4.7% |
| Set no-select, size 1 | +29.4% / +27.9% | +1.8% / +1.4% |
| Map select, size 1 | +14.5% / +16.1% | +0.3% / +2.7% |
| Map no-select, size 1 | +24.9% / +26.7% | +8.1% / +4.9% |
| Set select, size 5 / 100 | +12.5% / +4.8% | +5.7% / +4.0% |
| Map select, size 100 | −0.0% | +3.8% |
| noise controls | +0.1…0.6% | +0.2…1.5% |

The author's +22%/+21%/+3%/+13% are within the range these measurements produce for different
collection sizes; the regression is real, on the hot path, and hits **no-select** patterns too
(+25–29% at size 1) where the null-prototype object is allocated and discarded — pure waste.
Empty-collection cases grow +390–658% (PR) — that initialization is intended, but the PR's
null-proto writes make it ~20–26% more expensive than necessary.

**Measured remedy (scratch only, not pushed, per instructions).** Normal `{}` + the file's existing
`setSelectionKey` helper for all writes (`defineProperty` only for `__proto__`) + an
`Object.prototype.hasOwnProperty.call`-guarded read in the populated selector. Verified
behavior-identical to the PR on all 44 differential scenarios, full jest 540/540, `npm run check`
and `npm run perf` clean. Measured: populated size-1 overhead drops from +25–35% to **+1.4–4.9%**
(noise floor), and empty-case initialization is 20–26% cheaper than the PR.

**Why blocking.** This project demonstrably holds a runtime-performance bar: #406's merge commit
records an independent runtime-performance review, #417/#398 are merged perf PRs, and
`benchmarks/node-paired-harness.mjs` exists for exactly this kind of measurement. The PR ships a
measured +25–35% hot-path regression (small collections, select and no-select) with no runtime perf
analysis in its description, while a behavior-identical alternative that removes ~85% of the
regression exists and is verified. Correctness fixes are valuable, but this regression is avoidable
at near-zero cost.

## 5. Checks reproduced (both trees unless noted)

| check | main | PR head |
|---|---|---|
| focused jest (maps+sets) | 4 existing pass; 5 new PR tests **fail** | 9/9 pass |
| full jest | 55 suites, 535/535 | 55 suites, **540/540** |
| `npm run build` (microbundle) | pass | pass |
| declarations (`.d.ts`/`.d.cts`) | — | byte-identical to main |
| `npm run check` (tsc 5.9.2, source) | pass | pass |
| `npm run perf` (tsc 5.9.2, tests) | pass | pass |
| prettier --check (changed files) | pass | pass |
| TS 7.1.2 native `tsc -p tsconfig.json` / `-p tests/tsconfig.json` | **0 diagnostics** | **0 diagnostics** |
| tsrs 7.1.1 same four runs | **0 diagnostics** | **0 diagnostics** |

**Native-compiler claim verified, not accepted at face value:** the author's "TS 7.1.2/tsrs errors in
`type-error-messages.test.ts`, pre-existing on main" did **not** reproduce. Under the repo's
canonical project configs both native compilers report zero diagnostics on both trees. Invoking the
compiler on the file directly (no project config) yields only missing-jest-globals noise,
byte-identical on both trees; swapping `typescript@7.1.2` into jest crashes ts-jest
(`ts.sys` undefined) identically on both trees before any test runs. Conclusion: the PR introduces no
native-compiler diagnostics (consistent with #406's zero-diagnostic report); the "pre-existing
errors" label is inaccurate for the canonical configs and should not be cited in the PR.

## 6. Automated reviews, mergeability, #371 impact

- **Checks:** only `cubic · AI code reviewer` (status *skipping*); the repo has no CI workflows.
  **Mergeability:** MERGEABLE / CLEAN.
- **cubic thread:** one P2 (`__proto__` not an own property in the empty branches) marked
  "Addressed in `bf9a340`" — but `bf9a340` is **not an ancestor of the current head** (the branch was
  rebased/force-pushed after that review). The fix content is present in `bf905c1`, but cubic's review
  state is stale; re-trigger cubic on the rebased head (non-blocking).
- **#371 "Fix empty record selections" (zanmlakar):** OPEN, already CONFLICTING/DIRTY on a base
  (`c92ca43`) that predates #406. Its `patterns.ts` hunk targets the **record** matcher (no textual
  overlap with this PR's set/map hunks); its `match.ts` hunk conflicts with #406's rewrite —
  pre-existing and independent of #390. This PR touches neither `match.ts` nor the record matcher, so
  it adds no new semantic conflict; #371 needs its own rebase regardless. Note #371 uses per-key
  `defineProperty` — a third special-key mechanism; converging set/map on the shared helper (section
  4) would make that rebase easier.

---

## BLOCKING

1. **Runtime performance regression on populated Set/Map matching** caused by `Object.create(null)`
   dictionary-mode allocation: +25–35% at collection size 1 (select *and* no-select), +4–13% at size
   5, diluting to 0–6% at size 100; empty-case initialization also 20–26% more expensive than
   necessary. Reproduced twice with paired interleaved runs and noise controls; root cause confirmed
   at the V8 level. A behavior-identical alternative (normal `{}` + existing `setSelectionKey` +
   own-property-guarded read) measured at +1.4–4.9% (noise floor) on the same scenarios, passes
   540/540 jest and both typechecks. Request: switch the implementation to that approach (or
   equivalent), re-run the paired benchmark, and document runtime perf in the PR description.

## Non-blocking observations

1. The PR also fixes populated-path special-key crashes (TypeError on main for
   `__proto__`/`constructor`/`toString`/`valueOf`/`hasOwnProperty`) — positive but undocumented scope
   expansion; mention it in the PR description.
2. PR description numbers are stale (50 suites/470 tests, "three" regression tests → actual 55/540,
   five) and the TS7/tsrs "pre-existing errors" claim did not reproduce (zero diagnostics on both
   trees under canonical configs).
3. cubic's "addressed" marker references `bf9a340`, no longer in the rebased branch; re-trigger
   cubic on `bf905c1`.
4. Pre-existing same-class special-key hazards in `P.array` and `P.optional` on main — suggest a
   follow-up issue.
5. Three coexisting special-key-write mechanisms (match.ts/union helper, set/map null-proto, #371
   per-key defineProperty); converging on the shared helper improves maintainability and eases
   #371's rebase.
6. Empty set-of-union initializes both branches' keys to `[]` while populated leaves the untaken
   branch `undefined` — consistent with inferred types and with `P.array`'s existing convention;
   noted for awareness only.

## Next step

Author addresses blocker 1 (scratch patch with measurements available on request; deliberately not
pushed), refreshes the PR description (perf numbers, stale test counts, native-compiler claim), and
re-triggers cubic. Re-review on the new head. No merge until the blocker is resolved.
