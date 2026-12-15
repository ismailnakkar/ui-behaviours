import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

let focus;
let scrollIntoView;

// A refused field is focused as the behaviours are installed, once per page: each case loads a fresh copy after its
// markup.
async function install(markup) {
    document.body.innerHTML = markup;
    const {installUiBehaviours} = await import('../src/index.js');

    installUiBehaviours();
}

const focusedAndCentred = () => [
    focus.mock.contexts.map((field) => field.name),
    scrollIntoView.mock.contexts.map((field) => field.name),
];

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
        expect(document.activeElement.name).toBe('name');
        expect(focus).toHaveBeenCalledWith({preventScroll: true});
        expect(scrollIntoView).toHaveBeenCalledWith({block: 'center'});
        expect(focus.mock.invocationCallOrder[0]).toBeLessThan(scrollIntoView.mock.invocationCallOrder[0]);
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
        vi.spyOn(document, 'querySelector').mockImplementation((selector) => (
            selector === 'dialog:modal' ? querySelector('dialog[open]') : querySelector(selector)
        ));

        await install(`
            <div data-focus-invalid>
                <dialog data-open-on-load><p>Save your recovery codes.</p></dialog>
                <form><input name="url" aria-invalid="true"></form>
            </div>`);

        expect(document.querySelector('dialog').open).toBe(true);
        expect(focusedAndCentred()).toEqual([[], []]);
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
