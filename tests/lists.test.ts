import { match, P } from '../src';
import { Expect, Equal } from '../src/types/helpers';
import { Option, Blog } from './types-catalog/utils';

describe('List ([a])', () => {
  it('should match list patterns', () => {
    let httpResult = {
      id: 20,
      title: 'hellooo',
    };
    const res = match<any, Option<Blog[]>>([httpResult])
      .with([], (x) => {
        type t = Expect<Equal<typeof x, []>>;
        return { kind: 'some', value: [{ id: 0, title: 'LOlol' }] };
      })
      .with(P.array({ id: P.number, title: P.string }), (blogs) => {
        type t = Expect<Equal<typeof blogs, { id: number; title: string }[]>>;
        return {
          kind: 'some',
          value: blogs,
        };
      })
      .with(20, (x) => {
        type t = Expect<Equal<typeof x, 20>>;
        return { kind: 'none' };
      })
      .otherwise(() => ({ kind: 'none' }));

    expect(res).toEqual({ kind: 'some', value: [httpResult] });
  });

  it('should work with generics', () => {
    const reverse = <T>(xs: T[]): T[] => {
      return match<T[], T[]>(xs)
        .with([], () => [])
        .with(P._, ([x, ...xs]) => [...reverse(xs), x])
        .run();
    };

    expect(reverse([1, 2, 3])).toEqual([3, 2, 1]);
  });

  it('issue #148: P.array should support readonly arrays as its input', () => {
    type Input = readonly {
      readonly title: string;
      readonly content: string;
    }[];

    const input: Input = [
      { title: 'Hello world!', content: 'This is a very interesting content' },
      { title: 'Bonjour!', content: 'This is a very interesting content too' },
    ];

    const output = match<Input, string>(input)
      .with(
        P.array({ title: P.string, content: P.string }),
        (posts) => 'a list of posts!'
      )
      .otherwise(() => 'something else');
  });

  it('type narrowing should work on nested arrays', () => {
    const fn = (input: { queries?: { q?: string[]; a: number }[] }) =>
      match(input).with(
        {
          queries: P.array({ q: P.array(P.string) }),
        },
        (x) => {
          type t = Expect<
            Equal<typeof x, { queries: { a: number; q: string[] }[] }>
          >;
          return x.queries[0].q[0];
        }
      );
  });

  describe('P.array selection key safety (#422)', () => {
    const inheritedMemberKeys = [
      '__proto__',
      'constructor',
      'toString',
      'valueOf',
      'hasOwnProperty',
    ];

    it('should preserve inherited-member key selections on populated arrays', () => {
      for (const key of inheritedMemberKeys) {
        const input: number[] = [1, 2, 3];
        const result = match(input)
          .with(P.array(P.select(key)), (selection) => selection)
          .otherwise(() => 'no match');

        expect(Object.prototype.hasOwnProperty.call(result, key)).toBe(true);
        expect(Object.keys(result)).toEqual([key]);
        expect((result as any)[key]).toEqual([1, 2, 3]);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      }
    });

    it('should preserve inherited-member key selections on empty arrays', () => {
      for (const key of inheritedMemberKeys) {
        const input: number[] = [];
        const result = match(input)
          .with(P.array(P.select(key)), (selection) => selection)
          .otherwise(() => 'no match');

        expect(Object.prototype.hasOwnProperty.call(result, key)).toBe(true);
        expect(Object.keys(result)).toEqual([key]);
        expect((result as any)[key]).toEqual([]);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      }
    });

    it('should preserve __proto__ selections for empty and populated arrays', () => {
      const inputs: number[][] = [[], [1, 2, 3]];

      for (const input of inputs) {
        const result = match(input)
          .with(P.array(P.select('__proto__', P.number)), (selection) => {
            type t = Expect<Equal<typeof selection, { __proto__: number[] }>>;
            return selection;
          })
          .otherwise(() => 'no match');

        expect(result).toStrictEqual({ ['__proto__']: input });
        expect(Object.keys(result)).toEqual(['__proto__']);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      }
    });

    it('should keep anonymous selections and ordinary keys working', () => {
      const input: number[] = [1, 2, 3];

      const anonymous = match(input)
        .with(P.array(P.select()), (values) => {
          type t = Expect<Equal<typeof values, number[]>>;
          return values;
        })
        .otherwise(() => 'no match');
      expect(anonymous).toEqual([1, 2, 3]);

      const anonymousEmpty = match([] as number[])
        .with(P.array(P.select()), (values) => values)
        .otherwise(() => 'no match');
      expect(anonymousEmpty).toEqual([]);

      const ordinary = match(input)
        .with(P.array(P.select('x', P.number)), (selection) => {
          type t = Expect<Equal<typeof selection, { x: number[] }>>;
          return selection;
        })
        .otherwise(() => 'no match');
      expect(ordinary).toEqual({ x: [1, 2, 3] });

      const special = match(input)
        .with(
          P.array(P.select('__proto__', P.number)),
          (selection) => selection
        )
        .otherwise(() => 'no match');
      expect(Object.keys(special)).toEqual(['__proto__']);
      expect((special as any)['__proto__']).toEqual([1, 2, 3]);
    });

    it('should preserve __proto__ selections with optional patterns inside arrays', () => {
      const input: (number | undefined)[] = [1, undefined, 2];

      const result = match(input)
        .with(
          P.array(P.optional(P.select('__proto__', P.number))),
          (selection) => {
            type t = Expect<
              Equal<typeof selection, { __proto__: (number | undefined)[] }>
            >;
            return selection;
          }
        )
        .otherwise(() => 'no match');

      expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(
        true
      );
      expect(Object.keys(result)).toEqual(['__proto__']);
      expect((result as any)['__proto__']).toEqual([1, undefined, 2]);
      expect(Object.getPrototypeOf(result)).toBe(Object.prototype);

      const control = match(input)
        .with(P.array(P.optional(P.select('x', P.number))), (selection) => {
          return selection;
        })
        .otherwise(() => 'no match');
      expect(control).toEqual({ x: [1, undefined, 2] });
    });

    it('should not pollute Object.prototype', () => {
      const before = Object.getOwnPropertyNames(Object.prototype);
      const input: number[] = [1, 2, 3];

      const result = match(input)
        .with(P.array(P.select('__proto__')), (selection) => selection)
        .otherwise(() => 'no match');
      expect(Object.keys(result)).toEqual(['__proto__']);

      match([] as number[])
        .with(P.array(P.select('__proto__')), () => null)
        .otherwise(() => null);
      for (const key of inheritedMemberKeys) {
        match(input)
          .with(P.array(P.select(key)), () => null)
          .otherwise(() => null);
      }

      expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(before);
      expect(({} as any).__proto__).toBe(Object.prototype);
    });
  });
});
