import { match, P } from '../src';
import { Equal, Expect } from '../src/types/helpers';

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

  describe('P.optional selection key safety (#422)', () => {
    const inheritedMemberKeys = [
      '__proto__',
      'constructor',
      'toString',
      'valueOf',
      'hasOwnProperty',
    ];

    it('should preserve inherited-member key selections on defined values', () => {
      for (const key of inheritedMemberKeys) {
        const result = match({ a: 1 } as { a?: number })
          .with({ a: P.optional(P.select(key)) }, (selection) => selection)
          .otherwise(() => 'no match');

        expect(Object.prototype.hasOwnProperty.call(result, key)).toBe(true);
        expect(Object.keys(result)).toEqual([key]);
        expect((result as any)[key]).toBe(1);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      }
    });

    it('should preserve __proto__ selections on undefined values', () => {
      const result = match({} as { a?: number })
        .with(
          { a: P.optional(P.select('__proto__', P.number)) },
          (selection) => {
            type t = Expect<
              Equal<typeof selection, { __proto__: number | undefined }>
            >;
            return selection;
          }
        )
        .otherwise(() => 'no match');

      expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(
        true
      );
      expect(Object.keys(result)).toEqual(['__proto__']);
      expect((result as any)['__proto__']).toBeUndefined();
      expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    });

    it('should preserve __proto__ selections holding object values', () => {
      const result = match({ a: { x: 1 } } as { a?: { x: number } })
        .with(
          { a: P.optional(P.select('__proto__')) },
          (selection) => selection
        )
        .otherwise(() => 'no match');

      expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(
        true
      );
      expect(Object.keys(result)).toEqual(['__proto__']);
      expect((result as any)['__proto__']).toEqual({
        x: 1,
      });
      expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    });

    it('should keep anonymous selections and ordinary keys working', () => {
      const anonymous = match({ a: 1 } as { a?: number })
        .with({ a: P.optional(P.select()) }, (selection) => {
          type t = Expect<Equal<typeof selection, number | undefined>>;
          return selection;
        })
        .otherwise(() => 'no match');
      expect(anonymous).toBe(1);

      const anonymousUndefined = match({} as { a?: number })
        .with({ a: P.optional(P.select()) }, (selection) => selection)
        .otherwise(() => 'no match');
      expect(anonymousUndefined).toBeUndefined();

      const ordinary = match({ a: 1 } as { a?: number })
        .with({ a: P.optional(P.select('x', P.number)) }, (selection) => {
          type t = Expect<Equal<typeof selection, { x: number | undefined }>>;
          return selection;
        })
        .otherwise(() => 'no match');
      expect(ordinary).toEqual({ x: 1 });

      const special = match({ a: 1 } as { a?: number })
        .with(
          { a: P.optional(P.select('__proto__', P.number)) },
          (selection) => selection
        )
        .otherwise(() => 'no match');
      expect(Object.keys(special)).toEqual(['__proto__']);
      expect((special as any)['__proto__']).toBe(1);
    });

    it('should preserve __proto__ selections with array patterns inside optional', () => {
      const result = match([1, 2] as number[] | undefined)
        .with(
          P.optional(P.array(P.select('__proto__', P.number))),
          (selection) => {
            type t = Expect<
              Equal<typeof selection, { __proto__: number[] | undefined }>
            >;
            return selection;
          }
        )
        .otherwise(() => 'no match');

      expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(
        true
      );
      expect(Object.keys(result)).toEqual(['__proto__']);
      expect((result as any)['__proto__']).toEqual([1, 2]);
      expect(Object.getPrototypeOf(result)).toBe(Object.prototype);

      const undefinedResult = match(undefined as number[] | undefined)
        .with(
          P.optional(P.array(P.select('__proto__', P.number))),
          (selection) => selection
        )
        .otherwise(() => 'no match');

      expect(
        Object.prototype.hasOwnProperty.call(undefinedResult, '__proto__')
      ).toBe(true);
      expect(Object.keys(undefinedResult)).toEqual(['__proto__']);
      expect((undefinedResult as any)['__proto__']).toBeUndefined();
    });

    it('should not pollute Object.prototype', () => {
      const before = Object.getOwnPropertyNames(Object.prototype);
      const input = { a: 1 } as { a?: number };

      const result = match(input)
        .with(
          { a: P.optional(P.select('__proto__')) },
          (selection) => selection
        )
        .otherwise(() => 'no match');
      expect(Object.keys(result)).toEqual(['__proto__']);

      for (const key of inheritedMemberKeys) {
        match(input)
          .with({ a: P.optional(P.select(key)) }, () => null)
          .otherwise(() => null);
      }
      match({} as { a?: number })
        .with({ a: P.optional(P.select('__proto__')) }, () => null)
        .otherwise(() => null);

      expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(before);
      expect(({} as any).__proto__).toBe(Object.prototype);
    });
  });
});
