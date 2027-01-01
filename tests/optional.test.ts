import { isMatching, match, P } from '../src';
import { Equal, Expect } from '../src/types/helpers';
import type { AndP, OptionalP, StringPattern } from '../src/types/Pattern';

describe('optional', () => {
  it('should match even if the sub pattern is undefined', () => {
    type Input = { a?: 'cool' } | { b: 'lol' };

    const f = (input: Input) =>
      match(input)
        .with({ b: 'lol' }, (x) => {
          return false;
        })
        .with({ a: P.optional('cool') }, (x) => {
          type t = Expect<Equal<typeof x, { a?: 'cool' | undefined }>>;
          return true;
        })
        .exhaustive();

    expect(f({})).toBe(true);
    expect(f({ a: 'cool' })).toBe(true);
    expect(f({ b: 'lol' })).toBe(false);
  });

  it('should support a nested pattern', () => {
    type Input = { a?: { name: string; age: number } } | { b: '' };

    const f = (input: Input) =>
      match<Input>(input)
        .with({ a: P.optional({ name: 'Hello' }) }, (x) => {
          type t = Expect<
            Equal<typeof x, { a?: { name: 'Hello'; age: number } }>
          >;
          return true;
        })
        .with({ b: P.string }, (x) => {
          return false;
        })
        .with({ a: { name: P.string } }, () => false)
        .exhaustive();

    // Not Hello
    expect(f({ a: { name: 'Bonjour', age: 20 } })).toBe(false);
    expect(f({ a: { name: 'Hello', age: 20 } })).toBe(true);
    expect(f({})).toBe(true);
  });

  it('should support anonymous select', () => {
    type Input =
      | { type: 'a'; a?: { name: string; age: number } }
      | { type: 'b'; b?: 'test' };

    const input = { type: 'b' } as Input;

    match(input).with(
      { type: 'a', a: P.optional({ name: P.select() }) },
      (x) => {
        type t = Expect<Equal<typeof x, string | undefined>>;
        return x;
      }
    );

    match(input).with({ type: 'a', a: P.select().optional() }, (x) => {
      type t = Expect<
        Equal<typeof x, { name: string; age: number } | undefined>
      >;
      return x;
    });

    match(input).with(
      { type: 'b', b: P.select(P.optional(P.union('test'))) },
      (x) => {
        type t = Expect<Equal<typeof x, 'test' | undefined>>;
        return x;
      }
    );

    match(input).with({ a: P.not(undefined) }, (x) => {
      type t = Expect<
        Equal<
          typeof x,
          {
            type: 'a';
            a: {
              name: string;
              age: number;
            };
          }
        >
      >;
      return '1';
    });

    const f = (input: Input) =>
      match(input)
        .with({ type: 'a', a: P.optional({ name: P.select() }) }, (x) => {
          type t = Expect<Equal<typeof x, string | undefined>>;
          return x;
        })
        .with({ type: 'b', b: P.optional(P.select(P.union('test'))) }, (x) => {
          type t = Expect<Equal<typeof x, 'test' | undefined>>;
          return x;
        })
        .exhaustive();

    expect(f({ type: 'a' })).toBe(undefined);
    expect(f({ type: 'b', b: 'test' })).toBe('test');
  });

  it('should support named select', () => {
    type Input = { a?: { name: string; age: number } } | { b: 'b' };

    expect(
      match<Input>({})
        .with(
          {
            a: P.optional({ name: P.select('name'), age: P.select('age') }),
          },
          ({ name, age }) => {
            type t1 = Expect<Equal<typeof name, string | undefined>>;
            type t2 = Expect<Equal<typeof age, number | undefined>>;
            return name;
          }
        )
        .with({ b: 'b' }, (x) => {
          return '1';
        })
        .exhaustive()
    ).toBe(undefined);
  });

  it('should support named select', () => {
    type Input =
      | {
          type: 'a';
          data?: { type: 'img'; src: string } | { type: 'text'; p: string };
        }
      | {
          type: 'b';
          data?: { type: 'video'; src: number } | { type: 'gif'; p: string };
        };

    expect(
      match<Input>({ type: 'a', data: { type: 'text', p: 'paragraph' } })
        .with(
          {
            type: 'a',
            data: P.optional({ type: 'img' }),
          },
          (x) => {
            type t = Expect<
              Equal<
                typeof x,
                { type: 'a'; data?: { type: 'img'; src: string } | undefined }
              >
            >;

            return x;
          }
        )
        .with(
          {
            type: 'a',
            data: P.optional({ type: 'text', p: P.select('p') }),
          },
          (x) => {
            type t = Expect<Equal<typeof x, { p: string | undefined }>>;
            return x.p;
          }
        )
        .with(
          {
            type: 'b',
            data: P.optional({ type: 'video', src: P.select('src') }),
          },
          ({ src }) => {
            type t = Expect<Equal<typeof src, number | undefined>>;
            return src;
          }
        )
        .with(
          {
            type: 'b',
            data: P.optional({ type: 'gif', p: P.select('p') }),
          },
          ({ p }) => {
            type t = Expect<Equal<typeof p, string | undefined>>;
            return p;
          }
        )
        .exhaustive()
    ).toBe('paragraph');
  });

  it('should support list patterns', () => {
    type Input = { maybeList?: { text: string }[] };

    const f = (input: Input) =>
      match(input)
        .with({ maybeList: P.optional(P.array({ text: P.select() })) }, (x) => {
          type t = Expect<Equal<typeof x, string[] | undefined>>;
          return x;
        })
        .exhaustive();

    expect(f({})).toBe(undefined);
    expect(f({ maybeList: [{ text: 'Hello' }, { text: 'Bonjour' }] })).toEqual([
      'Hello',
      'Bonjour',
    ]);
  });

  describe('optional wrapped in select, union, and intersection', () => {
    it('should match missing keys with .optional().select() and P.select(P.optional(...))', () => {
      type Input = { a?: string };

      const f1 = (input: Input) =>
        match(input)
          .with({ a: P.string.optional().select() }, (a) => {
            type t = Expect<Equal<typeof a, string | undefined>>;
            return a;
          })
          .exhaustive();

      expect(f1({})).toBe(undefined);
      expect(f1({ a: undefined })).toBe(undefined);
      expect(f1({ a: 'hello' })).toBe('hello');

      const f2 = (input: Input) =>
        match(input)
          .with({ a: P.select(P.optional(P.string)) }, (a) => {
            type t = Expect<Equal<typeof a, string | undefined>>;
            return a;
          })
          .exhaustive();

      expect(f2({})).toBe(undefined);
      expect(f2({ a: 'world' })).toBe('world');

      const f3 = (input: Input) =>
        match(input)
          .with({ a: P.select('val', P.optional(P.string)) }, (sel) => {
            type t = Expect<Equal<typeof sel, { val: string | undefined }>>;
            return sel;
          })
          .exhaustive();

      expect(f3({})).toEqual({ val: undefined });
      expect(f3({ a: 'named' })).toEqual({ val: 'named' });
    });

    it('should match missing keys with P.shape(...).optional().select() and P.array(...).optional().select()', () => {
      type ShapeInput = { state?: { status: 'success' } | { status: 'error' } };

      const fShape = (input: ShapeInput) =>
        match(input)
          .with(
            { state: P.shape({ status: 'success' }).optional().select() },
            (state) => {
              type t = Expect<
                Equal<typeof state, { status: 'success' } | undefined>
              >;
              return state;
            }
          )
          .otherwise(() => 'other');

      expect(fShape({})).toBe(undefined);
      expect(fShape({ state: { status: 'success' } })).toEqual({
        status: 'success',
      });
      expect(fShape({ state: { status: 'error' } })).toBe('other');

      type ArrayInput = { items?: string[] };

      const fArray = (input: ArrayInput) =>
        match(input)
          .with({ items: P.array(P.string).optional().select() }, (items) => {
            type t = Expect<Equal<typeof items, string[] | undefined>>;
            return items;
          })
          .exhaustive();

      expect(fArray({})).toBe(undefined);
      expect(fArray({ items: ['a', 'b'] })).toEqual(['a', 'b']);
    });

    it('should match missing keys when optional is inside P.union / .or() or all branches of P.intersection / .and()', () => {
      type UnionInput = { a?: string | number };

      const fUnion = (input: UnionInput) =>
        match(input)
          .with({ a: P.optional(P.string).or(P.number).select() }, (a) => {
            type t = Expect<Equal<typeof a, string | number | undefined>>;
            return a;
          })
          .exhaustive();

      expect(fUnion({})).toBe(undefined);
      expect(fUnion({ a: 'hi' })).toBe('hi');
      expect(fUnion({ a: 42 })).toBe(42);

      const fAnd = (input: { a?: string }) =>
        match(input)
          .with(
            { a: P.optional(P.string).and(P.optional(P.string.minLength(2))) },
            ({ a }) => a ?? 'missing'
          )
          .otherwise(() => 'short');

      expect(fAnd({})).toBe('missing');
      expect(fAnd({ a: 'ok' })).toBe('ok');
      expect(fAnd({ a: 'x' })).toBe('short');

      // Mixed optional + non-optional intersection must NOT match missing keys
      expect(isMatching({ a: P.optional(P.string).and(P.string) }, {})).toBe(
        false
      );
      // P.not(P.optional(...)) must NOT match missing keys
      expect(isMatching({ a: P.not(P.optional(P.string)) }, {})).toBe(false);
      // Plain P.select() / P.select(P.string) / P.select(undefined) must NOT match missing keys
      expect(isMatching({ a: P.select() }, {})).toBe(false);
      expect(isMatching({ a: P.select(P.string) }, {})).toBe(false);
      expect(isMatching({ a: P.select(undefined) }, {})).toBe(false);
      // Nested named selection inside P.select('outer', P.optional(...))
      const fNested = (input: { box?: { inner: number } }) =>
        match(input)
          .with(
            {
              box: P.select('outer', P.optional({ inner: P.select('inner') })),
            },
            (sel) => {
              type t = Expect<
                Equal<
                  typeof sel,
                  {
                    outer: { inner: number } | undefined;
                    inner: number | undefined;
                  }
                >
              >;
              return sel;
            }
          )
          .exhaustive();

      expect(fNested({})).toEqual({ outer: undefined, inner: undefined });
      expect(fNested({ box: { inner: 7 } })).toEqual({
        outer: { inner: 7 },
        inner: 7,
      });
    });

    it('should infer optional keys for wrapped optional patterns in P.infer and isMatching', () => {
      const pattern = {
        a: P.string.optional().select(),
        b: P.optional(P.number).or(P.boolean),
      };
      type Inferred = P.infer<typeof pattern>;
      type t = Expect<
        Equal<
          Inferred,
          { a?: string | undefined; b?: number | boolean | undefined }
        >
      >;

      expect(isMatching(pattern, {})).toBe(true);
      expect(isMatching(pattern, { a: 'x', b: true })).toBe(true);
      expect(isMatching(pattern, { a: 123 })).toBe(false);
      expect(isMatching(pattern, { b: 'bad' })).toBe(false);
    });

    it('should keep keys required when optionality is not guaranteed in union or select', () => {
      // 1. Union-typed branch (OptionalP | StringPattern) inside P.union / P.select
      const cond = false as boolean;
      const maybeOpt = cond ? P.optional(P.string) : P.string;
      const unionWithMaybeOpt = { a: P.union(maybeOpt, P.number) };
      type InferredMaybeOpt = P.infer<typeof unionWithMaybeOpt>;
      type t1 = Expect<
        Equal<InferredMaybeOpt, { a: string | number | undefined }>
      >;
      expect(isMatching(unionWithMaybeOpt, {})).toBe(false);
      const checkMaybeOpt = (input: { a?: string | number }) =>
        match(input)
          .with({ a: P.union(maybeOpt, P.number) }, () => 'matched')
          // @ts-expect-error key `a` is not guaranteed optional
          .exhaustive();
      expect(() => checkMaybeOpt({})).toThrow();

      const selectMaybeOpt = { a: P.select(maybeOpt) };
      type InferredSelectMaybeOpt = P.infer<typeof selectMaybeOpt>;
      type t2 = Expect<
        Equal<InferredSelectMaybeOpt, { a: string | undefined }>
      >;
      expect(isMatching(selectMaybeOpt, {})).toBe(false);

      // 2. Dynamic P.Pattern<T> (any matcherType) inside P.union
      const dynPat: P.Pattern<string> = P.string;
      const unionWithDynPat = { a: P.union(dynPat, P.number) };
      type InferredDynPat = P.infer<typeof unionWithDynPat>;
      type t3 = Expect<Equal<InferredDynPat, { a: any }>>;
      expect(isMatching(unionWithDynPat, {})).toBe(false);
      const checkDynPat = (input: { a?: string | number }) =>
        match(input)
          .with({ a: P.union(dynPat, P.number) }, () => 'matched')
          // @ts-expect-error dynamic P.Pattern<string> is not guaranteed optional
          .exhaustive();
      expect(() => checkDynPat({})).toThrow();

      // 3. Variadic non-tuple rest spread of optional patterns in P.union
      const optArr: ReturnType<typeof P.optional<unknown, typeof P.string>>[] =
        [];
      const unionWithSpread = { a: P.union(P.number, ...optArr) };
      expect(isMatching(unionWithSpread, {})).toBe(false);
      const checkSpread = (input: { a?: number | string }) =>
        match(input)
          .with({ a: P.union(P.number, ...optArr) }, () => 'matched')
          // @ts-expect-error variadic spread of optional patterns may be empty
          .exhaustive();
      expect(() => checkSpread({})).toThrow();

      // 4. Optional tuple element spread in P.union ([P.number, OptionalP?])
      const maybeOptTuple: [
        typeof P.number,
        ReturnType<typeof P.optional<unknown, typeof P.string>>?
      ] = [P.number];
      const unionWithOptTuple = { a: P.union(...maybeOptTuple) };
      expect(isMatching(unionWithOptTuple, {})).toBe(false);
      const checkOptTuple = (input: { a?: number | string }) =>
        match(input)
          .with({ a: P.union(...maybeOptTuple) }, () => 'matched')
          // @ts-expect-error optional tuple element may be omitted at runtime
          .exhaustive();
      expect(() => checkOptTuple({})).toThrow();
    });

    it('should preserve optionality for optional tuple tails in P.intersection while rejecting explicit non-optional branches', () => {
      type OptStr = OptionalP<unknown, StringPattern>;

      // Optional tuple tail: every present branch is optional and length >= 1
      const optTailTuple: [OptStr, OptStr?] = [P.optional(P.string)];
      const patOptTail = {
        a: P.intersection<unknown, [OptStr, OptStr?]>(...optTailTuple),
      };
      type InferredOptTail = P.infer<typeof patOptTail>;
      type t1 = Expect<Equal<InferredOptTail, { a?: string | undefined }>>;
      expect(isMatching(patOptTail, {})).toBe(true);
      expect(isMatching(patOptTail, { a: 'ok' })).toBe(true);
      expect(isMatching(patOptTail, { a: 123 })).toBe(false);

      // Optional tuple element followed by rest of optional patterns
      const optTailWithRest: [OptStr, OptStr?, ...OptStr[]] = [
        P.optional(P.string),
      ];
      const patOptTailWithRest = {
        a: P.intersection<unknown, [OptStr, OptStr?, ...OptStr[]]>(
          ...optTailWithRest
        ),
      };
      type InferredOptTailWithRest = P.infer<typeof patOptTailWithRest>;
      type t2 = Expect<
        Equal<InferredOptTailWithRest, { a?: string | undefined }>
      >;
      expect(isMatching(patOptTailWithRest, {})).toBe(true);

      // Explicit `undefined` literal branch is NOT optional
      const explicitUndefTuple: [OptStr, undefined] = [
        P.optional(P.string),
        undefined,
      ];
      const patExplicitUndef = { a: P.intersection(...explicitUndefTuple) };
      type InferredExplicitUndef = P.infer<typeof patExplicitUndef>;
      type t3 = Expect<Equal<InferredExplicitUndef, { a: undefined }>>;
      expect(isMatching(patExplicitUndef, {})).toBe(false);

      // Required slot typed as `OptionalP | undefined` is NOT guaranteed optional
      const cond = false as boolean;
      const optOrUndefTuple: [OptStr, OptStr | undefined] = [
        P.optional(P.string),
        cond ? P.optional(P.string) : undefined,
      ];
      const patOptOrUndef = { a: P.intersection(...optOrUndefTuple) };
      type InferredOptOrUndef = P.infer<typeof patOptOrUndef>;
      type t4 = Expect<Equal<InferredOptOrUndef, { a: string | undefined }>>;
      expect(isMatching(patOptOrUndef, {})).toBe(false);

      // Optional non-optional branch `[OptStr, StringPattern?]` is NOT guaranteed optional
      const optNonOptTuple: [OptStr, StringPattern?] = [
        P.optional(P.string),
        P.string,
      ];
      const patOptNonOpt = {
        a: P.intersection<unknown, [OptStr, StringPattern?]>(...optNonOptTuple),
      };
      type InferredOptNonOpt = P.infer<typeof patOptNonOpt>;
      type t5 = Expect<Equal<InferredOptNonOpt, { a: string | undefined }>>;
      expect(isMatching(patOptNonOpt, {})).toBe(false);

      // Optional `undefined` slot `[OptStr, undefined?]` is NOT guaranteed optional
      const optUndefSlot: [OptStr, undefined?] = [
        P.optional(P.string),
        undefined,
      ];
      const patOptUndefSlot = {
        a: P.intersection<unknown, [OptStr, undefined?]>(...optUndefSlot),
      };
      type InferredOptUndefSlot = P.infer<typeof patOptUndefSlot>;
      type t6 = Expect<Equal<InferredOptUndefSlot, { a: string | undefined }>>;
      expect(isMatching(patOptUndefSlot, {})).toBe(false);

      // Rest spread of `(OptStr | undefined)[]` is NOT guaranteed optional
      const restWithUndef: [OptStr, ...(OptStr | undefined)[]] = [
        P.optional(P.string),
        undefined,
      ];
      const patRestWithUndef = { a: P.intersection(...restWithUndef) };
      type InferredRestWithUndef = P.infer<typeof patRestWithUndef>;
      type t7 = Expect<Equal<InferredRestWithUndef, { a: string | undefined }>>;
      expect(isMatching(patRestWithUndef, {})).toBe(false);

      // Possibly-empty tuple `[OptStr?]` must stay required (0-arg intersection is not optional)
      type InferredMaybeEmpty = P.infer<{ a: AndP<unknown, [OptStr?]> }>;
      type t8 = Expect<Equal<InferredMaybeEmpty, { a: unknown }>>;
    });
  });
});
