import {
  Drop,
  Equal,
  Expect,
  Iterator,
  LeastUpperBound,
  Take,
  IntersectObjects,
  UpdateAt,
  IsReadonlyArray,
  IsLiteral,
} from '../src/types/helpers';

describe('helpers', () => {
  describe('Take', () => {
    it('should correctly return the start of a tuple', () => {
      type cases = [
        Expect<Equal<Take<[1, 2, 3], Iterator<0>>, []>>,
        Expect<Equal<Take<[1, 2, 3], Iterator<1>>, [1]>>,
        Expect<Equal<Take<[1, 2, 3], Iterator<2>>, [1, 2]>>,
        Expect<Equal<Take<[1, 2, 3], Iterator<3>>, [1, 2, 3]>>,
        Expect<Equal<Take<[1, 2, 3], Iterator<4>>, [1, 2, 3]>>
      ];
    });

    it('should correctly return the start of a readonly tuple', () => {
      type cases = [
        Expect<Equal<Take<readonly [1, 2, 3], Iterator<0>>, []>>,
        Expect<Equal<Take<readonly [1, 2, 3], Iterator<1>>, [1]>>,
        Expect<Equal<Take<readonly [1, 2, 3], Iterator<2>>, [1, 2]>>,
        Expect<Equal<Take<readonly [1, 2, 3], Iterator<3>>, [1, 2, 3]>>,
        Expect<Equal<Take<readonly [1, 2, 3], Iterator<4>>, [1, 2, 3]>>
      ];
    });
  });

  describe('Drop', () => {
    it('should correctly remove the n first elements of a tuple', () => {
      type cases = [
        Expect<Equal<Drop<[1, 2, 3], Iterator<0>>, [1, 2, 3]>>,
        Expect<Equal<Drop<[1, 2, 3], Iterator<1>>, [2, 3]>>,
        Expect<Equal<Drop<[1, 2, 3], Iterator<2>>, [3]>>,
        Expect<Equal<Drop<[1, 2, 3], Iterator<3>>, []>>,
        Expect<Equal<Drop<[1, 2, 3], Iterator<4>>, []>>
      ];
    });

    it('should correctly remove the n first elements of a readonly tuple', () => {
      type cases = [
        Expect<
          Equal<Drop<readonly [1, 2, 3], Iterator<0>>, readonly [1, 2, 3]>
        >,
        Expect<Equal<Drop<readonly [1, 2, 3], Iterator<1>>, [2, 3]>>,
        Expect<Equal<Drop<readonly [1, 2, 3], Iterator<2>>, [3]>>,
        Expect<Equal<Drop<readonly [1, 2, 3], Iterator<3>>, []>>,
        Expect<Equal<Drop<readonly [1, 2, 3], Iterator<4>>, []>>
      ];
    });
  });

  describe('UpdateAt', () => {
    type cases = [
      Expect<
        Equal<UpdateAt<readonly [1, 2, 3], Iterator<0>, true>, [true, 2, 3]>
      >,
      Expect<
        Equal<UpdateAt<readonly [1, 2, 3], Iterator<1>, true>, [1, true, 3]>
      >,
      Expect<
        Equal<UpdateAt<readonly [1, 2, 3], Iterator<2>, true>, [1, 2, true]>
      >,
      Expect<Equal<UpdateAt<readonly [1, 2, 3], Iterator<3>, true>, [1, 2, 3]>>,
      Expect<Equal<UpdateAt<readonly [1, 2, 3], Iterator<4>, true>, [1, 2, 3]>>
    ];
  });

  describe('LeastUpperBound', () => {
    it('If both a and b extend each other, it should pick b', () => {
      class B {}
      class A extends B {}
      type t = Expect<Equal<LeastUpperBound<A | B, B>, B>>;
    });
  });

  describe('IntersectObjects', () => {
    it('', () => {
      type x = IntersectObjects<
        | { k: 'a'; value: number; a: string }
        | { k: 'b'; value: string; b: string }
        | { k: 'c'; value: number; c: string }
      >;

      type t = Expect<
        Equal<
          x,
          {
            k: 'a' | 'b' | 'c';
            value: number | string;
            a: string;
            b: string;
            c: string;
          }
        >
      >;

      type t2 = Expect<
        Equal<
          IntersectObjects<
            | { k: 'a'; value: number }
            | { k: 'b'; value: string }
            | { k: 'c'; value: number }
          >,
          {
            k: 'a' | 'b' | 'c';
            value: number | string;
          }
        >
      >;

      type t3 = Expect<
        Equal<
          IntersectObjects<
            | { type: 1; data: number }
            | { type: 'two'; data: string }
            | { type: 3; data: boolean }
            | { type: 4 }
          >,
          { type: 1 | 'two' | 3 | 4; data: number | string | boolean }
        >
      >;
    });
  });

  describe('IsReadonlyArray', () => {
    type t1 = IsReadonlyArray<readonly []>;
    type test1 = Expect<Equal<t1, true>>;
    type t2 = IsReadonlyArray<readonly number[]>;
    type test2 = Expect<Equal<t2, true>>;
    type t3 = IsReadonlyArray<readonly [number]>;
    type test3 = Expect<Equal<t3, true>>;
    type t4 = IsReadonlyArray<readonly [number, ...(readonly any[])]>;
    type test4 = Expect<Equal<t4, true>>;
    type t5 = IsReadonlyArray<readonly [...(readonly any[]), number]>;
    type test5 = Expect<Equal<t5, true>>;

    type t6 = IsReadonlyArray<[]>;
    type test6 = Expect<Equal<t6, false>>;
    type t7 = IsReadonlyArray<number[]>;
    type test7 = Expect<Equal<t7, false>>;
    type t8 = IsReadonlyArray<[number]>;
    type test8 = Expect<Equal<t8, false>>;
    type t9 = IsReadonlyArray<[number, ...any[]]>;
    type test9 = Expect<Equal<t9, false>>;
    type t10 = IsReadonlyArray<[...any[], number]>;
    type test10 = Expect<Equal<t10, false>>;
  });

  describe('IsLiteral', () => {
    const uniqueSym: unique symbol = Symbol();
    const brand: unique symbol = Symbol();

    type cases = [
      Expect<Equal<IsLiteral<null>, true>>,
      Expect<Equal<IsLiteral<undefined>, true>>,
      Expect<Equal<IsLiteral<'a'>, true>>,
      Expect<Equal<IsLiteral<1>, true>>,
      Expect<Equal<IsLiteral<true>, true>>,
      Expect<Equal<IsLiteral<1n>, true>>,
      Expect<Equal<IsLiteral<typeof uniqueSym>, true>>,
      Expect<Equal<IsLiteral<string>, false>>,
      Expect<Equal<IsLiteral<number>, false>>,
      Expect<Equal<IsLiteral<boolean>, false>>,
      Expect<Equal<IsLiteral<bigint>, false>>,
      Expect<Equal<IsLiteral<symbol>, false>>,
      Expect<Equal<IsLiteral<string & { __type: 'id' }>, false>>,
      Expect<Equal<IsLiteral<string & { __type?: 'id' }>, false>>,
      Expect<Equal<IsLiteral<string & { readonly [brand]: 'id' }>, false>>,
      Expect<Equal<IsLiteral<number & { readonly [brand]: 'id' }>, false>>,
      Expect<Equal<IsLiteral<boolean & { readonly [brand]: 'id' }>, false>>,
      Expect<Equal<IsLiteral<bigint & { readonly [brand]: 'id' }>, false>>,
      Expect<Equal<IsLiteral<symbol & { readonly [brand]: 'id' }>, false>>,
      Expect<Equal<IsLiteral<'a' & { readonly [brand]: 'id' }>, true>>,
      Expect<Equal<IsLiteral<1 & { readonly [brand]: 'id' }>, true>>,
      Expect<Equal<IsLiteral<true & { readonly [brand]: 'id' }>, true>>,
      Expect<Equal<IsLiteral<1n & { readonly [brand]: 'id' }>, true>>,
      Expect<
        Equal<IsLiteral<typeof uniqueSym & { readonly [brand]: 'id' }>, true>
      >
    ];
  });
});
