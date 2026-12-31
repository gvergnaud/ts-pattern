// Measures how many times each pattern array element is READ (get trap)
// during matching, for baseline vs optimized builds.
// Usage: node node-read-count.mjs <dist-index.js>
const distPath = process.argv[2];
const { isMatching, P } = await import(distPath);

function makeCountingPattern(elements) {
  const counts = {};
  const target = [...elements];
  const proxy = new Proxy(target, {
    get(t, prop, receiver) {
      if (typeof prop === 'string' && /^\d+$/.test(prop)) {
        counts[prop] = (counts[prop] || 0) + 1;
      }
      return Reflect.get(t, prop, receiver);
    },
  });
  return { proxy, counts };
}

function report(label, counts, length) {
  const parts = [];
  for (let i = 0; i < length; i++) parts.push(`[${i}]=${counts[i] || 0}`);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`  ${label}: { ${parts.join(', ')} }  totalIndexGets=${total}`);
}

// A getter element that records reads
function getterElement(name, value) {
  let reads = 0;
  const obj = {};
  Object.defineProperty(obj, 'value', { get: () => value });
  return {
    get reads() { return reads; },
    element: value,
  };
}

console.log(`\n=== ${distPath} ===`);

// --- Variadic tuple: [start1, start2, ...variadic, end1] ---
// Use literal elements wrapped so we can wrap the array in a Proxy.
{
  const start1 = 's1', start2 = 's2', end1 = 'e1';
  const variadic = [...P.array(P.number)][0]; // the variadic copy
  const { proxy, counts } = makeCountingPattern([start1, start2, variadic, end1]);
  const value = ['s1', 's2', 1, 2, 'e1'];
  const result = isMatching(proxy, value);
  console.log(`variadic [start,start,...,end] matched=${result}`);
  report('reads', counts, 4);
}

// --- Variadic with getters as start elements (getter on the array index) ---
{
  const reads = { start: 0, end: 0 };
  const variadic = [...P.array(P.number)][0];
  const target = [undefined, variadic, undefined];
  Object.defineProperty(target, '0', { get: () => { reads.start++; return 'a'; }, enumerable: true, configurable: true });
  Object.defineProperty(target, '2', { get: () => { reads.end++; return 'b'; }, enumerable: true, configurable: true });
  const result = isMatching(target, ['a', 1, 2, 'b']);
  console.log(`variadic getter start/end matched=${result} startReads=${reads.start} endReads=${reads.end}`);
}

// --- Non-variadic tuple: [a, b, c] ---
{
  const { proxy, counts } = makeCountingPattern([P.number, P.string, P.boolean]);
  const result = isMatching(proxy, [1, 'a', true]);
  console.log(`non-variadic [num,str,bool] matched=${result}`);
  report('reads', counts, 3);
}

// --- Non-variadic with getter elements ---
{
  const reads = { a: 0, b: 0 };
  const target = [undefined, undefined];
  Object.defineProperty(target, '0', { get: () => { reads.a++; return P.number; }, enumerable: true, configurable: true });
  Object.defineProperty(target, '1', { get: () => { reads.b++; return P.string; }, enumerable: true, configurable: true });
  const result = isMatching(target, [1, 'x']);
  console.log(`non-variadic getter matched=${result} aReads=${reads.a} bReads=${reads.b}`);
}

// --- Object pattern with getter values ---
{
  const reads = { x: 0, y: 0 };
  const pattern = {};
  Object.defineProperty(pattern, 'x', { get: () => { reads.x++; return P.number; }, enumerable: true, configurable: true });
  Object.defineProperty(pattern, 'y', { get: () => { reads.y++; return P.string; }, enumerable: true, configurable: true });
  const result = isMatching(pattern, { x: 1, y: 'a' });
  console.log(`object getter matched=${result} xReads=${reads.x} yReads=${reads.y}`);
}
