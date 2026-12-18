/** tabindex="-1": script may focus the element, Tab still skips it. */
const FOCUSABLE_FROM_SCRIPT = -1;

/** Wraps an install function so only its first call runs. */
export function once(install: () => void): () => void {
    let installed = false;

    return () => {
        if (!installed) {
            installed = true;
            install();
        }
    };
}

/** The element matching selector at or above the event's target: a click on a button's icon lands on the icon. */
export function closestTo<E extends Element = HTMLElement>({target}: Event, selector: string): E | null {
    return target instanceof Element ? target.closest<E>(selector) : null;
}

/** A click that opens a link elsewhere (a new tab, a new window, a download), not a plain left click. */
export function opensElsewhere(event: MouseEvent): boolean {
    return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/** A submit's method and target values the behaviours act on. */
export const GET = 'get';
export const DIALOG = 'dialog';
export const NEW_TAB = '_blank';

/**
 * What a submit does, read from the attributes (the button's formmethod/formtarget first): a field named "method" or
 * "target" hides form.method and form.target. A form with no method uses GET.
 */
export function submitMethod(form: HTMLFormElement, submitter: HTMLElement | null | undefined): string {
    return (submitter?.getAttribute('formmethod') ?? form.getAttribute('method') ?? GET).toLowerCase();
}

export function submitTarget(form: HTMLFormElement, submitter: HTMLElement | null | undefined): string {
    return submitter?.getAttribute('formtarget') ?? form.getAttribute('target') ?? '';
}

/** An input or a textarea: a field with a value to copy and text to select. */
export function isField(element: EventTarget | null | undefined): element is HTMLInputElement | HTMLTextAreaElement {
    return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;
}

export function isRadio(element: EventTarget | null | undefined): element is HTMLInputElement {
    return element instanceof HTMLInputElement && element.type === 'radio';
}

export function isCheckbox(element: EventTarget | null | undefined): element is HTMLInputElement {
    return element instanceof HTMLInputElement && element.type === 'checkbox';
}

/**
 * Focuses an element that takes no focus of its own, such as <main> or a heading, giving it tabindex="-1" first, so the
 * page needs none in its markup; a tabindex the page set is kept. A missing element leaves focus where it is.
 */
export function moveFocusTo(element: HTMLElement | null | undefined, options?: FocusOptions): void {
    if (!element) {
        return;
    }

    if (!element.hasAttribute('tabindex')) {
        element.tabIndex = FOCUSABLE_FROM_SCRIPT;
    }

    element.focus(options);
}

/** Whether the element may move: the browser has the Web Animations API and the visitor asks for no reduced motion. */
export function mayAnimate(element: Element): boolean {
    return typeof element.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
}
