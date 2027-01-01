# Re-review: PR #419 "literal-object type fast path" (post-fix)

- **Reviewer:** Vibe Byte session `typecheck-literal-v2-review` (fresh independent re-review)
- **Date:** 2027-01-01
- **PR:** https://github.com/gvergnaud/ts-pattern/pull/419 (draft)
- **Head reviewed:** `3bbca1dc4bdcd4493dd4c68f7870c292165e1d3b` (re-fetched; unchanged during review)
- **Previous rejected head:** `480f97a68bbbfb8f7fd56c1b1e4bac9bb86b6815`
- **PR base (branch point):** `95653eadfb200bd864577b5f92f36c84fa23356e`
- **Latest main:** `529fbf47b589d232871c2cc54b63bd193ccc70d3` (re-fetched; unchanged during review)
- **Verdict: GO** — no blocking findings. 5 non-blocking observations below.

## 1. Actual diff inspected

PR diff (`95653ea...3bbca1d`) touches exactly 3 files, +74/−1:

- `src/types/InvertPattern.ts` — adds internal (non-exported) `AllLiteralPrimitives<p>` guard and a fast path in `InvertPatternForExcludeInternal`'s plain-object branch: when the guard passes, returns `i extends object ? [keyof p & keyof i] extends [never] ? empty : { readonly [k in keyof p]: p[k] } : empty` instead of the input-dependent baseline mapped type.
- `tests/exhaustive-match.test.ts` — 2 new public `.exhaustive()` regressions (optional `undefined` / optional `null` pattern variables, with runtime controls).
- `tests/invert-pattern.test.ts` — required-`never` regression (`InvertPatternForExclude<{a: never}, {a: string}>` = `Readonly<{a?: undefined}>`) + an intersection no-common-keys case.

