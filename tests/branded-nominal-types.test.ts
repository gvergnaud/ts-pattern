import { match, P } from '../src';

describe('Branded strings', () => {
  type BrandedId = string & { __brand: 'brandId' };
  type FooBar = { type: 'foo'; id: BrandedId; value: string } | { type: 'bar' };
  type State = {
    fooBar: FooBar;
    fooBarId: BrandedId;
  };

  it('should treat branded strings as default string, and not as objects', () => {
    const state: State = {
      fooBar: { type: 'foo', id: '' as BrandedId, value: 'value' },
      fooBarId: '' as BrandedId,
    };

    expect(
      match(state)
        .with(
          { fooBar: { type: 'foo' }, fooBarId: P.when((id) => id === '') },
          (x) => `Match: ${x.fooBar.value}`
        )
        .otherwise(() => 'nope')
    ).toEqual('Match: value');
  });

  it('issue #167', () => {
    const tag: unique symbol = Symbol();
    type Tagged<Token> = { readonly [tag]: Token };
    type Opaque<Type, Token = unknown> = Type & Tagged<Token>;

    const opaqueString = (Math.random() > 0.5 ? 'A' : 'B') as Opaque<'A' | 'B'>;

    match(opaqueString)
      .with('A' as Opaque<'A'>, () => 1)
      .with('B' as Opaque<'B'>, () => 2)
      .exhaustive();
  });

  it('issue #178', () => {
    const symbol: unique symbol = Symbol();

    interface Branded<key extends string> {
      [symbol]: { [k in key]: true };
    }

    type Brand<a, key extends string> = a & Branded<key>;
    type BrandId = Brand<number, 'BrandId'>;

    const a: number = 1;
    const b: BrandId = 1 as BrandId;

    expect(
      match({ a, b })
        .with({ a, b }, () => '1')
        .with({ a: P.number, b: P.number }, () => '2')
        .exhaustive()
    ).toEqual('1');
  });

  describe('issue #323: non-literal branded primitives must not satisfy exhaustiveness', () => {
    const tag: unique symbol = Symbol();
    type Tagged<Token> = { readonly [tag]: Token };
    type Opaque<Type, Token = unknown> = Type & Tagged<Token>;

    it('requires handling remaining values when matching a branded string', () => {
      type BrandedId = string & { __type: 'id' };
      const id = '123' as BrandedId;

      const f = (input: BrandedId) =>
        match(input)
          .with(id, () => 'matched')
          // @ts-expect-error BrandedId is not a literal type
          .exhaustive();

      expect(f('123' as BrandedId)).toEqual('matched');
      expect(() => f('456' as BrandedId)).toThrow();

      const exhaustive = (input: BrandedId) =>
        match(input)
          .with(id, () => 'matched')
          .with(P.string, () => 'other')
          .exhaustive();

      expect(exhaustive('123' as BrandedId)).toEqual('matched');
      expect(exhaustive('456' as BrandedId)).toEqual('other');
    });

    it('requires handling remaining values for branded number, boolean, bigint, and symbol', () => {
      type BrandedNumber = Opaque<number, 'num'>;
      type BrandedBoolean = boolean & { __brand: 'flag' };
      type BrandedBigInt = bigint & { __brand: 'big' };
      type BrandedSymbol = symbol & { __brand: 'sym' };
      type OptionalBrandedString = string & { __brand?: 'opt' };

      const num = 1 as BrandedNumber;
      const bool = true as BrandedBoolean;
      const big = 1n as BrandedBigInt;
      const sym = Symbol('a') as BrandedSymbol;
      const optStr = 'x' as OptionalBrandedString;

      const fNum = (input: BrandedNumber) =>
        match(input)
          .with(num, () => 'matched')
          // @ts-expect-error BrandedNumber is not a literal type
          .exhaustive();

      const fBool = (input: BrandedBoolean) =>
        match(input)
          .with(bool, () => 'matched')
          // @ts-expect-error BrandedBoolean is not a literal type
          .exhaustive();

      const fBig = (input: BrandedBigInt) =>
        match(input)
          .with(big, () => 'matched')
          // @ts-expect-error BrandedBigInt is not a literal type
          .exhaustive();

      const fSym = (input: BrandedSymbol) =>
        match(input)
          .with(sym, () => 'matched')
          // @ts-expect-error BrandedSymbol is not a literal type
          .exhaustive();

      const fOptStr = (input: OptionalBrandedString) =>
        match(input)
          .with(optStr, () => 'matched')
          // @ts-expect-error OptionalBrandedString is not a literal type
          .exhaustive();

      expect(fNum(num)).toEqual('matched');
      expect(fBool(bool)).toEqual('matched');
      expect(fBig(big)).toEqual('matched');
      expect(fSym(sym)).toEqual('matched');
      expect(fOptStr(optStr)).toEqual('matched');
    });

    it('requires handling remaining values for nested branded primitives and P.not', () => {
      type BrandedId = string & { __type: 'id' };
      const id = '123' as BrandedId;

      const fNested = (input: { id: BrandedId }) =>
        match(input)
          .with({ id }, () => 'matched')
          // @ts-expect-error BrandedId inside object pattern is not exhaustive
          .exhaustive();

      const fNot = (input: BrandedId) =>
        match(input)
          .with(P.not(id), () => 'not id')
          // @ts-expect-error P.not with non-literal branded string is not exhaustive
          .exhaustive();

      const fNotLiteral = (input: BrandedId) =>
        match(input)
          .with(P.not('123' as '123' & { __type: 'id' }), () => 'not 123')
          // @ts-expect-error P.not with a single branded literal is not exhaustive for BrandedId
          .exhaustive();

      expect(fNested({ id })).toEqual('matched');
      expect(fNot('456' as BrandedId)).toEqual('not id');
      expect(fNotLiteral('456' as BrandedId)).toEqual('not 123');
    });

    it('still supports exhaustive matching on branded literal unions', () => {
      const symA: unique symbol = Symbol('a');
      const symB: unique symbol = Symbol('b');

      const matchNum = (input: Opaque<1 | 2>) =>
        match(input)
          .with(1 as Opaque<1>, () => 'one')
          .with(2 as Opaque<2>, () => 'two')
          .exhaustive();

      const matchBool = (input: Opaque<boolean>) =>
        match(input)
          .with(true as Opaque<true>, () => 't')
          .with(false as Opaque<false>, () => 'f')
          .exhaustive();

      const matchBigInt = (input: Opaque<1n | 2n>) =>
        match(input)
          .with(1n as Opaque<1n>, () => 'one')
          .with(2n as Opaque<2n>, () => 'two')
          .exhaustive();

      const matchSym = (input: Opaque<typeof symA | typeof symB>) =>
        match(input)
          .with(symA as Opaque<typeof symA>, () => 'a')
          .with(symB as Opaque<typeof symB>, () => 'b')
          .exhaustive();

      expect(matchNum(1 as Opaque<1>)).toEqual('one');
      expect(matchBool(true as Opaque<true>)).toEqual('t');
      expect(matchBigInt(2n as Opaque<2n>)).toEqual('two');
      expect(matchSym(symB as Opaque<typeof symB>)).toEqual('b');
    });
  });
});
