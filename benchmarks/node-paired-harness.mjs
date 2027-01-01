// Paired interleaved runtime benchmark harness for ts-pattern.
// Loads TWO builds in the same process and interleaves measurements
// to control for machine variance on shared VMs.
// Usage: node node-paired-harness.mjs <baseline-dist/index.js> <optimized-dist/index.js> [runs] [iterations] [mode]
// mode: "hoisted" (patterns built once, default) or "inline" (patterns built per call, like benchmarks/*.ts)

const baselinePath = process.argv[2];
const optimizedPath = process.argv[3];
const RUNS = parseInt(process.argv[4] || '7', 10);
const N = parseInt(process.argv[5] || '100000', 10);
const MODE = process.argv[6] || 'hoisted';

if (!baselinePath || !optimizedPath) {
  console.error('Usage: node node-paired-harness.mjs <baseline.js> <optimized.js> [runs] [iterations] [hoisted|inline]');
  process.exit(1);
}

const base = await import(baselinePath);
const opt = await import(optimizedPath);

// Each factory receives {match, P} and returns a zero-arg closure.
// In "hoisted" mode, patterns and inputs are built once outside the returned closure.
// In "inline" mode, patterns are rebuilt on every call (mirrors benchmarks/*.ts).
const workloadFactories = {
  // Nested objects, 3 patterns + .otherwise (mirrors benchmarks/nested-objects.ts)
  nestedObjectsA: ({ match, P }) => {
    const input = { type: 'a', value: { x: 1.5, y: 2.5 } };
    if (MODE === 'hoisted') {
      const p1 = { type: 'a', value: { x: P.number, y: P.number } };
      const p2 = { type: 'b', value: [1, ...P.array(P.number)] };
      const p3 = { type: 'c', name: P.string, age: P.number };
      const h = () => '1';
      return () => match(input).with(p1, h).with(p2, h).with(p3, h).otherwise(h);
    }
    return () => match(input)
      .with({ type: 'a', value: { x: P.number, y: P.number } }, () => '1')
      .with({ type: 'b', value: [1, ...P.array(P.number)] }, () => '2')
      .with({ type: 'c', name: P.string, age: P.number }, () => '3')
      .otherwise(() => '4');
  },
  nestedObjectsB: ({ match, P }) => {
    const input = { type: 'b', value: [1, 2, 3, 4] };
    if (MODE === 'hoisted') {
      const p1 = { type: 'a', value: { x: P.number, y: P.number } };
      const p2 = { type: 'b', value: [1, ...P.array(P.number)] };
      const p3 = { type: 'c', name: P.string, age: P.number };
      const h = () => '1';
      return () => match(input).with(p1, h).with(p2, h).with(p3, h).otherwise(h);
    }
    return () => match(input)
      .with({ type: 'a', value: { x: P.number, y: P.number } }, () => '1')
      .with({ type: 'b', value: [1, ...P.array(P.number)] }, () => '2')
      .with({ type: 'c', name: P.string, age: P.number }, () => '3')
      .otherwise(() => '4');
  },
  nestedObjectsC: ({ match, P }) => {
    const input = { type: 'c', age: 42, name: 'acdfl' };
    if (MODE === 'hoisted') {
      const p1 = { type: 'a', value: { x: P.number, y: P.number } };
      const p2 = { type: 'b', value: [1, ...P.array(P.number)] };
      const p3 = { type: 'c', name: P.string, age: P.number };
      const h = () => '1';
      return () => match(input).with(p1, h).with(p2, h).with(p3, h).otherwise(h);
    }
    return () => match(input)
      .with({ type: 'a', value: { x: P.number, y: P.number } }, () => '1')
      .with({ type: 'b', value: [1, ...P.array(P.number)] }, () => '2')
      .with({ type: 'c', name: P.string, age: P.number }, () => '3')
      .otherwise(() => '4');
  },
  // Tuple + variadic: [P.string, ...P.array(P.number)]
  variadicTuple: ({ match, P }) => {
    const input = ['hello', 1, 2, 3, 4, 5];
    if (MODE === 'hoisted') {
      const p = [P.string, ...P.array(P.number)];
      const h = () => 'match';
      return () => match(input).with(p, h).otherwise(h);
    }
    return () => match(input)
      .with([P.string, ...P.array(P.number)], () => 'match')
      .otherwise(() => 'no');
  },
  // Non-variadic tuple
  nonVariadicTuple: ({ match, P }) => {
    const input = ['hello', 42, true];
    if (MODE === 'hoisted') {
      const p = [P.string, P.number, P.boolean];
      const h = () => 'match';
      return () => match(input).with(p, h).otherwise(h);
    }
    return () => match(input)
      .with([P.string, P.number, P.boolean], () => 'match')
      .otherwise(() => 'no');
  },
  // Selection-free object (deep)
  selectionFreeObject: ({ match, P }) => {
    const input = { name: 'Gabriel', age: 30, address: { city: 'Paris', zip: '75001' } };
    if (MODE === 'hoisted') {
      const p = { name: P.string, age: P.number, address: { city: P.string, zip: P.string } };
      const h = () => 'match';
      return () => match(input).with(p, h).otherwise(h);
    }
    return () => match(input)
      .with({ name: P.string, age: P.number, address: { city: P.string, zip: P.string } }, () => 'match')
      .otherwise(() => 'no');
  },
  // P.select control (same shape as selectionFree but with selections)
  selectControl: ({ match, P }) => {
    const input = { name: 'Gabriel', age: 30 };
    if (MODE === 'hoisted') {
      const p = { name: P.select('n'), age: P.select('a') };
      const h = ({ n, a }) => n + a;
      const o = () => 'no';
      return () => match(input).with(p, h).otherwise(o);
    }
    return () => match(input)
      .with({ name: P.select('n'), age: P.select('a') }, ({ n, a }) => n + a)
      .otherwise(() => 'no');
  },
  // 10-literal match
  tenLiterals: ({ match }) => {
    const input = 7;
    if (MODE === 'hoisted') {
      const h = () => 'x';
      return () => match(input)
        .with(0, h).with(1, h).with(2, h).with(3, h).with(4, h)
        .with(5, h).with(6, h).with(7, h).with(8, h).with(9, h)
        .exhaustive();
    }
    return () => match(input)
      .with(0, () => 'zero').with(1, () => 'one').with(2, () => 'two')
      .with(3, () => 'three').with(4, () => 'four').with(5, () => 'five')
      .with(6, () => 'six').with(7, () => 'seven').with(8, () => 'eight')
      .with(9, () => 'nine')
      .exhaustive();
  },
  // Nested select
  nestedSelect: ({ match, P }) => {
    const input = { type: 'a', value: { x: 1.5, y: 2.5 } };
    if (MODE === 'hoisted') {
      const p = { type: 'a', value: { x: P.select('x'), y: P.select('y') } };
      const h = ({ x, y }) => x + y;
      const o = () => 0;
      return () => match(input).with(p, h).otherwise(o);
    }
    return () => match(input)
      .with({ type: 'a', value: { x: P.select('x'), y: P.select('y') } }, ({ x, y }) => x + y)
      .otherwise(() => 0);
  },
};

