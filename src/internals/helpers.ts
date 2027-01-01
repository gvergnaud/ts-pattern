/**
 * @module
 * @private
 * @internal
 */

import * as symbols from './symbols';
import { SelectionType } from '../types/FindSelected';
import { Pattern, Matcher, MatcherType, AnyMatcher } from '../types/Pattern';

// @internal
export const isObject = (value: unknown): value is Object =>
  Boolean(value && typeof value === 'object');

//   @internal
export const isMatcher = (
  x: unknown
): x is Matcher<unknown, unknown, MatcherType, SelectionType> => {
  const pattern = x as Matcher<unknown, unknown, MatcherType, SelectionType>;
  return pattern && !!pattern[symbols.matcher];
};

// @internal
const isOptionalPattern = (
  x: unknown
): x is Matcher<unknown, unknown, 'optional', SelectionType> => {
  return isMatcher(x) && x[symbols.matcher]().matcherType === 'optional';
};

// tells us if the value matches a given pattern.
// @internal
export const matchPattern = (
  pattern: any,
  value: any,
  select: (key: string, value: unknown) => void
): boolean => {
  if (isMatcher(pattern)) {
    const matcher = pattern[symbols.matcher]();
    const { matched, selections } = matcher.match(value);
    if (matched && selections) {
      const keys = Object.keys(selections);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        select(key, selections[key]);
      }
    }
    return matched;
  }

  if (isObject(pattern)) {
    if (!isObject(value)) return false;

    // Tuple pattern
    if (Array.isArray(pattern)) {
      if (!Array.isArray(value)) return false;

      const patternLength = pattern.length;

      // Categorize elements in a single pass, reading each pattern element
      // exactly once. Start elements are stored as they are read so that a
      // variadic pattern can be matched from the stored copies without
      // re-reading the pattern, matching main's getter read counts.
      const startPatterns: any[] = [];
      let endPatterns: any[] | null = null;
      let variadicPatterns: AnyMatcher[] | null = null;

      for (let i = 0; i < patternLength; i++) {
        const subpattern = pattern[i];
        if (isMatcher(subpattern) && subpattern[symbols.isVariadic]) {
          if (variadicPatterns === null) variadicPatterns = [];
          variadicPatterns.push(subpattern);
        } else if (variadicPatterns !== null) {
          if (endPatterns === null) endPatterns = [];
          endPatterns.push(subpattern);
        } else {
          startPatterns.push(subpattern);
        }
      }

      if (variadicPatterns === null) {
        // Non-variadic tuple: match index-wise, re-reading the pattern as
        // main's Array#every does. `i in pattern` preserves Array#every's
        // hole-skipping on sparse patterns.
        if (patternLength !== value.length) return false;
        for (let i = 0; i < patternLength; i++) {
          if (!(i in pattern)) continue;
          if (!matchPattern(pattern[i], value[i], select)) return false;
        }
        return true;
      }

      if (variadicPatterns.length > 1) {
        throw new Error(
          `Pattern error: Using \`...P.array(...)\` several times in a single pattern is not allowed.`
        );
      }

      const ends = endPatterns === null ? [] : endPatterns;

      if (value.length < startPatterns.length + ends.length) {
        return false;
      }

      const startValues = value.slice(0, startPatterns.length);
      const endValues =
        ends.length === 0 ? [] : value.slice(-ends.length);
      const middleValues = value.slice(
        startPatterns.length,
        ends.length === 0 ? Infinity : -ends.length
      );

      return (
        startPatterns.every((subPattern, i) =>
          matchPattern(subPattern, startValues[i], select)
        ) &&
        ends.every((subPattern, i) =>
          matchPattern(subPattern, endValues[i], select)
        ) &&
        matchPattern(variadicPatterns[0], middleValues, select)
      );
    }

    // Object pattern: iterate keys with a loop to avoid allocating a closure.
    const keys = Reflect.ownKeys(pattern);
    if (Array.isArray(value)) {
      let hasOwnKey = false;
      for (let i = 0; i < keys.length; i++) {
        if (Object.hasOwn(value, keys[i])) {
          hasOwnKey = true;
          break;
        }
      }
      if (!hasOwnKey) return false;
    }
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const subPattern = pattern[k];

      if (
        !((k in value || isOptionalPattern(subPattern)) &&
          matchPattern(subPattern, value[k], select))
      ) {
        return false;
      }
    }
    return true;
  }

  return Object.is(value, pattern);
};

// @internal
export const getSelectionKeys = (pattern: any): string[] => {
  if (isObject(pattern)) {
    if (isMatcher(pattern)) {
      return pattern[symbols.matcher]().getSelectionKeys?.() ?? [];
    }
    if (Array.isArray(pattern)) return flatMap(pattern, getSelectionKeys);
    return flatMap(Reflect.ownKeys(pattern), (key) =>
      getSelectionKeys(pattern[key])
    );
  }
  return [];
};

// @internal
export const flatMap = <a, b>(
  xs: readonly a[],
  f: (v: a) => readonly b[]
): b[] => xs.reduce<b[]>((acc, x) => acc.concat(f(x)), []);
