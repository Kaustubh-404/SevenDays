// Scanlines (3 px period, 6% opacity) + vignette overlay (§17.6). Both are static, so they stay
// on in calm mode. Place inside a `relative` container.

export interface ScanlinesProps {
  /** Also darken the edges. Default true. */
  vignette?: boolean;
  className?: string;
}

export function Scanlines({ vignette = true, className }: ScanlinesProps) {
  return (
    <>
      <div aria-hidden="true" className={`bg-scanlines pointer-events-none absolute inset-0 ${className ?? ""}`} />
      {vignette ? <div aria-hidden="true" className="bg-vignette pointer-events-none absolute inset-0" /> : null}
    </>
  );
}
