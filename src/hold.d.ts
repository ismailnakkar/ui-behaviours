/** Holds the button for `reason`: disabled, with the busy ring while `busy` (default true). */
export function hold(button: HTMLButtonElement | HTMLInputElement, reason: string, options?: {busy?: boolean}): void;

/** Lets `reason` go; the button opens once no reason holds it, and takes back the focus it had when held. */
export function release(button: HTMLButtonElement | HTMLInputElement, reason: string): void;

/** Whether any reason holds the button. */
export function isHeld(button: HTMLButtonElement | HTMLInputElement): boolean;
