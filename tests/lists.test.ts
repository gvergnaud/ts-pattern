import { match, P } from '../src';
import { Expect, Equal } from '../src/types/helpers';
import { Option, Blog } from './types-catalog/utils';

describe('List ([a])', () => {
  it('selects __proto__ as an own property from a populated array', () => {
    const result = match<number[]>([1, 2])
      .with(P.array(P.select('__proto__', P.number)), (selection) => selection)
      .run();

    expect(Object.keys(result)).toEqual(['__proto__']);
    expect(result.__proto__).toEqual([1, 2]);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

  it('selects __proto__ as an own property from an empty array', () => {
    const result = match<number[]>([])
      .with(P.array(P.select('__proto__', P.number)), (selection) => selection)
      .run();

    expect(Object.keys(result)).toEqual(['__proto__']);
    expect(result.__proto__).toEqual([]);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

  it('selects keys inherited from Object.prototype from a populated array', () => {
    const result = match<number[]>([1, 2])
      .with(
        P.array(P.select('constructor', P.number)),
        (selection) => selection
      )
      .run();

    expect(Object.keys(result)).toEqual(['constructor']);
    expect(result.constructor).toEqual([1, 2]);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

  it('selects __proto__ as an own property from a variadic tuple', () => {
    const result = match<number[]>([1, 2, 3])
      .with(
        [P.number, ...P.array(P.select('__proto__', P.number))],
        (selection) => selection
      )
      .otherwise(() => null);

    expect(Object.keys(result!)).toEqual(['__proto__']);
    expect(result!.__proto__).toEqual([2, 3]);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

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
});