// Build closures for both versions
const baseFns = {}, optFns = {};
for (const [name, factory] of Object.entries(workloadFactories)) {
  baseFns[name] = factory(base);
  optFns[name] = factory(opt);
}

// Warmup both
for (const name of Object.keys(workloadFactories)) {
  for (let i = 0; i < 20000; i++) { baseFns[name](); optFns[name](); }
}

// Paired interleaved measurement: alternate which version goes first each run
const baseSamples = {}, optSamples = {};
for (const name of Object.keys(workloadFactories)) { baseSamples[name] = []; optSamples[name] = []; }

for (let r = 0; r < RUNS; r++) {
  for (const name of Object.keys(workloadFactories)) {
    const order = r % 2 === 0 ? [['base', baseFns[name]], ['opt', optFns[name]]] : [['opt', optFns[name]], ['base', baseFns[name]]];
    for (const [tag, fn] of order) {
      const start = process.hrtime.bigint();
      for (let i = 0; i < N; i++) fn();
      const end = process.hrtime.bigint();
      const ns = Number(end - start) / N;
      (tag === 'base' ? baseSamples : optSamples)[name].push(ns);
    }
  }
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const report = {};
for (const name of Object.keys(workloadFactories)) {
  const b = median(baseSamples[name]);
  const o = median(optSamples[name]);
  report[name] = {
    baseline_median_ns: +b.toFixed(1),
    optimized_median_ns: +o.toFixed(1),
    change_pct: +(((o - b) / b) * 100).toFixed(1),
    baseline_spread: [+Math.min(...baseSamples[name]).toFixed(1), +Math.max(...baseSamples[name]).toFixed(1)],
    optimized_spread: [+Math.min(...optSamples[name]).toFixed(1), +Math.max(...optSamples[name]).toFixed(1)],
  };
}

console.log(JSON.stringify({ mode: MODE, runs: RUNS, iterations: N, results: report }, null, 2));
