/**
 * Holds the button for `reason`: disabled; with the busy ring while `busy` (default false: only a check before the
 * first press rings); and with `label`'s words in place of its own label until the last labelled reason lets go (none
 * on an image button). Holding again without a label takes the reason's words away.
 */
export function hold(
    button: HTMLButtonElement | HTMLInputElement,
    reason: string,
    options?: {busy?: boolean; label?: string},
): void;

/**
 * Lets `reason` go; the button opens once no reason holds it, and takes back the focus it had when held. Its own label
 * comes back once no labelled reason holds it.
 */
export function release(button: HTMLButtonElement | HTMLInputElement, reason: string): void;
