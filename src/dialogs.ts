import {closestTo} from './helpers.js';
import {openByPress} from './opening-press.js';

/** closedby's light-dismiss value, polyfilled where the browser lacks it. */
const CLOSED_BY_ANY = 'any';

/** The dialog a press landed on outside its box: a selection dragged out of the body must not close it. */
let pressedBackdrop: HTMLDialogElement | null = null;

/** A link clicked to open elsewhere: a new tab, a new window, a download. */
function followsLink(opener: Element, event: MouseEvent): boolean {
    return opener instanceof HTMLAnchorElement
        && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
}

/**
 * data-show-modal="id": the button or link opens the dialog with that id as a modal. A link's href stays the fallback:
 * a modified click, or a page without the dialog, follows it.
 */
export function showModal(event: MouseEvent): void {
    const opener = closestTo(event, '[data-show-modal]');
    const dialog = opener ? document.getElementById(opener.dataset.showModal ?? '') : null;

    if (!opener || !(dialog instanceof HTMLDialogElement) || event.defaultPrevented || followsLink(opener, event)) {
        return;
    }

    event.preventDefault();

    if (!dialog.open) {
        openByPress(dialog);
    }
}

/** data-close-modal: the button closes its dialog. preventDefault(): a submit button closes without sending its form. */
export function closeModal(event: MouseEvent): void {
    const dialog = closestTo(event, '[data-close-modal]')?.closest('dialog');

    if (dialog && !event.defaultPrevented) {
        event.preventDefault();
        dialog.close();
    }
}

/** data-open-on-load: each dialog not open yet opens as a modal. */
export function openOnLoad(): void {
    for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[data-open-on-load]')) {
        if (!dialog.open) {
            dialog.showModal();
        }
    }
}

function lightDismissIsNative(): boolean {
    return 'closedBy' in HTMLDialogElement.prototype;
}

// A backdrop click lands on the dialog element itself, outside its box.
function backdropDialogOf({target, clientX, clientY}: MouseEvent): HTMLDialogElement | null {
    if (!(target instanceof HTMLDialogElement) || !target.open || target.getAttribute('closedby') !== CLOSED_BY_ANY) {
        return null;
    }

    const box = target.getBoundingClientRect();
    const inside = clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;

    return inside ? null : target;
}

/** closedby="any" where the browser lacks it: notes the dialog whose backdrop the press started on. */
export function pressBackdrop(event: PointerEvent): void {
    pressedBackdrop = lightDismissIsNative() ? null : backdropDialogOf(event);
}

/** closedby="any" where the browser lacks it: a press that starts and ends on the backdrop closes the dialog. */
export function closeOnBackdrop(event: MouseEvent): void {
    const dialog = pressedBackdrop;

    pressedBackdrop = null;

    if (dialog && backdropDialogOf(event) === dialog) {
        dialog.close();
    }
}
