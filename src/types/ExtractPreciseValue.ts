import type { GuardIntersection, GuardValueWrapper, Override } from './Pattern';
import type {
  BuiltInObjects,
  Compute,
  Contains,
  IsPlainObject,
  IsReadonlyArray,
  LeastUpperBound,
  MaybeAddReadonly,
  Primitives,
  ValueOf,
} from './helpers';

type ReduceExtractPreciseValue<
  a,
  bs extends readonly any[]
> = bs extends readonly [infer b, ...infer tail]
  ? ReduceExtractPreciseValue<ExtractPreciseValue<a, b>, tail>
  : a;

export type ExtractPreciseValue<a, b> = 0 extends 1 & b
  ? // inlining IsAny for perf
    a
  : b extends Override<infer b1>
  ? b1
  : b extends GuardValueWrapper<infer b1>
  ? 0 extends 1 & a
    ? b1
    : b1 extends a
    ? b1
    : ExtractPreciseValue<a, b1>
  : b extends GuardIntersection<infer parts>
  ? ReduceExtractPreciseValue<a, parts>
  : unknown extends b
  ? a
  : // inlining IsAny for perf
  0 extends 1 & a
  ? b
  : [b] extends [Primitives]
  ? // Fast path for primitive and literal patterns, skipping
    // the array, Map, Set and object checks below. This is
    // important to keep exhaustive matching on large enums
    // and literal unions performant.
    LeastUpperBound<a, b>
  : b extends readonly any[]
  ? ExtractPreciseArrayValue<a, b, IsReadonlyArray<a>>
  : b extends Map<infer bk, infer bv>
  ? a extends Map<infer ak, infer av>
    ? Map<ExtractPreciseValue<ak, bk>, ExtractPreciseValue<av, bv>>
    : LeastUpperBound<a, b>
  : b extends Set<infer bv>
  ? a extends Set<infer av>
    ? Set<ExtractPreciseValue<av, bv>>
    : LeastUpperBound<a, b>
  : // We add `Error` to the excludeUnion because
  // We want to consider them like primitive values in this context.
  IsPlainObject<b, BuiltInObjects | Error> extends true
  ? a extends object
    ? a extends b
      ? a
      : b extends a
      ? Contains<b, never> extends true
        ? never
        : // An empty object `{}` in a pattern means
        // that this key must be non-nullable.
        // If we find a key in `b` that doesn't exist in `a`
        // and that contains `{}`, then the pattern does not match.
        Contains<Omit<b, keyof a>, {}> extends true
        ? never
        : // If values have no keys in common, return `b`
        [Exclude<keyof a, keyof b>] extends [never]
        ? b
        : // Otherwise return `b` with keys of `a`
          // that do not exist on `b`.
          // It can only be optional properties,
          // otherwise `b extends a` wouldn't
          // not have passed.
          Compute<b & Omit<a, keyof b>>
      : [keyof a & keyof b] extends [never]
      ? never
      : // use `b` to extract precise values on `a`.
      // This has the effect of preserving the optional
      // property modifier (?:) of b in the output type.
      {
          [k in keyof b]: k extends keyof a
            ? ExtractPreciseValue<a[k], b[k]>
            : b[k];
        } extends infer bValues
      ? // If any of the pattern's keys extracted `never`, the
        // pattern doesn't match this member of the input union.
        // Checking this before merging the properties of `a`
        // is important for performance: it lets us skip the
        // expensive `Compute<... & ...>` for all members of the
        // input union the pattern doesn't match.
        Contains<bValues, never> extends true
        ? never
        : Compute<
            // Keep other properties of `a`
            {
              // `in keyof a as ...` preserves property modifiers,
              // unlike `in keyof Exclude<keyof a, keyof b>`.
              [k in keyof a as k extends keyof b ? never : k]: a[k];
            } & bValues
          >
      : never
    : LeastUpperBound<a, b>
  : LeastUpperBound<a, b>;

type ExtractPreciseArrayValue<
  a,
  b,
  isReadonly extends boolean,
  startOutput extends any[] = [],
  endOutput extends any[] = []
> = a extends readonly (infer aItem)[]
  ? b extends readonly []
    ? MaybeAddReadonly<[...startOutput, ...endOutput], isReadonly>
    : b extends readonly [infer b1, ...infer bRest]
    ? a extends readonly [infer a1, ...infer aRest]
      ? ExtractPreciseValue<a1, b1> extends infer currentValue
        ? [currentValue] extends [never]
          ? never
          : ExtractPreciseArrayValue<
              aRest,
              bRest,
              isReadonly,
              [...startOutput, currentValue],
              endOutput
            >
        : never
      : ExtractPreciseValue<aItem, b1> extends infer currentValue
      ? [currentValue] extends [never]
        ? never
        : ExtractPreciseArrayValue<
            aItem[],
            bRest,
            isReadonly,
            [...startOutput, currentValue],
            endOutput
          >
      : never
    : b extends readonly [...infer bInit, infer b1]
    ? a extends readonly [...infer aInit, infer a1]
      ? ExtractPreciseValue<a1, b1> extends infer currentValue
        ? [currentValue] extends [never]
          ? never
          : ExtractPreciseArrayValue<
              aInit,
              bInit,
              isReadonly,
              startOutput,
              [...endOutput, currentValue]
            >
        : never
      : ExtractPreciseValue<aItem, b1> extends infer currentValue
      ? [currentValue] extends [never]
        ? never
        : ExtractPreciseArrayValue<
            aItem[],
            bInit,
            isReadonly,
            startOutput,
            [...endOutput, currentValue]
          >
      : never
    : ExtractPreciseValue<aItem, ValueOf<b>> extends infer currentValue
    ? [currentValue] extends [never]
      ? never
      : MaybeAddReadonly<
          [...startOutput, ...currentValue[], ...endOutput],
          isReadonly
        >
    : never
  : LeastUpperBound<a, b>;
