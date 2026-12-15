import {afterEach, beforeEach, describe, expect, it, type MockInstance, vi} from 'vitest';

let focus: MockInstance<HTMLElement['focus']>;
let scrollIntoView: MockInstance<Element['scrollIntoView']>;

// A refused field is focused as the behaviours are installed, once per page: each case loads a fresh copy after its
// markup.
async function install(markup: string): Promise<void> {
    document.body.innerHTML = markup;
    const {installUiBehaviours} = await import('../src/index.js');

    installUiBehaviours();
}

/** The name of each element focus() and scrollIntoView() were called on, in order. */
const focusedAndCentred = (): string[][] => [
    focus.mock.contexts.map((field) => (field as HTMLInputElement).name),
    scrollIntoView.mock.contexts.map((field) => (field as HTMLInputElement).name),
];

/** The focused element's name, as a refused field has one. */
const focusedName = (): string | undefined => (document.activeElement as HTMLInputElement | null)?.name;

beforeEach(() => {
    vi.resetModules();
    focus = vi.spyOn(HTMLElement.prototype, 'focus');
    scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
});

afterEach(() => {
    document.body.innerHTML = '';
});

describe('data-focus-invalid on install', () => {
    it('focuses the first refused field in document order without scrolling, then centres it', async () => {
        await install(`
            <main data-focus-invalid>
                <form><input name="email"><input name="name" aria-invalid="true"></form>
                <form><input name="password" aria-invalid="true"></form>
            </main>`);

        expect(focusedAndCentred()).toEqual([['name'], ['name']]);
        expect(focusedName()).toBe('name');
        expect(focus).toHaveBeenCalledWith({preventScroll: true});
        expect(scrollIntoView).toHaveBeenCalledWith({block: 'center'});
        expect(focus.mock.invocationCallOrder[0]).toBeLessThan(scrollIntoView.mock.invocationCallOrder[0]!);
    });

    it('takes only the fields under the opt-in, one form\'s', async () => {
        await install(`
            <form><input name="search" aria-invalid="true"></form>
            <form data-focus-invalid><input name="url" aria-invalid="true"></form>`);

        expect(focusedAndCentred()).toEqual([['url'], ['url']]);
    });

    // A dialog's own autofocus owns focus inside it.
    it('skips a refused field inside a dialog', async () => {
        await install(`
            <div data-focus-invalid>
                <dialog><form><input name="alias" aria-invalid="true"></form></dialog>
                <form><input name="url" aria-invalid="true"></form>
            </div>`);

        expect(focusedAndCentred()).toEqual([['url'], ['url']]);
    });

    // happy-dom matches no :modal, so the open modal is answered for it.
    it('does nothing while a modal dialog is open', async () => {
        const querySelector = document.querySelector.bind(document);
        vi.spyOn(document, 'querySelector').mockImplementation((selector: string) => (
            selector === 'dialog:modal' ? querySelector('dialog[open]') : querySelector(selector)
        ));

        await install(`
            <div data-focus-invalid>
                <dialog data-open-on-load><p>Save your recovery codes.</p></dialog>
                <form><input name="url" aria-invalid="true"></form>
            </div>`);

        expect(document.querySelector('dialog')!.open).toBe(true);
        expect(focusedAndCentred()).toEqual([[], []]);
    });

    // happy-dom's checkVisibility() reads display, visibility and opacity, but not a browser's [hidden] rule.
    it('skips a hidden refused field for the next one seen', async () => {
        await install(`
            <form data-focus-invalid>
                <div style="display: none"><textarea name="body" aria-invalid="true"></textarea></div>
                <input name="secret" aria-invalid="true" style="visibility: hidden">
                <input name="file" type="file" aria-invalid="true" style="opacity: 0">
                <input name="title" aria-invalid="true">
            </form>`);

        expect(focusedAndCentred()).toEqual([['title'], ['title']]);
    });

    it('does nothing when every refused field is hidden', async () => {
        await install(`
            <form data-focus-invalid>
                <textarea name="body" aria-invalid="true" style="display: none"></textarea>
                <input name="file" type="file" aria-invalid="true" style="opacity: 0">
            </form>`);

        expect(focusedAndCentred()).toEqual([[], []]);
    });

    // happy-dom gives every element a box, so only the visibility half of the fallback shows here.
    it('skips a hidden refused field where checkVisibility() is missing', async () => {
        const checkVisibility = Object.getOwnPropertyDescriptor(Element.prototype, 'checkVisibility')!;
        delete (Element.prototype as Partial<Element>).checkVisibility;

        try {
            await install(`
                <form data-focus-invalid>
                    <input name="secret" aria-invalid="true" style="visibility: hidden">
                    <input name="title" aria-invalid="true">
                </form>`);
        } finally {
            Object.defineProperty(Element.prototype, 'checkVisibility', checkVisibility);
        }

        expect(focusedAndCentred()).toEqual([['title'], ['title']]);
    });

    it('focuses a refused radio group\'s first enabled radio and centres the group', async () => {
        await install(`
            <form data-focus-invalid>
                <fieldset name="method" role="radiogroup" aria-invalid="true">
                    <legend>Method</legend>
                    <input type="radio" name="bank" value="bank" disabled>
                    <input type="radio" name="paypal" value="paypal">
                    <input type="radio" name="usdt" value="usdt">
                </fieldset>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(focusedAndCentred()).toEqual([['paypal'], ['method']]);
        expect(focusedName()).toBe('paypal');
        expect(focus).toHaveBeenCalledWith({preventScroll: true});
        expect(scrollIntoView).toHaveBeenCalledWith({block: 'center'});
    });

    it('focuses a refused radio group after an earlier refused field', async () => {
        await install(`
            <form data-focus-invalid>
                <input name="title" aria-invalid="true">
                <fieldset name="method" role="radiogroup" aria-invalid="true">
                    <legend>Method</legend>
                    <input type="radio" name="paypal" value="paypal">
                </fieldset>
            </form>`);

        expect(focusedAndCentred()).toEqual([['title'], ['title']]);
    });

    it('focuses a refused radio group\'s checked radio', async () => {
        await install(`
            <form data-focus-invalid>
                <fieldset name="method" aria-invalid="true">
                    <legend>Method</legend>
                    <input type="radio" name="paypal" value="paypal">
                    <input type="radio" name="usdt" value="usdt" checked>
                </fieldset>
            </form>`);

        expect(focusedAndCentred()).toEqual([['usdt'], ['method']]);
    });

    it('skips a refused radio group with no enabled radio for the next field', async () => {
        await install(`
            <form data-focus-invalid>
                <fieldset name="method" role="radiogroup" aria-invalid="true">
                    <legend>Method</legend>
                    <input type="radio" name="bank" value="bank" disabled>
                    <input type="radio" name="paypal" value="paypal" disabled>
                </fieldset>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(focusedAndCentred()).toEqual([['title'], ['title']]);
    });

    // focus() on a disabled field moves nothing, so the field is tried, then left for the next.
    it('skips a refused field that takes no focus for the next field', async () => {
        await install(`
            <form data-focus-invalid>
                <input name="locked" aria-invalid="true" disabled>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(focusedAndCentred()).toEqual([['locked', 'title'], ['title']]);
        expect(focusedName()).toBe('title');
    });

    it('does nothing without data-focus-invalid', async () => {
        await install('<form><input name="url" aria-invalid="true"></form>');

        expect(focusedAndCentred()).toEqual([[], []]);
    });

    it('does nothing when no field is refused', async () => {
        await install('<form data-focus-invalid><input name="url" aria-invalid="false"><input name="alias"></form>');

        expect(focusedAndCentred()).toEqual([[], []]);
    });
});

/** The page's first marked message. */
const message = (): HTMLElement => document.querySelector<HTMLElement>('[data-focus-invalid-fallback]')!;

// The page's error message that names no field on it (a refusal of the whole form, an error summary whose fields are
// gone): it takes the focus only when no refused field does.
describe('data-focus-invalid-fallback on install', () => {
    it('focuses the message when no field is refused, giving it tabindex="-1"', async () => {
        await install(`
            <main data-focus-invalid>
                <p data-focus-invalid-fallback>Your session expired. Send the form again.</p>
                <form><input name="email"></form>
            </main>`);

        expect(document.activeElement).toBe(message());
        expect(message().getAttribute('tabindex')).toBe('-1');
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('keeps the tabindex the page printed', async () => {
        await install(`
            <div data-focus-invalid>
                <div data-focus-invalid-fallback tabindex="-1" role="alert">The payout could not be sent.</div>
            </div>`);

        expect(document.activeElement).toBe(message());
        expect(message().getAttribute('tabindex')).toBe('-1');
    });

    it('leaves the message to a refused field, which always wins', async () => {
        await install(`
            <main data-focus-invalid>
                <p data-focus-invalid-fallback>Check the fields below.</p>
                <form><input name="url" aria-invalid="true"></form>
            </main>`);

        expect(focusedAndCentred()).toEqual([['url'], ['url']]);
        expect(focusedName()).toBe('url');
        expect(message().hasAttribute('tabindex')).toBe(false);
    });

    it('focuses the message when no refused field takes the focus', async () => {
        await install(`
            <form data-focus-invalid>
                <p data-focus-invalid-fallback>The code expired.</p>
                <textarea name="body" aria-invalid="true" style="display: none"></textarea>
                <input name="locked" aria-invalid="true" disabled>
                <fieldset name="method" role="radiogroup" aria-invalid="true">
                    <input type="radio" name="paypal" value="paypal" disabled>
                </fieldset>
            </form>`);

        expect(document.activeElement).toBe(message());
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('skips a hidden message, or one in a dialog, for the next one seen', async () => {
        await install(`
            <main data-focus-invalid>
                <p id="hidden" data-focus-invalid-fallback style="display: none">Hidden.</p>
                <dialog><p id="boxed" data-focus-invalid-fallback>In a dialog.</p></dialog>
                <p id="seen" data-focus-invalid-fallback>The link could not be saved.</p>
            </main>`);

        expect(document.activeElement?.id).toBe('seen');
        expect(document.getElementById('hidden')!.hasAttribute('tabindex')).toBe(false);
        expect(document.getElementById('boxed')!.hasAttribute('tabindex')).toBe(false);
    });

    it('does nothing for a message outside data-focus-invalid', async () => {
        await install(`
            <p data-focus-invalid-fallback>Your session expired.</p>
            <form data-focus-invalid><input name="email"></form>`);

        expect(document.activeElement).toBe(document.body);
        expect(message().hasAttribute('tabindex')).toBe(false);
    });

    // happy-dom matches no :modal, so the open modal is answered for it.
    it('does nothing while a modal dialog is open', async () => {
        const querySelector = document.querySelector.bind(document);
        vi.spyOn(document, 'querySelector').mockImplementation((selector: string) => (
            selector === 'dialog:modal' ? querySelector('dialog[open]') : querySelector(selector)
        ));

        await install(`
            <main data-focus-invalid>
                <dialog data-open-on-load><p>Save your recovery codes.</p></dialog>
                <p data-focus-invalid-fallback>The codes could not be made.</p>
            </main>`);

        expect(document.activeElement).not.toBe(message());
        expect(message().hasAttribute('tabindex')).toBe(false);
    });
});
