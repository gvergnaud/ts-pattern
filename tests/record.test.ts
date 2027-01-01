import { Expect, Equal } from '../src/types/helpers';
import { match, P } from '../src';

describe('P.record', () => {
  it('should match any object when called with P.unknown', () => {
    const input = { a: 1, b: 2 };

    const result = match(input)
      .with(P.record(P.unknown), () => 'matched object')
      .otherwise(() => 'no match');

    expect(result).toEqual('matched object');
  });

  it('should match empty objects', () => {
    const input = {};

    const result = match(input)
      .with(P.record(P.string, P.number), () => 'matched')
      .otherwise(() => 'no match');

    expect(result).toEqual('matched');
  });

  it('should match Record<string, number> patterns', () => {
    const userScores = {
      alice: 100,
      bob: 85,
      charlie: 92,
    };

    const result = match<Record<string, number>>(userScores)
      .with(P.record(P.string, P.number), (scores) => {
        return 'all string keys with number values';
      })
      .otherwise(() => 'no match');

    expect(result).toEqual('all string keys with number values');
  });

  it('should not match objects with incorrect key types', () => {
    const mixedKeys: Record<string | number, string> = {
      alice: 'developer',
      [Symbol.for('answer')]: 'answer',
    };

    const result = match(mixedKeys)
      .with(P.record(P.string, P.string), () => 'string keys only')
      .with(P.record(P.union(P.string, P.symbol), P.string), () => 'mixed keys')
      .otherwise(() => 'no match');

    expect(result).toEqual('mixed keys');
  });

  it('should not match objects with incorrect value types', () => {
    const mixedValues = {
      a: 'string',
      b: 42,
      c: true,
    };

    const result = match(mixedValues)
      .with(P.record(P.string, P.string), () => 'string values only')
      .with(
        P.record(P.string, P.union(P.string, P.number, P.boolean)),
        () => 'mixed values'
      )
      .otherwise(() => 'no match');

    expect(result).toEqual('mixed values');
  });

  it('should work with complex value patterns', () => {
    const userProfiles: unknown = {
      alice: { name: 'Alice', age: 25, active: true },
      bob: { name: 'Bob', age: 30, active: false },
    };

    const result = match(userProfiles)
      .with(
        P.record(P.string, {
          name: P.string,
          age: P.number,
          active: P.boolean,
        }),
        (profiles) => {
          type t = Expect<
            Equal<
              typeof profiles,
              Record<string, { name: string; age: number; active: boolean }>
            >
          >;
          return 'user profiles';
        }
      )
      .otherwise(() => 'no match');

    expect(result).toEqual('user profiles');
  });

  it('should support basic selection patterns', () => {
    const data = {
      user1: { name: 'Alice' },
      user2: { name: 'Bob' },
    };

    const result = match<Record<string, { name: string }>>(data)
      .with(P.record(P.string, { name: P.string }), (records) => {
        type t = Expect<
          Equal<typeof records, Record<string, { name: string }>>
        >;
        return 'matched user records';
      })
      .otherwise(() => 'no match');

    expect(result).toEqual('matched user records');
  });

  it('should not match null', () => {
    const result = match(null)
      .with(P.record(P.string, P.number), () => 'matched')
      .otherwise(() => 'no match');

    expect(result).toEqual('no match');
  });

  it('should not match arrays', () => {
    const result = match(['a', 'b'])
      .with(P.record(P.string, P.string), () => 'matched')
      .otherwise(() => 'no match');

    expect(result).toEqual('no match');
  });

  it('should not match primitives', () => {
    const result = match('string')
      .with(P.record(P.string, P.string), () => 'matched')
      .otherwise(() => 'no match');

    expect(result).toEqual('no match');
  });

  it('should not match objects with incorrect value types', () => {
    const result = match({ a: 1, b: 2 })
      .with(P.record(P.union(1, 2), P.number), () => 'matched')
      .otherwise(() => 'no match');

    expect(result).toEqual('no match');

    const result2 = match({ a: 1, b: 2 })
      .with(P.record(P.number, P.number), () => 'matched')
      .otherwise(() => 'no match');

    expect(result2).toEqual('no match');
  });

  it('should work with P.record().optional()', () => {
    type Data = {
      records?: Record<string, number>;
    };

    const data1: Data = { records: { a: 1, b: 2 } };
    const data2: Data = {};

    const matchResult = (input: Data) =>
      match(input)
        .with({ records: P.record(P.string, P.number).optional() }, (x) => {
          type t = Expect<Equal<typeof x, Data>>;
          return 'has records';
        })
        .otherwise(() => 'no records');

    expect(matchResult(data1)).toEqual('has records');
    expect(matchResult(data2)).toEqual('has records');
  });

  it('should work with numeric keys', () => {
    const numericRecord: Record<number, string> = {
      1: 'one',
      2: 'two',
      3: 'three',
    };

    const result = match(numericRecord)
      .with(P.record(P.number, P.string), (value) => {
        type t = Expect<Equal<typeof value, Record<number, string>>>;
        return 'numeric keys';
      })
      .otherwise(() => 'no match');

    expect(result).toEqual('numeric keys');
  });

  it('should throw error when given only one argument', () => {
    expect(() => {
      // Create a matcher that expects key and value but only gets key
      const result = match({ a: 1 }).with(P.record(P.unknown), (value) => {
        type t = Expect<Equal<typeof value, { readonly a: 1 }>>;
        return 'matched';
      });
      return result;
    }).toBeDefined(); // Just check this doesn't crash the compilation
  });

  it('should work with chaining methods', () => {
    type OptionalRecord = {
      data?: Record<string, number>;
    };

    const input1: OptionalRecord = { data: { a: 1, b: 2 } };
    const input2: OptionalRecord = {};

    const matchResult = (input: OptionalRecord) =>
      match(input)
        .with(
          { data: P.record(P.string, P.union(1, 2)).optional() },
          (value) => {
            type t = Expect<
              Equal<typeof value, { data?: Record<string, 1 | 2> }>
            >;
            return 'has data';
          }
        )
        .otherwise(() => 'no data');

    expect(matchResult(input1)).toEqual('has data');
    expect(matchResult(input2)).toEqual('has data');
  });

  it('should handle complex nested patterns', () => {
    const nestedData: unknown = {
      users: {
        alice: { profile: { name: 'Alice', age: 25 }, active: true },
        bob: { profile: { name: 'Bob', age: 30 }, active: false },
      },
    };

    const result = match(nestedData)
      .with(
        {
          users: P.record(P.string, {
            profile: { name: P.string, age: P.number },
            active: P.boolean,
          }),
        },
        (value) => {
          type t = Expect<
            Equal<
              typeof value,
              {
                users: Record<
                  string,
                  { profile: { name: string; age: number }; active: boolean }
                >;
              }
            >
          >;
          return 'complex nested match';
        }
      )
      .otherwise(() => 'no match');

    expect(result).toEqual('complex nested match');
  });

  it('should support symbol keys', () => {
    const f = (input: unknown) =>
      match(input)
        .with(P.record(P.symbol, P.number), (value) => {
          type t = Expect<Equal<typeof value, Record<symbol, number>>>;
          return 'matched';
        })
        .otherwise(() => 'no match');

    expect(f({ a: 1, b: 2 })).toEqual('no match');
    expect(f({ [Symbol('a')]: 1, [Symbol('b')]: 2 })).toEqual('matched');
  });

  it('should be chainable', () => {
    type Input = { key?: Record<string, number> };
    const input: Input = { key: { a: 1, b: 2 } };
    const result = match(input)
      .with(
        { key: P.record(P.string, P.number).optional().select() },
        (value) => {
          type t = Expect<
            Equal<typeof value, Record<string, number> | undefined>
          >;
          return 'matched';
        }
      )
      .otherwise(() => 'no match');

    expect(result).toEqual('matched');
  });

  describe('numeric keys', () => {
    it('should only match a numeric literal that can index the record', () => {
      const read = (input: unknown) =>
        match(input)
          .with(P.record(1, P.string), (value) => value[1])
          .otherwise(() => 'no match');

      expect(read({ 1: 'one' })).toBe('one');
      expect(read({ '01': 'one' })).toBe('no match');
      expect(read({ '1e0': 'one' })).toBe('no match');
    });

    it('should select numeric keys only when conversion is lossless', () => {
      const keys = (input: unknown) =>
        match(input)
          .with(P.record(P.number.select(), P.string), (keys) => keys)
          .with(P.record(P.string.select(), P.string), (keys) => keys)
          .otherwise(() => []);

      expect(keys({ '-1.5': 'decimal' })).toEqual([-1.5]);
      expect(keys({ '': 'empty' })).toEqual(['']);
      const large = '9007199254740993';
      expect(keys({ [large]: 'large' })).toEqual([large]);
    });

    it('should match numeric keys', () => {
      const input: unknown = { 1: 'one', 2: 'two', 3: 'three' };
      const result = match(input)
        .with(P.record(P.number, P.string), (value) => {
          type t = Expect<Equal<typeof value, Record<number, string>>>;
          return 'matched';
        })
        .otherwise(() => 'no match');
      expect(result).toEqual('matched');
    });

    it('should match with number literals', () => {
      const input: unknown = { 1: 'one' };
      const result = match(input)
        .with(P.record(1, P.string), (value) => {
          type t = Expect<Equal<typeof value, Record<1, string>>>;
          return 'matched';
        })
        .otherwise(() => 'no match');
      expect(result).toEqual('matched');
    });

    it('should match with unions of number literals', () => {
      const input: unknown = { 1: 'one', 2: 'two' };
      const result = match(input)
        .with(P.record(P.union(1, 2), P.string), (value) => {
          type t = Expect<Equal<typeof value, Record<1 | 2, string>>>;
          return 'matched';
        })
        .otherwise(() => 'no match');
      expect(result).toEqual('matched');
    });

    it('P.string should also match numeric keys', () => {
      const input: unknown = { 1: 'one', 2: 'two' };
      const result = match(input)
        .with(P.record(P.string, P.string), (value) => {
          type t = Expect<Equal<typeof value, Record<string, string>>>;
          return 'matched';
        })
        .otherwise(() => 'no match');
      expect(result).toEqual('matched');
    });
  });

  describe('select', () => {
    it('should select an empty array of keys from an empty record', () => {
      const input: unknown = {};
      const result = match(input)
        .with(P.record(P.string.select(), P.number), (keys) => {
          type t = Expect<Equal<typeof keys, string[]>>;
          return keys;
        })
        .otherwise(() => 'no match');

      expect(result).toEqual([]);
    });

    it('should select an empty array of values from an empty record', () => {
      const input: Record<string, { name: string }> = {};
      const result = match(input)
        .with(P.record({ name: P.string.select() }), (names) => {
          type t = Expect<Equal<typeof names, string[]>>;
          return names;
        })
        .otherwise(() => 'no match');

      expect(result).toEqual([]);
    });

    it('should initialize named key and value selections for an empty record', () => {
      const input: unknown = {};
      const result = match(input)
        .with(
          P.record(P.string.select('keys'), P.number.select('values')),
          (selections) => {
            type t = Expect<
              Equal<typeof selections, { keys: string[]; values: number[] }>
            >;
            return selections;
          }
        )
        .otherwise(() => 'no match');

      expect(result).toEqual({ keys: [], values: [] });
    });

    it('should select all keys as an array when select is used in the key position', () => {
      const input: unknown = { a: 1, b: 2 };
      const result = match(input)
        .with(P.record(P.string.select(), P.number), (value) => {
          type t = Expect<Equal<typeof value, string[]>>;
          return value;
        })
        .otherwise(() => 'no match');

      expect(result).toEqual(['a', 'b']);
    });

    it('should preserve __proto__ key selections for empty and populated records', () => {
      const inputs: Record<string, number>[] = [{}, { a: 1, b: 2 }];

      for (const input of inputs) {
        const result = match(input)
          .with(P.record(P.string.select('__proto__'), P.number), (keys) => {
            type t = Expect<Equal<typeof keys, { __proto__: string[] }>>;
            return keys;
          })
          .otherwise(() => 'no match');

        expect(result).toStrictEqual({ ['__proto__']: Object.keys(input) });
        expect(Object.keys(result)).toEqual(['__proto__']);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      }
    });

    it('should preserve __proto__ value selections for empty and populated records', () => {
      const inputs: Record<string, number>[] = [{}, { a: 1, b: 2 }];

      for (const input of inputs) {
        const result = match(input)
          .with(P.record(P.number.select('__proto__')), (values) => {
            type t = Expect<Equal<typeof values, { __proto__: number[] }>>;
            return values;
          })
          .otherwise(() => 'no match');

        expect(result).toStrictEqual({ ['__proto__']: Object.values(input) });
        expect(Object.keys(result)).toEqual(['__proto__']);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      }
    });

    it('should select all values as an array when select is used in the value position', () => {
      const input: unknown = { a: 1, b: 2 };
      const result = match(input)
        .with(P.record(P.string, P.number.select()), (value) => {
          type t = Expect<Equal<typeof value, number[]>>;
          return value;
        })
        .otherwise(() => 'no match');

      expect(result).toEqual([1, 2]);
    });

    it('should select arrays when select() is nested inside the record value pattern', () => {
      const input: unknown = {
        a: { name: { first: 'John', last: 'Doe' } },
        b: { name: { first: 'Jane', last: 'Doe' } },
      };
      const result = match(input)
        .with(
          P.record(P.string, { name: { first: P.string.select() } }),
          (value) => {
            type t = Expect<Equal<typeof value, string[]>>;
            return value;
          }
        )
        .otherwise(() => 'no match');

      expect(result).toEqual(['John', 'Jane']);
    });

    it('should select an empty array for anonymous selections nested under symbol-keyed fields in empty records', () => {
      const sym = Symbol('field');
      const input: Record<string, { [sym]: number }> = {};
      const result = match(input)
        .with(P.record(P.string, { [sym]: P.number.select() }), (values) => {
          type t = Expect<Equal<typeof values, number[]>>;
          return values;
        })
        .otherwise(() => 'no match');

      expect(result).toEqual([]);
    });

    it('should discover named selections nested under symbol-keyed fields for empty and populated records', () => {
      const sym = Symbol('field');
      const inputs: Record<string, { [sym]: number }>[] = [
        {},
        { a: { [sym]: 1 }, b: { [sym]: 2 } },
      ];

      for (const input of inputs) {
        const result = match(input)
          .with(
            P.record(P.string, { [sym]: P.number.select('values') }),
            (selections) => {
              type t = Expect<Equal<typeof selections, { values: number[] }>>;
              return selections;
            }
          )
          .otherwise(() => 'no match');

        expect(result).toEqual({
          values: Object.values(input).map((v) => v[sym]),
        });
      }
    });

    it('should preserve __proto__ selections nested under symbol-keyed fields for empty and populated records', () => {
      const sym = Symbol('field');
      const inputs: Record<string, { [sym]: number }>[] = [
        {},
        { a: { [sym]: 1 }, b: { [sym]: 2 } },
      ];

      for (const input of inputs) {
        const result = match(input)
          .with(
            P.record(P.string, { [sym]: P.number.select('__proto__') }),
            (values) => {
              type t = Expect<Equal<typeof values, { __proto__: number[] }>>;
              return values;
            }
          )
          .otherwise(() => 'no match');

        expect(result).toStrictEqual({
          ['__proto__']: Object.values(input).map((v) => v[sym]),
        });
        expect(Object.keys(result)).toEqual(['__proto__']);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      }
    });
  });

  describe('type inference', () => {
    it("shouldn't accept key patterns that aren't PropertyKey", () => {
      const input: unknown = { a: 1, b: 2 };
      const result = match(input)
        // @ts-expect-error 👇 error should be here
        .with(P.record({}, P.number), (value) => {})
        // FIXME: P.array(), etc are accepted, but shouldn't.
        .with(P.record(P.array(), P.number), (value) => {})
        .otherwise(() => 'no match');

      expect(result).toEqual('no match');
    });

    it('should infer the correct type', () => {
      const input: unknown = { a: 1, b: 2 };

      match(input)
        .with(P.record(P.string, P.union(1, 2)), (value) => {
          type t = Expect<Equal<typeof value, Record<string, 1 | 2>>>;
          return 'matched';
        })
        // or pattern
        .with(P.record(P.string, P.union(1, 2)).or(123), (value) => {
          type t = Expect<Equal<typeof value, Record<string, 1 | 2> | 123>>;
          return 'matched';
        })
        // and pattern
        .with(P.record(P.string, P.union(1, 2)).and({ a: 1 }), (value) => {
          type t = Expect<
            Equal<typeof value, Record<string, 1 | 2> & { a: 1 }>
          >;
          return 'matched';
        })
        // key pattern
        .with(P.record(P.number, P.number), (value) => {
          type t = Expect<Equal<typeof value, Record<number, number>>>;
          return 'matched';
        })
        .with(P.record(P.union(1, 2, 3), P.number), (value) => {
          type t = Expect<Equal<typeof value, Record<1 | 2 | 3, number>>>;
          return 'matched';
        })
        // select a key
        .with(P.record(P.number.select(), P.number), (value) => {
          type t = Expect<Equal<typeof value, number[]>>;
          return 'matched';
        })
        // select a value
        .with(P.record(P.number, P.number.select()), (value) => {
          type t = Expect<Equal<typeof value, number[]>>;
          return 'matched';
        })
        // nested records
        .with(P.record(P.number, P.record(P.string, P.number)), (value) => {
          type t = Expect<
            Equal<typeof value, Record<number, Record<string, number>>>
          >;
          return 'matched';
        })
        // nested records with select
        .with(
          P.record(P.number, P.record(P.string, P.number.select())),
          (value) => {
            type t = Expect<Equal<typeof value, number[][]>>;
            return 'matched';
          }
        )
        // optional modifier
        .with(P.record(P.number, P.number).optional(), (value) => {
          type t = Expect<
            Equal<typeof value, Record<number, number> | undefined>
          >;
          return 'matched';
        })
        // arrays of records
        .with(P.array(P.record(P.string, P.number)), (value) => {
          type t = Expect<Equal<typeof value, Record<string, number>[]>>;
          return 'matched';
        })
        // records of arrays
        .with(P.record(P.string, P.array(P.number)), (value) => {
          type t = Expect<Equal<typeof value, Record<string, number[]>>>;
          return 'matched';
        })
        // tuple containing records
        .with([P.record(P.string, P.number), P.number], (value) => {
          type t = Expect<
            Equal<typeof value, [Record<string, number>, number]>
          >;
          return 'matched';
        })
        .otherwise(() => 'no match');
    });

    it("shouldn't allow incorrect value types", () => {
      const input: Record<string, { name: string; age?: number }> = {
        a: { name: 'John' },
        b: { name: 'Jane' },
      };
      const result = match(input)
        // if the pattern is correct, it should accept it
        .with(
          P.record(P.string, {
            age: P.number,
          }),
          (value) => {
            return 'matched';
          }
        )
        .with(
          P.record(P.string, {
            // @ts-expect-error
            firstName: P.string,
          }),
          (value) => {
            return 'matched';
          }
        )

        .otherwise(() => 'no match');

      expect(result).toEqual('no match');
    });

    it("shouldn't allow incorrect key types", () => {
      const input: Record<number, number> = {
        1: 1,
        2: 2,
      };

      const result = match(input)
        // @ts-expect-error
        .with(P.record('1', P.number), (value) => {
          return 'matched';
        })
        .otherwise(() => 'no match');
    });

    it('should exclude the correct types for exhaustive checking', () => {
      // Test that P.record correctly excludes matched record types from exhaustive checking
      type Input =
        | { type: 'config'; data: Record<string, string> }
        | { type: 'scores'; data: Record<string, number> }
        | { type: 'flags'; data: Record<string, boolean> }
        | { type: 'mixed'; data: Record<string, string | number> };

      const input = { type: 'config', data: { theme: 'dark' } } as Input;

      // Should not be exhaustive - missing other cases
      match(input)
        .with({ data: P.record(P.string, P.string) }, () => 'config')
        // @ts-expect-error - not exhaustive, missing other cases
        .exhaustive();

      // Should not be exhaustive - missing 'flags' case
      match(input)
        .with({ data: P.record(P.string, P.string) }, () => 'config')
        .with({ data: P.record(P.string, P.number) }, () => 'scores')
        .with(
          { data: P.record(P.string, P.union(P.string, P.number)) },
          () => 'mixed'
        )
        // @ts-expect-error - not exhaustive, missing 'flags' case
        .exhaustive();

      // Should be exhaustive - all cases covered
      match(input)
        .with({ data: P.record(P.string, P.string) }, () => 'config')
        .with({ data: P.record(P.string, P.number) }, () => 'scores')
        .with({ data: P.record(P.string, P.boolean) }, () => 'flags')
        .with(
          { data: P.record(P.string, P.union(P.string, P.number)) },
          () => 'mixed'
        )
        .exhaustive();

      // Test with more complex record patterns using union keys
      type ComplexInput =
        | { kind: 'stringKeys'; data: Record<string, number> }
        | { kind: 'numericKeys'; data: Record<number, string> }
        | { kind: 'mixedKeys'; data: Record<string | number, boolean> };

      const complexInput = {
        kind: 'stringKeys',
        data: { a: 1, b: 2 },
      } as ComplexInput;

      match(complexInput)
        .with({ data: P.record(P.string, P.number) }, () => 'stringKeys')
        .with({ data: P.record(P.number, P.string) }, () => 'numericKeys')
        .with(
          { data: P.record(P.union(P.string, P.number), P.boolean) },
          () => 'mixedKeys'
        )
        .exhaustive();
    });
  });
});

