/**
 * Error when the given input value does not match any included pattern
 * and .exhaustive() was specified
 */
export class NonExhaustiveError extends Error {
  constructor(public input: unknown) {
    let displayedValue;
    try {
      displayedValue =
        typeof input === 'number'
          ? Object.is(input, -0)
            ? '-0'
            : String(input)
          : JSON.stringify(input);
    } catch (e) {
      displayedValue = undefined;
    }
    if (displayedValue === undefined) {
      try {
        displayedValue = String(input);
      } catch (e) {
        displayedValue = '<unserializable>';
      }
    }
    super(`Pattern matching error: no pattern matches value ${displayedValue}`);
  }
}
