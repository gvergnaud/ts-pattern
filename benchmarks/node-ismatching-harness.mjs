// Microbenchmark isolating matchPattern via isMatching(pattern, value).
// Usage: node node-ismatching-harness.mjs <baseline.js> <optimized.js> [runs] [iterations]
const baselinePath = process.argv[2];
const optimizedPath = process.argv[3];
const RUNS = parseInt(process.argv[4] || '7', 10);
const N = parseInt(process.argv[5] || '200000', 10);

const base = await import(baselinePath);
const opt = await import(optimizedPath);

const factories = {
  // selection-free nested object
  objectDeep: ({ isMatching, P }) => {
    const p = { name: P.string, age: P.number, address: { city: P.string, zip: P.string } };
    const v = { name: 'Gabriel', age: 30, address: { city: 'Paris', zip: '75001' } };
    return () => isMatching(p, v);
  },
  // object with literal + matchers (like nested-objects pattern 1)
  objectLiterals: ({ isMatching, P }) => {
    const p = { type: 'a', value: { x: P.number, y: P.number } };
    const v = { type: 'a', value: { x: 1.5, y: 2.5 } };
    return () => isMatching(p, v);
  },
  // non-variadic tuple
  tupleFixed: ({ isMatching, P }) => {
    const p = [P.string, P.number, P.boolean];
    const v = ['hello', 42, true];
    return () => isMatching(p, v);
  },
  // non-variadic tuple of literals
  tupleLiterals: ({ isMatching }) => {
    const p = [1, 'a', true];
    const v = [1, 'a', true];
    return () => isMatching(p, v);
  },
  // variadic tuple
  tupleVariadic: ({ isMatching, P }) => {
    const p = [P.string, ...P.array(P.number)];
    const v = ['hello', 1, 2, 3, 4, 5];
    return () => isMatching(p, v);
  },
  // flat object, many keys
  objectWide: ({ isMatching, P }) => {
    const p = { a: P.number, b: P.string, c: P.boolean, d: P.number, e: P.string };
    const v = { a: 1, b: 'x', c: true, d: 2, e: 'y' };
    return () => isMatching(p, v);
  },
  // literal (primitive) — control
  literal: ({ isMatching }) => {
    return () => isMatching(7, 7);
  },
  // matcher only — control (P.number directly)
  matcherOnly: ({ isMatching, P }) => {
    return () => isMatching(P.number, 42);
  },
};

const baseFns = {}, optFns = {};
for (const [name, f] of Object.entries(factories)) {
  baseFns[name] = f(base);
  optFns[name] = f(opt);
}

for (const name of Object.keys(factories)) {
  for (let i = 0; i < 20000; i++) { baseFns[name](); optFns[name](); }
}

const baseSamples = {}, optSamples = {};
for (const name of Object.keys(factories)) { baseSamples[name] = []; optSamples[name] = []; }

for (let r = 0; r < RUNS; r++) {
  for (const name of Object.keys(factories)) {
    const order = r % 2 === 0 ? [['base', baseFns[name]], ['opt', optFns[name]]] : [['opt', optFns[name]], ['base', baseFns[name]]];
    for (const [tag, fn] of order) {
      const start = process.hrtime.bigint();
      for (let i = 0; i < N; i++) fn();
      const end = process.hrtime.bigint();
      (tag === 'base' ? baseSamples : optSamples)[name].push(Number(end - start) / N);
    }
  }
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const report = {};
for (const name of Object.keys(factories)) {
  const b = median(baseSamples[name]);
  const o = median(optSamples[name]);
  report[name] = {
    base: +b.toFixed(1), opt: +o.toFixed(1),
    change_pct: +(((o - b) / b) * 100).toFixed(1),
  };
}
console.log(JSON.stringify(report, null, 2));
