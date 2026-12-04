// `LocalOnly<T>`: the brand for values that must never leave the device (§15.4 layer 2, FR-PRIV-001): ghost
// names and numbers, memory hints, pass recipients' labels, room keys. Only `apps/web/src/lib/ghosts/` creates
// them (via `localOnly`). Request bodies are typed `NoLocalOnly<B>`, so passing one anywhere inside a body is a
// compile error; the runtime scanner (scanner.ts) is the second line of defence.

declare const LOCAL_ONLY: unique symbol;

/** A value that stays on this device. The brand exists only at the type level (zero runtime cost). */
export type LocalOnly<T> = T & { readonly [LOCAL_ONLY]: true };

/** Marks a value as local-only. Identity at runtime. */
export function localOnly<T>(value: T): LocalOnly<T> {
  return value as LocalOnly<T>;
}

/**
 * Unwraps a local-only value for on-device use (rendering, building a wa.me link on the device). Never pass the
 * result to the network layer: the runtime scanner will block it anyway.
 */
export function revealLocal<T>(value: LocalOnly<T>): T {
  return value;
}

type IsAny<T> = 0 extends 1 & T ? true : false;
type Brand = { readonly [LOCAL_ONLY]: true };
/** `true` if T (or any member of a union T) is branded local-only. */
type HasBrand<T> = true extends (T extends Brand ? true : false) ? true : false;

/**
 * Deeply maps every `LocalOnly` (also as a union member) to `never`, leaving everything else as is. Use as
 * `function post<B>(path: string, body: B & NoLocalOnly<B>)`: an argument containing a LocalOnly anywhere is not
 * assignable, so it fails to compile. `any` passes through (the runtime scanner still checks it).
 */
export type NoLocalOnly<T> =
  IsAny<T> extends true
    ? T
    : HasBrand<T> extends true
      ? never
      : T extends (...args: never[]) => unknown
        ? T
        : T extends object
          ? { [K in keyof T]: NoLocalOnly<T[K]> }
          : T;

/** Type-level helper: `true` if T contains a LocalOnly anywhere. */
export type ContainsLocalOnly<T> = [T] extends [NoLocalOnly<T>]
  ? [NoLocalOnly<T>] extends [T]
    ? false
    : true
  : true;
