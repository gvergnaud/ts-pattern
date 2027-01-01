import { isMatching, match, P } from '../src';

/**
 * Regression tests for the runtime fast paths in
 * `src/internals/helpers.ts` `matchPattern`:
 *
 * - non-variadic tuples match index-wise without allocating
 *   categorization arrays (hole-skipping must match `Array#every`);
 * - variadic tuples categorize start/end/variadic elements in a single pass;
 * - object patterns iterate keys with a loop instead of a closure.
 *
 * These tests pin runtime semantics only. `isMatch` bypasses the type-level
 * pattern/value alignment of `isMatching`, because several cases
 * intentionally match values against non-matching patterns.
 */
const isMatch = (pattern: any, value: any): boolean =>
  isMatching(pattern, value);

describe('matchPattern fast paths', () => {
  describe('non-variadic tuple fast path', () => {
    it('matches tuples of literals', () => {
      expect(isMatch([1, 'a', true], [1, 'a', true])).toBe(true);
      expect(isMatch([1, 'a', true], [1, 'a', false])).toBe(false);
      expect(isMatch([1, 'a', true], [1, 'a'])).toBe(false);
      expect(isMatch([1, 'a', true], [1, 'a', true, null])).toBe(false);
    });

    it('matches tuples of matchers', () => {
      const pattern = [P.string, P.number, P.boolean];
      expect(isMatch(pattern, ['hello', 42, true])).toBe(true);
      expect(isMatch(pattern, ['hello', 42, 'no'])).toBe(false);
      expect(isMatch(pattern, [42, 'hello', true])).toBe(false);
    });

    it('matches empty tuples', () => {
      expect(isMatch([], [])).toBe(true);
      expect(isMatch([], [1])).toBe(false);
    });

    it('skips holes in sparse pattern arrays like Array#every', () => {
      // A hole in the pattern is not visited: any value matches that slot.
      const sparsePattern = [, 1];
      expect(isMatch(sparsePattern, [5, 1])).toBe(true);
      expect(isMatch(sparsePattern, [undefined, 1])).toBe(true);
      expect(isMatch(sparsePattern, [5, 2])).toBe(false);
      expect(isMatch(sparsePattern, [1])).toBe(false);
    });

    it('checks holes in sparse value arrays against the element pattern', () => {
      expect(isMatch([P.number, P.number, P.number], [1, , 3])).toBe(false);
      expect(isMatch([P.number, P.optional(P.number), P.number], [1, , 3])).toBe(
        true
      );
    });

    it('matches nested tuples', () => {
      const pattern = [[P.number, P.number], [P.string]];
      expect(isMatch(pattern, [[1, 2], ['a']])).toBe(true);
      expect(isMatch(pattern, [[1, 2], ['a', 'b']])).toBe(false);
      expect(isMatch(pattern, [[1, 'x'], ['a']])).toBe(false);
    });

    it('preserves selection ordering in tuples', () => {
      const result = match<any>([1, 2, 3])
        .with([P.select('a'), P.select('b'), P.select('c')], (s: any) => s)
        .otherwise(() => null);
      expect(result).toEqual({ a: 1, b: 2, c: 3 });
    });

    it('supports optional matchers in tuples', () => {
      const pattern = [P.number, P.optional(P.string)];
      expect(isMatch(pattern, [1, 'a'])).toBe(true);
      expect(isMatch(pattern, [1, undefined])).toBe(true);
      expect(isMatch(pattern, [1, 2])).toBe(false);
    });
  });

  describe('variadic tuple single-pass categorization', () => {
    it('matches start, middle and end patterns', () => {
      const pattern = [P.string, ...P.array(P.number), P.boolean];
      expect(isMatch(pattern, ['a', 1, 2, true])).toBe(true);
      expect(isMatch(pattern, ['a', true])).toBe(true);
      expect(isMatch(pattern, ['a', 1, 2])).toBe(false);
      expect(isMatch(pattern, ['a', 1, 'x', true])).toBe(false);
      expect(isMatch(pattern, [1, 2, true])).toBe(false);
    });

    it('matches a leading-only variadic pattern', () => {
      const pattern = [...P.array(P.number)];
      expect(isMatch(pattern, [1, 2, 3])).toBe(true);
      expect(isMatch(pattern, [])).toBe(true);
      expect(isMatch(pattern, [1, 'x'])).toBe(false);
    });

    it('matches a trailing-only variadic pattern', () => {
      const pattern = [P.string, ...P.array(P.number)];
      expect(isMatch(pattern, ['a'])).toBe(true);
      expect(isMatch(pattern, ['a', 1, 2])).toBe(true);
      expect(isMatch(pattern, ['a', 'b'])).toBe(false);
    });

    it('throws when using several variadic patterns', () => {
      expect(() =>
        isMatch([...P.array(P.number), ...P.array(P.string)], [1, 2])
      ).toThrow(
        'Pattern error: Using `...P.array(...)` several times in a single pattern is not allowed.'
      );
    });

    it('throws on every call for reusable multi-variadic patterns', () => {
      const pattern = [...P.array(P.number), ...P.array(P.string)];
      expect(() => isMatch(pattern, [1])).toThrow('Pattern error');
      expect(() => isMatch(pattern, [1])).toThrow('Pattern error');
    });

    it('checks holes before a variadic matcher against undefined', () => {
      // Holes in the start region are matched as `undefined` subpatterns.
      expect(isMatch([, ...P.array(P.number)], [5, 1, 2])).toBe(false);
      expect(isMatch([, ...P.array(P.number)], [undefined, 1, 2])).toBe(true);
    });

    it('checks holes after a variadic matcher against undefined', () => {
      expect(isMatch([...P.array(P.number), ,], [1, 2, 5])).toBe(false);
      expect(isMatch([...P.array(P.number), ,], [1, 2, undefined])).toBe(true);
    });

    it('preserves selections across start, middle and end regions', () => {
      const result = match<any>([1, 'x', 'y', 2])
        .with(
          [P.select('a'), ...P.array(P.select('m')), P.select('b')],
          (s: any) => s
        )
        .otherwise(() => null);
      expect(result).toEqual({ a: 1, b: 2, m: ['x', 'y'] });
    });

    it('keeps reusing array patterns after spreading', () => {
      const numbers = P.array(P.number);
      const nested = [numbers];
      expect(isMatch(nested, [[1, 2]])).toBe(true);
      const spread = ['start', ...numbers];
      expect(isMatch(spread, ['start', 1, 2])).toBe(true);
      expect(isMatch(nested, [[1, 2]])).toBe(true);
      expect(isMatch(nested, [1, 2])).toBe(false);
    });
  });

  describe('object pattern key loop', () => {
    it('matches nested selection-free objects', () => {
      const pattern = {
        name: P.string,
        age: P.number,
        address: { city: P.string, zip: P.string },
      };
      expect(
        isMatch(pattern, {
          name: 'Gabriel',
          age: 30,
          address: { city: 'Paris', zip: '75001' },
        })
      ).toBe(true);
      expect(
        isMatch(pattern, {
          name: 'Gabriel',
          age: 30,
          address: { city: 'Paris', zip: 75001 },
        })
      ).toBe(false);
    });

    it('matches symbol keys', () => {
      const sym = Symbol('s');
      expect(isMatch({ [sym]: P.number }, { [sym]: 5 })).toBe(true);
      expect(isMatch({ [sym]: P.number }, { [sym]: 'x' })).toBe(false);
      expect(isMatch({ [sym]: P.number }, {})).toBe(false);
    });

    it('matches non-enumerable keys', () => {
      const pattern = {};
      Object.defineProperty(pattern, 'hidden', {
        value: P.number,
        enumerable: false,
      });
      expect(isMatch(pattern, { hidden: 5 })).toBe(true);
      expect(isMatch(pattern, { hidden: 'x' })).toBe(false);
    });

    it('supports optional patterns on missing keys', () => {
      expect(isMatch({ a: P.optional(P.number) }, {})).toBe(true);
      expect(isMatch({ a: P.optional(P.number) }, { a: 5 })).toBe(true);
      expect(isMatch({ a: P.optional(P.number) }, { a: 'x' })).toBe(false);
    });

    it('preserves selection ordering in nested objects', () => {
      const result = match<any>({ a: { b: 1, c: 2 }, d: 3 })
        .with(
          { a: { b: P.select('x'), c: P.select('y') }, d: P.select('z') },
          (s: any) => s
        )
        .otherwise(() => null);
      expect(result).toEqual({ x: 1, y: 2, z: 3 });
    });

    it('supports anonymous selections', () => {
      const result = match<any>({ a: 1 })
        .with({ a: P.select() }, (s: any) => s)
        .otherwise(() => null);
      expect(result).toBe(1);
    });
  });

  describe('pattern mutation between match calls', () => {
    // Patterns are read fresh on every call: no shape is cached, so
    // in-place mutation of a pattern between matches is reflected.
    it('reflects keys added to an object pattern', () => {
      const pattern: Record<string, any> = { a: P.number };
      expect(isMatch(pattern, { a: 1, b: 'x' })).toBe(true);
      pattern.b = P.string;
      expect(isMatch(pattern, { a: 1, b: 'x' })).toBe(true);
      expect(isMatch(pattern, { a: 1, b: 2 })).toBe(false);
      expect(isMatch(pattern, { a: 1 })).toBe(false);
    });

    it('reflects keys deleted from an object pattern', () => {
      const pattern: Record<string, any> = { a: P.number, b: P.string };
      expect(isMatch(pattern, { a: 1, b: 'x' })).toBe(true);
      delete pattern.b;
      expect(isMatch(pattern, { a: 1 })).toBe(true);
      expect(isMatch(pattern, { a: 1, b: 2 })).toBe(true);
    });

    it('reflects elements pushed to an array pattern', () => {
      const pattern: any[] = [P.number];
      expect(isMatch(pattern, [1])).toBe(true);
      expect(isMatch(pattern, [1, 2])).toBe(false);
      pattern.push(P.string);
      expect(isMatch(pattern, [1, 'x'])).toBe(true);
      expect(isMatch(pattern, [1])).toBe(false);
      expect(isMatch(pattern, [1, 2])).toBe(false);
    });

    it('reflects elements replaced in an array pattern', () => {
      const pattern: any[] = [P.number, P.number];
      expect(isMatch(pattern, [1, 2])).toBe(true);
      pattern[1] = P.string;
      expect(isMatch(pattern, [1, 'x'])).toBe(true);
      expect(isMatch(pattern, [1, 2])).toBe(false);
    });

    it('reflects a variadic matcher added to an array pattern', () => {
      const pattern: any[] = [P.number];
      expect(isMatch(pattern, [1])).toBe(true);
      pattern.push(...P.array(P.string));
      expect(isMatch(pattern, [1, 'a', 'b'])).toBe(true);
      expect(isMatch(pattern, [1, 2])).toBe(false);
    });
  });

  describe('getter read-count equivalence with main', () => {
    // main reads each variadic tuple element exactly once (categorization,
    // then matches from the stored copies) and each non-variadic tuple
    // element exactly twice (categorization, then Array#every re-reads the
    // pattern). These tests pin those counts so the fast paths cannot
    // silently read getters more or fewer times than main.
    const makeCountingTuple = (elements: any[]) => {
      const counts: Record<number, number> = {};
      const target = [...elements];
      elements.forEach((_, i) => {
        const value = target[i];
        Object.defineProperty(target, i, {
          get: () => {
            counts[i] = (counts[i] || 0) + 1;
            return value;
          },
          enumerable: true,
          configurable: true,
        });
      });
      return { target, counts };
    };

    it('reads each variadic start, middle and end element exactly once', () => {
      const variadic = [...P.array(P.number)][0];
      const { target, counts } = makeCountingTuple([
        'start',
        variadic,
        'end',
      ]);
      expect(isMatch(target, ['start', 1, 2, 'end'])).toBe(true);
      expect(counts[0]).toBe(1); // start
      expect(counts[1]).toBe(1); // variadic (middle)
      expect(counts[2]).toBe(1); // end
    });

    it('reads each element of a multi-start variadic tuple exactly once', () => {
      const variadic = [...P.array(P.number)][0];
      const { target, counts } = makeCountingTuple([
        'a',
        'b',
        variadic,
        'c',
        'd',
      ]);
      expect(isMatch(target, ['a', 'b', 1, 2, 'c', 'd'])).toBe(true);
      expect(counts[0]).toBe(1);
      expect(counts[1]).toBe(1);
      expect(counts[2]).toBe(1);
      expect(counts[3]).toBe(1);
      expect(counts[4]).toBe(1);
    });

    it('reads each non-variadic tuple element exactly twice', () => {
      const { target, counts } = makeCountingTuple([
        P.number,
        P.string,
        P.boolean,
      ]);
      expect(isMatch(target, [1, 'a', true])).toBe(true);
      expect(counts[0]).toBe(2);
      expect(counts[1]).toBe(2);
      expect(counts[2]).toBe(2);
    });

    it('matches stateful non-variadic getters using the second read, like main', () => {
      // main reads non-variadic elements during categorization and again via
      // Array#every, matching with the second read's value.
      let reads = 0;
      const target = [undefined];
      Object.defineProperty(target, '0', {
        get: () => {
          reads++;
          return reads % 2 === 1 ? P.number : P.string;
        },
        enumerable: true,
        configurable: true,
      });
      // read 1 -> P.number, read 2 -> P.string; main matches with read 2.
      expect(isMatch(target, [42])).toBe(false);
      expect(reads).toBe(2);
    });

    it('matches stateful variadic start getters using the first read, like main', () => {
      // main reads variadic elements once during categorization and matches
      // from the stored copy, i.e. with the first read's value.
      let reads = 0;
      const variadic = [...P.array(P.number)][0];
      const target = [undefined, variadic];
      Object.defineProperty(target, '0', {
        get: () => {
          reads++;
          return reads % 2 === 1 ? P.number : P.string;
        },
        enumerable: true,
        configurable: true,
      });
      // read 1 -> P.number; main matches the start element with read 1.
      expect(isMatch(target, [42, 1, 2])).toBe(true);
      expect(reads).toBe(1);
    });
  });
});
