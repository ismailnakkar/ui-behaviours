type Holdable = HTMLButtonElement | HTMLInputElement;

/**
 * Holds the button for `reason`: blocked (`aria-disabled="true"` on a page whose `<html>` has `data-hold-guard`, which
 * installUiBehaviours() and installSendHold() write; native `disabled` elsewhere); with the busy ring while `busy`
 * (default false); and with words in place of its own label until the last labelled reason lets go (none on an image
 * button): `label`'s, or with `words: true` the page's (the closest `data-waiting-label`: the button's, its form's, then
 * `<html>`'s; an empty one shows none). A `label` given wins over `words`. Holding again without words takes the
 * reason's words away. A wait the markup declared (`data-wait-for`) says its words in the page's `[data-hold-status]`
 * region, if it has one; a press's own wait (a report) only changes the button.
 */
export function hold(button: Holdable, reason: string, options?: {busy?: boolean; label?: string; words?: boolean}): void;

/**
 * Lets `reason` go; the button opens once no reason holds it, and its own label comes back once no labelled reason
 * holds it. A reason that does not hold it changes nothing. Its words leave the status region unless something else
 * was said there since.
 */
export function release(button: Holdable, reason: string): void;

/**
 * Claims the buttons declared to wait for `name` (`data-wait-for`) and returns those still waiting for it, marked
 * `data-claimed-by`, so the 5 s let-go of unclaimed waits leaves them to the caller. Empty once the wait let go, or
 * before the page printed them: call it once the page is parsed. Takes up the page's declared waits first if nothing
 * has yet.
 */
export function claim(name: string): Holdable[];
