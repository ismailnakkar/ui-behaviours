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

/** happy-dom matches no :modal, so the open modal is answered for it. */
function answerOpenModal(): void {
    const querySelector = document.querySelector.bind(document);
    vi.spyOn(document, 'querySelector').mockImplementation((selector: string) => (
        selector === 'dialog:modal' ? querySelector('dialog[open]') : querySelector(selector)
    ));
}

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

    it('does nothing while a modal dialog is open', async () => {
        answerOpenModal();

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

    it('does nothing while a modal dialog is open', async () => {
        answerOpenModal();

        await install(`
            <main data-focus-invalid>
                <dialog data-open-on-load><p>Save your recovery codes.</p></dialog>
                <p data-focus-invalid-fallback>The codes could not be made.</p>
            </main>`);

        expect(document.activeElement).not.toBe(message());
        expect(message().hasAttribute('tabindex')).toBe(false);
    });
});

/** The page's first error summary. */
const summary = (): HTMLElement => document.querySelector<HTMLElement>('[data-error-summary]')!;

// laravel-form-fields' <x-form-fields::error-summary>, GOV.UK's error summary: it takes the focus before any refused
// field.
describe('data-error-summary on install', () => {
    it('focuses the summary before the first refused field, without centring', async () => {
        await install(`
            <main data-focus-invalid>
                <div data-error-summary tabindex="-1">
                    <h2>There is a problem</h2>
                    <ul><li><a href="#url">The URL is not valid.</a></li></ul>
                </div>
                <form><input id="url" name="url" aria-invalid="true"></form>
            </main>`);

        expect(document.activeElement).toBe(summary());
        expect(focus.mock.contexts).toEqual([summary()]);
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('wins over the fallback message too, and gives a summary without a tabindex tabindex="-1"', async () => {
        await install(`
            <main data-focus-invalid>
                <p data-focus-invalid-fallback>The form expired.</p>
                <div data-error-summary><h2>There is a problem</h2></div>
            </main>`);

        expect(document.activeElement).toBe(summary());
        expect(summary().getAttribute('tabindex')).toBe('-1');
        expect(message().hasAttribute('tabindex')).toBe(false);
    });

    it('focuses the first refused field as before when the page has no summary', async () => {
        await install(`
            <form data-focus-invalid>
                <p data-focus-invalid-fallback>Check the fields below.</p>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(focusedAndCentred()).toEqual([['title'], ['title']]);
        expect(focusedName()).toBe('title');
    });

    it('focuses the fallback message as before when the page has no summary and no refused field', async () => {
        await install(`
            <main data-focus-invalid>
                <p data-focus-invalid-fallback>The form expired.</p>
            </main>`);

        expect(document.activeElement).toBe(message());
    });

    it('skips a hidden summary for the first refused field', async () => {
        await install(`
            <form data-focus-invalid>
                <div data-error-summary tabindex="-1" style="display: none">There is a problem</div>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(focusedAndCentred()).toEqual([['title'], ['title']]);
    });

    it('does nothing for a summary outside data-focus-invalid', async () => {
        await install(`
            <div data-error-summary tabindex="-1">There is a problem</div>
            <form data-focus-invalid><input name="title" aria-invalid="true"></form>`);

        expect(focusedName()).toBe('title');
    });

    it('does nothing while a modal dialog is open', async () => {
        answerOpenModal();

        await install(`
            <main data-focus-invalid>
                <dialog data-open-on-load><p>Save your recovery codes.</p></dialog>
                <div data-error-summary tabindex="-1">There is a problem</div>
                <form><input name="title" aria-invalid="true"></form>
            </main>`);

        expect(document.querySelector('dialog')!.open).toBe(true);
        expect(document.activeElement).not.toBe(summary());
        expect(focusedAndCentred()).toEqual([[], []]);
    });

    // A closed dialog's summary is the dialog's, not the page's: the page's own summary, else its refused field, leads.
    it('leaves a summary inside a dialog to its dialog, for the page\'s own', async () => {
        await install(`
            <main data-focus-invalid>
                <dialog><div id="boxed" data-error-summary tabindex="-1">There is a problem</div></dialog>
                <div id="page" data-error-summary tabindex="-1">There is a problem</div>
            </main>`);

        expect(document.activeElement?.id).toBe('page');
    });

    it('leaves a summary inside a dialog to its dialog, for the page\'s refused field', async () => {
        await install(`
            <main data-focus-invalid>
                <dialog>
                    <div data-error-summary tabindex="-1">There is a problem</div>
                    <input name="alias" aria-invalid="true">
                </dialog>
                <form><input name="url" aria-invalid="true"></form>
            </main>`);

        expect(focusedAndCentred()).toEqual([['url'], ['url']]);
    });

    // A dialog opened on load owns its focus: showModal() gives it to the dialog's autofocus, its summary's here.
    it('leaves a dialog opened on load to its own autofocus summary', async () => {
        answerOpenModal();

        await install(`
            <main data-focus-invalid>
                <div data-error-summary tabindex="-1">There is a problem</div>
                <dialog data-open-on-load>
                    <div id="boxed" data-error-summary tabindex="-1" autofocus>There is a problem</div>
                    <input name="alias" aria-invalid="true">
                </dialog>
            </main>`);

        expect(focus.mock.contexts).not.toContain(summary());
        expect(focusedAndCentred()[1]).toEqual([]);
    });
});

/** Clicks the summary's link to #id; tells whether the browser's own jump was kept. */
function clickLinkTo(id: string, init: MouseEventInit = {}): boolean {
    const link = document.querySelector<HTMLAnchorElement>(`a[href="#${id}"]`)!;

    return link.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, ...init}));
}

