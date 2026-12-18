/*
 * The toast region over a modal (README, "Toasts"): an open modal <dialog> leaves the rest of the page under its
 * backdrop and inert, toasts and their close buttons too. While one is open the region lives in the topmost, as its
 * last child, shown as a manual popover so it sits in the top layer over the dialog, whatever transform or overflow
 * the dialog has; once the last modal closes, it goes back to its place.
 */

export const REGION = '[data-toasts]';

const MODAL = ':modal';

const POPOVER_OPEN = ':popover-open';

/** A popover that light dismiss and Escape leave alone: only the script shows and hides it. */
const MANUAL = 'manual';

/** The regions already following: one observer each, however often the toasts are installed. */
const followed = new WeakSet<HTMLElement>();

/** Moves the page's toast region into each modal dialog while it is the topmost open one. Later calls do nothing. */
export function followModals(): void {
    const region = document.querySelector<HTMLElement>(REGION);

    if (!region || followed.has(region)) {
        return;
    }

    followed.add(region);
    new ModalFollower(region).start();
}

class ModalFollower {
    readonly #region: HTMLElement;
    /** Where the region was printed, held by a comment while it lives in a dialog. */
    readonly #home: Comment = document.createComment(' data-toasts ');
    /** The open modals, in the order they opened: the last is on top. */
    #modals: HTMLDialogElement[] = [];
    readonly #observer = new MutationObserver((records) => {
        this.#note(records);
    });

    constructor(region: HTMLElement) {
        this.#region = region;
    }

    /** The modals open as the page boots (data-open-on-load), in document order: the browser keeps no other. */
    start(): void {
        this.#observer.observe(document.documentElement, {subtree: true, childList: true, attributeFilter: ['open']});
        this.#modals = [...document.querySelectorAll('dialog')].filter(isOpenModal);
        this.#place();
    }

    #note(records: MutationRecord[]): void {
        // A region the page took away (its body swapped by a script) is no longer followed.
        if (!this.#region.isConnected && !this.#home.isConnected) {
            this.#observer.disconnect();

            return;
        }

        for (const {target} of records) {
            if (target instanceof HTMLDialogElement && isOpenModal(target) && !this.#modals.includes(target)) {
                this.#modals.push(target);
            }
        }

        this.#place();
    }

    #place(): void {
        this.#modals = this.#modals.filter((dialog) => dialog.isConnected && isOpenModal(dialog));

        const top = this.#modals.at(-1);

        if (top) {
            this.#moveInto(top);
        } else {
            this.#moveHome();
        }
    }

    #moveInto(dialog: HTMLDialogElement): void {
        const region = this.#region;

        if (region.parentElement !== dialog) {
            if (!this.#home.isConnected) {
                region.before(this.#home);
            }

            dialog.append(region);
        }

        // Moving it hid it, if it was shown: a popover leaves the top layer as it leaves the document.
        if (typeof region.showPopover === 'function' && !region.matches(POPOVER_OPEN)) {
            region.popover = MANUAL;
            region.showPopover();
        }
    }

    #moveHome(): void {
        if (!this.#home.isConnected) {
            return;
        }

        if (typeof this.#region.hidePopover === 'function' && this.#region.matches(POPOVER_OPEN)) {
            this.#region.hidePopover();
        }

        this.#region.removeAttribute('popover');
        this.#home.replaceWith(this.#region);
    }
}

function isOpenModal(dialog: HTMLDialogElement): boolean {
    return dialog.open && dialog.matches(MODAL);
}
