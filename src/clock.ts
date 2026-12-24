/*
 * The clock the waits, the dialog opening and the toasts time by: the page's monotonic performance.now(), which no
 * change to the system clock moves. A slice of hardened Firefox builds has no `performance` (it is null there): those
 * pages fall back to Date.now(), so every behaviour still runs, and only a system clock change during a wait shifts it.
 */

/** Milliseconds on the page's clock: only the difference between two readings means anything. */
export function now(): number {
    return performanceClock()?.now() ?? Date.now();
}

/**
 * When the event happened, on now()'s clock. Its timeStamp counts from performance.now()'s origin, which Date.now()
 * does not share: without performance, the time it is handled stands in.
 */
export function eventTime(event: Event): number {
    return performanceClock() === null ? now() : event.timeStamp;
}

// The DOM types promise a performance object, which hardened Firefox leaves null.
function performanceClock(): Performance | null {
    const page: {performance?: Performance | null} = globalThis;

    return typeof page.performance?.now === 'function' ? page.performance : null;
}