Incremental fix (`480f97a...3bbca1d`) is one normal fast-forward commit changing only the guard (`-?` modifier, `{} extends Pick<p,k>` optional rejection, `[p[k]] extends [never]` rejection), its comment, and the new tests. No accidental changes; no changes to `src/match.ts`, `src/patterns.ts`, or any runtime code. (The `match.ts`/`patterns.ts` deltas seen when diffing against latest `main` are PR #406 commits on main, not PR changes.)

## 2. Original blocker reproduced (all three trees)

Test: `match(input).with(pattern, ...).exhaustive()` with `input: {a: undefined} | {}` and `pattern: {a?: undefined}` (and the `null` analogue), using `@ts-expect-error` on `.exhaustive()` plus runtime assertions.

| Tree | Type-level | Runtime (present key / absent key) |
|---|---|---|
| main `529fbf4` | `.exhaustive()` **errors** (correct) | returns `true` / throws `NonExhaustiveError` |
| old head `480f97a` | `.exhaustive()` **does not error** — `Unused '@ts-expect-error'` at both cases → **false exhaustiveness confirmed** | returns `true` / throws `NonExhaustiveError` (type/runtime inconsistency = the soundness bug) |
| new head `3bbca1d` | `.exhaustive()` **errors** (correct, matches baseline) | returns `true` / throws `NonExhaustiveError` |

Required `never`: old head inverted `{a: never}` to `{readonly a: never}` (baseline: `{readonly a?: undefined}`); new head restores the baseline result. Mechanism confirmed: the old homomorphic guard mapped type preserved `?`, so optional `undefined`/`null` keys (for which `IsLiteral` is `true`) yielded `false extends true | undefined` → guard passed; and `IsLiteral<never>` is `true` (never extends everything), so required `never` passed too. The new guard's `-?` + explicit `{} extends Pick<p,k>` + `[p[k]] extends [never]` close both holes.

## 3. Independent type-equivalence matrix (74 cases)

Compiler-API type printer (`checker.typeToString`, tsc 5.9.2) over 74 `InvertPatternForExclude` / `InvertPattern` cases: required/optional `null`/`undefined`/`never`/`any`/`unknown`, wide and literal unions, branded literals (`string & {__brand}`), unique symbols, bigints, missing keys, no-common-keys, index signatures, matchers (`GuardP`, `OptionalP`, `ArrayP`), nested objects, tuples/variadic tuples, `AndP`/`OrP` reducers, mixed object/non-object input unions, `i = any`/`unknown`/`never`, readonly modifiers, multi-member input unions.

- **new head vs latest main: 10 differing cases, all duplicate-union-member collapses** (e.g. `{readonly a: "x"} | {readonly a: "x"}` → `{readonly a: "x"}`; an `OrP` case `{a:"x"}|{a:"x"}|{a:"y"}|{a:"y"}` → `{a:"x"}|{a:"y"}`). Union-member dedup is semantically identity-preserving (assignability-based exclusion is unaffected). **Zero** modifier, value, or optionality differences.
- **old head vs latest main:** the same collapses **plus** 4 soundness deviations (optional `undefined`/`null` optionality preserved; required `never` → `never`; mixed optional case) — confirming exactly what the fix addresses.
- `Expect<Equal<...>>` assertions on the subtle modifier cases (baseline inverts `{a?: undefined}` to **required** `{readonly a: undefined}`, `{a?: null}` to `{readonly a: null | undefined}`, and required `{a: never}` to **optional** `{readonly a?: undefined}`) fail/pass identically on main and new head.
- Public-API integration tests (multi-pattern `.with` chains with handler-param `Expect<Equal>` assertions, duplicate-literal exclusion, optional-`null` pattern not falsely excluding the absent-key member, `.exhaustive()`): compile and pass identically on main, new head, and the combined tree.

## 4. Independent mutation checks (new head, tsc 5.9.2, full `tests/` type-check)

| Mutation | Errors | Caught at | Author's claim |
|---|---|---|---|
| optional guard removed | 2 | `exhaustive-match.test.ts:1140`, `:1155` (unused `@ts-expect-error`) | 2 at same lines ✓ |
| `-?` modifier + optional guard removed | 2 | same | 2 ✓ |
| `-?` modifier removed alone | 0 | nothing — redundant given the explicit `Pick` check (verified identical across all 74 matrix cases) | not claimed |
| never guard removed | 1 | `invert-pattern.test.ts:245` | 1 ✓ |
| common-keys guard removed | 1 | `invert-pattern.test.ts:240` | 1 ✓ |
| fast path returns `empty` | 63 | many | 63 ✓ |
| values widened to `unknown` | 194 | many | 194 ✓ |
| always-true `IsLiteral` | 85 | many | 88 (author's combined tree; consistent) |
| **any guard removed** | **0** | **nothing — coverage gap, see Observation 1** | not claimed |

Pristine source restored after each run (post-restore count: 0).

## 5. Builds, compilers, jest, dist

- **tsc 5.9.2** (pinned): source / tests / compile-time benchmarks all 0 errors on new head and on the combined tree.
- **TypeScript 7.1.2 (native)** and **tsrs 7.1.1**: source / tests / compile-time all pass on new head and combined tree.
- **jest:** new head 55 suites / **533** tests; latest main 55 / **535**; combined 55 / **539** — all pass, all match the PR description.
- **build:** passes on base `95653ea`, new head, latest main, combined.
- **dist vs own base (`95653ea`):** `index.js`, `index.cjs`, `index.umd.js` and all maps **byte-identical**; only `types/InvertPattern.d.ts` / `.d.cts` differ (the guard + fast path only; `AllLiteralPrimitives` is not exported; `index.d.ts`/`index.d.cts` and all other declarations identical).
- **dist combined vs latest main:** JS/CJS/UMD/maps **byte-identical**; only `InvertPattern.d.ts`/`.d.cts` differ. Runtime is unchanged.
- **Trial merge** of `3bbca1d` onto latest main `529fbf4` in scratch: clean, no conflicts, only the 3 expected files; combined tree passes all of the above plus the blocker repro and the 74-case matrix (same 10 intended collapses only).

## 6. Instantiation counts (independent, `--extendedDiagnostics`)

| Compiler | Suite | Latest main | Combined | Reduction | New head | Base `95653ea` |
|---|---|---:|---:|---:|---:|---:|
| tsc 5.9.2 | tests | 3,633,892 | 3,383,484 | 250,408 (**6.891%**) | 3,366,607 | 3,617,735 |
| tsc 5.9.2 | compile-time | 604,368 | 500,290 | 104,078 (**17.221%**) | 500,237 | 604,315 |
| TS 7.1.2 / tsrs 7.1.1 | tests | 3,801,757 | 3,547,209 | 254,548 (**6.696%**) | 3,512,201 | 3,764,275 |
| TS 7.1.2 / tsrs 7.1.1 | compile-time | 696,443 | 592,376 | 104,067 (**14.943%**) | 592,321 | 696,385 |

Every number and percentage matches the PR description's table exactly.

## 7. Security lens (type soundness)

- **False exhaustiveness:** the original blocker is verifiably fixed (Section 2); optional `null`/`undefined`, optional keys generally, required `never`, `any`, `unknown`, matchers, nested objects, arrays all fall back to the baseline path, which my 74-case matrix shows is behavior-identical to latest main.
- **Over/under-exclusion:** for qualifying patterns (all required, non-`any`, non-`never` literal primitives) the baseline per-member inversion always yields `p[k]` for every key (literals invert to themselves regardless of input member; missing keys fall back to `InvertPatternInternal<p[k], unknown>` = `p[k]`), so the `i`-independent fast-path mapped type equals the baseline result member-by-member; the only delta is dedup of identical union members, which cannot change assignability-based exclusion. The `[keyof p & keyof i] extends [never] ? empty` structure (including `empty = unknown` in intersection reducers) is preserved verbatim.
- **Runtime attack surface:** none — dist JS byte-identical.
- **Guard bypass surface:** index signatures, symbol/number keys, branded primitives, union patterns, mixed input unions all probed (matrix C12, C31, C48–C52, C66–C68, C70–C75); all match baseline.

## 8. Architecture lens

- **Public API/declarations:** no new exports; public entry declarations byte-identical; the fast path is internal to `InvertPatternForExcludeInternal`.
- **Maintainability:** the guard is one self-contained internal type with an explanatory comment; the fast path deliberately mirrors the baseline branch's common-keys/empty structure. The comment documenting the instantiation-cache rationale is accurate.
- **Cross-compiler:** tsc 5.9.2, TS 7.1.2 native, tsrs 7.1.1 all pass the full type-test suite (which includes compiler-agnostic assertions from PR #418) on both the new head and the combined tree.
- **Remaining union identity changes:** duplicate-member collapse in inverted-for-exclude unions only; handler-inference path (`InvertPattern`) untouched (matrix C35–C40, C64–C65 identical). Acceptable and documented in the PR description.

## 9. Automated reviews / mergeability

- PR state: draft, OPEN, `mergeable: MERGEABLE`, `mergeStateStatus: CLEAN`; head `3bbca1d` re-verified unchanged; latest main re-verified at `529fbf4`.
- Check runs: none configured on this repo (0 check runs on the head commit). Review threads: 0 reviews, 0 issue comments. No cubic runs exist.
- Branch is based on `95653ea`, 3 commits behind latest main (PR #406); trial merge is clean and the combined tree passes everything, so this is not a blocker.

## Blocking findings

**None.**

## Non-blocking observations

1. **`any`-guard is load-bearing but untested.** Removing `0 extends 1 & p[k] ? false` from `AllLiteralPrimitives` changes `InvertPatternForExclude<{a: any}, {a: string}>` from `{readonly a: string}` (input-dependent, baseline) to `{readonly a: any}` (constant) — a potential false-exhaustiveness vector — and the full test suite reports **0 errors**. Suggest adding a regression test for `any` pattern properties (the guard itself is present and correct in the PR).
2. **`-?` is redundant** with the explicit `{} extends Pick<p, k>` optional-key rejection: removing it alone changes nothing across all 74 matrix cases and produces 0 test errors. Harmless defense-in-depth; no action needed.
3. **"Prettier passed" is imprecise.** Repo-wide `prettier --check` fails on 3 pre-existing files on latest main (`src/internals/helpers.ts`, `src/types/index.ts`, `tests/match-pattern-fast-paths.test.ts`) and 4 on the PR base (adds `src/patterns.ts`, which latest main has since fixed via PR #406). The PR's own 3 changed files are prettier-clean.
4. **PR description's mutation count for always-true `IsLiteral` (88)** was measured on the combined tree; I measured 85 on the new head — consistent with tree differences, not a discrepancy.
5. **Branch is 3 commits behind latest main.** Merges cleanly (verified), but marking ready should ideally follow a rebase or a fresh combined-tree run by the author.

## Next step

Safe to mark ready for review / merge from a correctness, security, and architecture standpoint. Optional before merge: add the `any`-property regression test (Observation 1) and rebase onto latest main (Observation 5).

## Reproducibility

All checks were run from fresh worktrees of `529fbf4` (main), `95653ea` (base), `480f97a` (old head), `3bbca1d` (new head), a scratch `--no-ff --no-commit` merge of `3bbca1d` onto `529fbf4` (combined), and a scratch mutation tree. Compilers: repo-pinned tsc 5.9.2, `typescript@7.1.2` (native), `tsrs@7.1.1`. No artifacts from the previous review were used.