/** A summary with a link to each id. */
const summaryTo = (...ids: string[]): string => `
    <div data-error-summary tabindex="-1">
        <ul>${ids.map((id) => `<li><a href="#${id}">Refused.</a></li>`).join('')}</ul>
    </div>`;

// Without script, the browser jumps to the control at the top of the screen, cutting off its label or legend.
describe('data-error-summary links', () => {
    it('focuses the named field without the jump, then centres it', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('url')}
                <form><input id="url" name="url" aria-invalid="true"></form>
            </main>`);
        focus.mockClear();

        expect(clickLinkTo('url')).toBe(false);
        expect(focusedAndCentred()).toEqual([['url'], ['url']]);
        expect(focus).toHaveBeenCalledWith({preventScroll: true});
    });

    it('gives a refused radio group\'s link its checked radio and centres the group', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('method')}
                <fieldset name="group" aria-invalid="true">
                    <legend>Method</legend>
                    <input type="radio" id="method" name="first" disabled>
                    <input type="radio" id="method-2" name="second">
                    <input type="radio" id="method-3" name="third" checked>
                </fieldset>
            </main>`);
        focus.mockClear();

        expect(clickLinkTo('method')).toBe(false);
        expect(focusedAndCentred()).toEqual([['third'], ['group']]);
    });

    it('gives a refused radio group\'s link its first enabled radio when the first is disabled', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('method')}
                <fieldset name="group" role="radiogroup" aria-invalid="true">
                    <input type="radio" id="method" name="first" disabled>
                    <input type="radio" id="method-2" name="second">
                </fieldset>
            </main>`);
        focus.mockClear();

        expect(clickLinkTo('method')).toBe(false);
        expect(focusedAndCentred()).toEqual([['second'], ['group']]);
    });

    // laravel-form-fields' captcha container is printed with tabindex="-1", so it takes the focus.
    it('focuses and centres a captcha container', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('captcha')}
                <div id="captcha" tabindex="-1"></div>
            </main>`);

        expect(clickLinkTo('captcha')).toBe(false);
        expect(document.activeElement?.id).toBe('captcha');
        expect(scrollIntoView.mock.contexts).toEqual([document.getElementById('captcha')]);
    });

    it('leaves the browser\'s jump to a target that is missing or takes no focus', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('gone', 'locked')}
                <input id="locked" name="locked" aria-invalid="true" disabled>
            </main>`);

        expect(clickLinkTo('gone')).toBe(true);
        expect(clickLinkTo('locked')).toBe(true);
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('leaves a modified click, or a summary outside data-focus-invalid, to the browser', async () => {
        await install(`
            ${summaryTo('title')}
            <form data-focus-invalid>
                ${summaryTo('url')}
                <input id="url" name="url" aria-invalid="true">
                <input id="title" name="title">
            </form>`);
        focus.mockClear();

        expect(clickLinkTo('url', {ctrlKey: true})).toBe(true);
        expect(clickLinkTo('title')).toBe(true);
        expect(focus).not.toHaveBeenCalled();
    });
});

// A control a widget hides (a rich-text or code editor's textarea, a Tom Select's select) names the visible element
// that takes the focus for it.
describe('data-focus-proxy', () => {
    it('focuses and centres the proxy of a hidden refused field on install', async () => {
        await install(`
            <form data-focus-invalid>
                <textarea name="body" aria-invalid="true" data-focus-proxy="body-editor" style="display: none"></textarea>
                <div id="body-editor" contenteditable="true"></div>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(document.activeElement?.id).toBe('body-editor');
        expect(focus).toHaveBeenCalledWith({preventScroll: true});
        expect(scrollIntoView.mock.contexts).toEqual([document.getElementById('body-editor')]);
        expect(scrollIntoView).toHaveBeenCalledWith({block: 'center'});
    });

    // Tom Select hides its select visually only: it still has a box and takes the focus, which no one would see.
    it('focuses the proxy before a refused field the widget hides from sight only', async () => {
        await install(`
            <form data-focus-invalid>
                <select name="tags" aria-invalid="true" data-focus-proxy="tags-ts-control"><option>a</option></select>
                <input id="tags-ts-control" name="tags-control">
            </form>`);

        expect(focusedAndCentred()).toEqual([['tags-control'], ['tags-control']]);
        expect(focusedName()).toBe('tags-control');
    });

    it('falls back to the field itself when its proxy is missing, hidden or takes no focus', async () => {
        await install(`
            <form data-focus-invalid>
                <textarea name="body" aria-invalid="true" data-focus-proxy="gone" style="display: none"></textarea>
                <textarea name="notes" aria-invalid="true" data-focus-proxy="notes-editor" style="display: none"></textarea>
                <input id="notes-editor" name="notes-editor" style="display: none">
                <select name="tags" aria-invalid="true" data-focus-proxy="tags-ts-control"><option>a</option></select>
                <input id="tags-ts-control" name="tags-control" disabled>
            </form>`);

        expect(focusedAndCentred()).toEqual([['tags-control', 'tags'], ['tags']]);
        expect(focusedName()).toBe('tags');
    });

    // A dialog's own autofocus owns a refused field inside it, whatever its proxy: the proxy is never tried.
    it('skips a refused field inside a dialog without trying its proxy', async () => {
        await install(`
            <div data-focus-invalid>
                <dialog><select name="tags" aria-invalid="true" data-focus-proxy="tags-ts-control"></select></dialog>
                <input id="tags-ts-control" name="tags-control">
                <input name="url" aria-invalid="true">
            </div>`);

        expect(focusedAndCentred()).toEqual([['url'], ['url']]);
        expect(focusedName()).toBe('url');
    });

    it('focuses and centres the proxy of a summary link\'s hidden target, without the jump', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('body')}
                <textarea id="body" name="body" aria-invalid="true" data-focus-proxy="body-editor" style="display: none"></textarea>
                <input id="body-editor" name="body-editor">
            </main>`);
        focus.mockClear();

        expect(clickLinkTo('body')).toBe(false);
        expect(focusedAndCentred()).toEqual([['body-editor'], ['body-editor']]);
        expect(focusedName()).toBe('body-editor');
    });

    it('focuses the proxy of a summary link\'s target the widget hides from sight only', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('tags')}
                <select id="tags" name="tags" aria-invalid="true" data-focus-proxy="tags-ts-control"><option>a</option></select>
                <input id="tags-ts-control" name="tags-control">
            </main>`);
        focus.mockClear();

        expect(clickLinkTo('tags')).toBe(false);
        expect(focusedAndCentred()).toEqual([['tags-control'], ['tags-control']]);
    });

    // happy-dom focuses a display: none field, which a browser refuses: a disabled one stands for a target taking none.
    it('leaves the browser\'s jump to a target taking no focus whose proxy is missing or hidden', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('body', 'notes')}
                <textarea id="body" name="body" aria-invalid="true" data-focus-proxy="gone" disabled></textarea>
                <textarea id="notes" name="notes" aria-invalid="true" data-focus-proxy="notes-editor" disabled></textarea>
                <input id="notes-editor" name="notes-editor" style="visibility: hidden">
            </main>`);

        expect(clickLinkTo('body')).toBe(true);
        expect(clickLinkTo('notes')).toBe(true);
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('focuses a summary link\'s target itself when its proxy takes no focus', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('tags')}
                <select id="tags" name="tags" aria-invalid="true" data-focus-proxy="tags-ts-control"><option>a</option></select>
                <input id="tags-ts-control" name="tags-control" disabled>
            </main>`);
        focus.mockClear();

        expect(clickLinkTo('tags')).toBe(false);
        expect(focusedAndCentred()).toEqual([['tags-control', 'tags'], ['tags']]);
    });

    // A Tom Select with its one choice made: its typing input is transparent and off-screen until it has the focus.
    it('focuses and centres a transparent proxy on install', async () => {
        await install(`
            <form data-focus-invalid>
                <select name="folder" aria-invalid="true" data-focus-proxy="folder-ts-control"><option>a</option></select>
                <input id="folder-ts-control" name="folder-control" style="opacity: 0; position: absolute; left: -10000px">
            </form>`);

        expect(focusedAndCentred()).toEqual([['folder-control'], ['folder-control']]);
        expect(focusedName()).toBe('folder-control');
    });

    it('focuses and centres the transparent proxy of a summary link\'s target, without the jump', async () => {
        await install(`
            <main data-focus-invalid>
                ${summaryTo('folder')}
                <select id="folder" name="folder" aria-invalid="true" data-focus-proxy="folder-ts-control"></select>
                <input id="folder-ts-control" name="folder-control" style="opacity: 0">
            </main>`);
        focus.mockClear();

        expect(clickLinkTo('folder')).toBe(false);
        expect(focusedAndCentred()).toEqual([['folder-control'], ['folder-control']]);
        expect(focusedName()).toBe('folder-control');
    });

    it.each([
        ['display: none', 'style="opacity: 0; display: none"'],
        ['visibility: hidden', 'style="opacity: 0; visibility: hidden"'],
        ['disabled', 'style="opacity: 0" disabled'],
        ['inert', 'style="opacity: 0" inert'],
    ])('still skips a transparent proxy that is %s', async (_, attributes) => {
        await install(`
            <form data-focus-invalid>
                <textarea name="body" aria-invalid="true" data-focus-proxy="body-editor" style="display: none"></textarea>
                <input id="body-editor" name="body-editor" ${attributes}>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(scrollIntoView.mock.contexts).toEqual([document.querySelector('[name="title"]')]);
        expect(focusedName()).toBe('title');
    });

    it('skips a proxy inside a transparent element, its whole widget out of sight', async () => {
        await install(`
            <form data-focus-invalid>
                <div style="opacity: 0">
                    <div>
                        <select name="tags" aria-invalid="true" data-focus-proxy="tags-ts-control"></select>
                        <input id="tags-ts-control" name="tags-control">
                    </div>
                </div>
                <input name="title" aria-invalid="true">
            </form>`);

        expect(focusedAndCentred()).toEqual([['title'], ['title']]);
        expect(focusedName()).toBe('title');
    });
});
