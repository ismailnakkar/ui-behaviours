// The hold protocol's attributes (hold.js), read here so the package's own code can ask whether a button is held
// without that being part of the public API: package.json exports only ./hold.

/** Every reason holding the button; it is disabled while one does. */
export const HELD = 'data-held-by';

/** The held reasons that are working; aria-busy="true" while one is. */
export const BUSY = 'data-busy-by';

/** The held reasons that show waiting words, newest last; the idle label comes back once none is left. */
export const LABELLED = 'data-label-by';

/** Present once the button has been open since the page loaded: written once, kept after. */
export const OPENED = 'data-opened';

/** Whether any reason holds the button. */
export function isHeld(button) {
    return reasons(button, HELD).length > 0;
}

export function reasons(button, name) {
    return (button.getAttribute(name) ?? '').split(' ').filter(Boolean);
}
