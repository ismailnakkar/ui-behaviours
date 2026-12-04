type Holdable = HTMLButtonElement | HTMLInputElement;

/**
 * Holds the button for `reason`: blocked (`aria-disabled="true"` on a page whose `<html>` has `data-hold-guard`, which
 * installUiBehaviours() and installSendHold() write; native `disabled` elsewhere); with the busy ring while `busy`
 * (default false); and with words in place of its own label until the last labelled reason lets go (none on an image
 * button): `label`'s, or with `waitingLabel: true` the page's (the closest `data-waiting-label`: the button's, its
 * form's, then `<html>`'s; an empty one shows none). A `label` given wins over `waitingLabel`. Holding again without
 * words takes the reason's words away. With `afterPress: true`, for a wait a press started (a request, an upload, a
 * report), the button is shut at once with its own label and the ring and the words come together one second after the
 * press, so an answer within that second shows neither. The second is the press's: another after-press hold within it,
 * of any reason (a report, then the send), keeps it; after it the look changes at once. The press is the visitor's
 * click the page's boot notes; a wait no noted press started counts from its hold. A wait the markup declared
 * (`data-wait-for`) says its words in the page's `[data-hold-status]` region, if it has one; a press's own wait (a
 * report) only changes the button.
 */
export function hold(
    button: Holdable,
    reason: string,
    options?: {busy?: boolean; label?: string; waitingLabel?: boolean; afterPress?: boolean},
): void;

/**
 * Lets `reason` go; the button opens once no reason holds it, and its own label comes back once no labelled reason
 * holds it. A reason that does not hold it changes nothing, and says nothing. Its words leave the status region unless
 * something else was said there since. `say`'s words are said there, once, when the button is open: at once if this
 * release opened it, else when the last reason lets go, by any copy of the package (it watches `data-held-by`); never
 * if the button left the page first.
 */
export function release(button: Holdable, reason: string, options?: {say?: string}): void;

/**
 * Runs `then` once no reason holds the button: at once if none does now, else when the last one lets go, by any copy of
 * the package or a hand-written script (it watches `data-held-by`); never if the button left the page first. Declared
 * waits no copy has taken up yet are taken up first, as claim() does.
 */
export function onceOpen(button: Holdable, then: () => void): void;

/**
 * The buttons whose markup declares a wait for `name` (`data-wait-for`) within `within` (default: the document), held
 * or not, in document order.
 */
export function declared(name: string, within?: ParentNode): Holdable[];

/**
 * Says `words` in the page's `[data-hold-status]` region, as plain text. Empty words, or a page without the region,
 * say nothing.
 */
export function say(words: string): void;

/**
 * Claims the buttons declared to wait for `name` (`data-wait-for`) and returns those still waiting for it, marked
 * `data-claimed-by`, so the 5 s let-go of unclaimed waits leaves them to the caller. Empty once the wait let go, or
 * before the page printed them: call it once the page is parsed. Takes up the page's declared waits first if nothing
 * has yet.
 */
export function claim(name: string): Holdable[];
