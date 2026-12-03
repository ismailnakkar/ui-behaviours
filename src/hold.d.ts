/**
 * Holds the button for `reason`: disabled; with the busy ring while `busy` (default false: only a check before the
 * first press rings); and with words in place of its own label until the last labelled reason lets go (none on an image
 * button): `label`'s, or with `words: true` the page's (the closest `data-waiting-label`: the button's, its form's, then
 * `<html>`'s; an empty one shows none). A `label` given wins over `words`. Holding again without words takes the
 * reason's words away. Holding a button found open marks it `data-opened`: it has been open, so a press was possible.
 */
export function hold(
    button: HTMLButtonElement | HTMLInputElement,
    reason: string,
    options?: {busy?: boolean; label?: string; words?: boolean},
): void;

/**
 * Whether the button is held and has not been open since the page loaded (no `data-opened`): its first wait, before
 * any press was possible. False for a button nothing holds. For a waiter that only joins a first wait.
 */
export function waitsToOpen(button: HTMLButtonElement | HTMLInputElement): boolean;

/**
 * Lets `reason` go; the button opens once no reason holds it (marked `data-opened` from then on), and takes back the
 * focus it had when held. Its own label comes back once no labelled reason holds it.
 */
export function release(button: HTMLButtonElement | HTMLInputElement, reason: string): void;