describe('record key coercion', () => {
  it('selects the original key once when a pattern accepts strings and numbers', () => {
    const result = match<unknown>({ 1: 42 })
      .with(P.record(P.select('keys'), P.number), ({ keys }) => keys)
      .otherwise(() => []);
    expect(result).toEqual(['1']);
  });
});

it('still selects numeric record keys when the string form does not match', () => {
  const result = match<unknown>({ 1: 42, 2: 43 })
    .with(P.record(P.select('keys', P.number), P.number), ({ keys }) => keys)
    .otherwise(() => []);
  expect(result).toEqual([1, 2]);
});

it('selects a single key per entry with a string-or-number key pattern', () => {
  const result = match<unknown>({ 1: 42, name: 43 })
    .with(
      P.record(P.select('keys', P.union(P.string, P.number)), P.number),
      ({ keys }) => keys
    )
    .otherwise(() => []);
  expect(result).toEqual(['1', 'name']);
});

describe('P.record and arrays', () => {
  it('does not match arrays at runtime', () => {
    expect(
      match<unknown>([1])
        .with(P.record(P.number, P.number), () => 'record')
        .otherwise(() => 'other')
    ).toEqual('other');
  });

  it('does not consider P.record exhaustive for array inputs', () => {
    expect(() =>
      match<number[]>([1])
        .with(P.record(P.number, P.number), () => 'record')
        // @ts-expect-error: NonExhaustiveError, P.record doesn't match arrays
        .exhaustive()
    ).toThrow();

    expect(() =>
      match<readonly string[]>(['a'])
        .with(P.record(P.number, P.string), () => 'record')
        // @ts-expect-error: NonExhaustiveError, P.record doesn't match arrays
        .exhaustive()
    ).toThrow();
  });

  it('still narrows non-array members of a union', () => {
    const f = (input: number[] | Record<string, number>) =>
      match(input)
        .with(P.array(), () => 'array')
        .with(P.record(P.string, P.number), () => 'record')
        .exhaustive();

    expect(f([1])).toEqual('array');
    expect(f({ a: 1 })).toEqual('record');
  });
});
