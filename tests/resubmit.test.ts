import {afterAll, afterEach, beforeAll, describe, expect, it, vi} from 'vitest';
import {installUiBehaviours} from '../src/index.js';
import {notePress} from '../src/held.js';
import {isResubmit, resubmit} from '../src/resubmit.js';
import {find} from './passkey-fixtures.js';

// The listeners sit on the document and outlive each test's markup: install once.
beforeAll(() => {
    vi.useFakeTimers();
    installUiBehaviours();
});

afterAll(() => {
    vi.useRealTimers();
});

afterEach(() => {
    document.body.innerHTML = '';
});

const page = (): {form: HTMLFormElement; button: HTMLButtonElement} => {
    document.body.innerHTML = '<form method="post" data-confirm="Sure?"><button name="step" value="save">Save</button></form>';

    return {form: find<HTMLFormElement>('form'), button: find<HTMLButtonElement>('button')};
};

describe('resubmit', () => {
    it('asks data-confirm once', () => {
        const ask = vi.fn<() => boolean>(() => true);
        vi.stubGlobal('confirm', ask);
        const {form, button} = page();
        const marks: boolean[] = [];
        form.addEventListener('submit', () => marks.push(isResubmit(form)));

        // The behaviour that stops the first one.
        window.addEventListener('submit', (event) => event.preventDefault(), {once: true});
        button.click();
        expect(ask).toHaveBeenCalledOnce();
        vi.advanceTimersByTime(1);

        window.addEventListener('submit', (event) => event.preventDefault(), {once: true});
        resubmit(form, button);

        expect(ask).toHaveBeenCalledOnce();
        expect(marks).toEqual([false, true]);
        expect(isResubmit(form)).toBe(false);
    });

    it('keeps the pressed button\'s name and value', () => {
        const {form, button} = page();
        const submitters: (HTMLElement | null)[] = [];
        window.addEventListener('submit', (event) => {
            submitters.push(event.submitter);
            event.preventDefault();
        }, {once: true});

        resubmit(form, button);

        expect(submitters).toEqual([button]);
    });

    it.each([
        ['left the page', (button: HTMLButtonElement) => button.remove()],
        ['belongs to another form now', (button: HTMLButtonElement) => find('#other').append(button)],
    ])('sends without a button that %s', (_what, move) => {
        const {form, button} = page();
        document.body.insertAdjacentHTML('beforeend', '<form id="other"></form>');
        const submitters: (HTMLElement | null)[] = [];
        window.addEventListener('submit', (event) => {
            submitters.push(event.submitter);
            event.preventDefault();
        }, {once: true});
        move(button);

        resubmit(form, button);

        expect(submitters).toHaveLength(1);
        expect(submitters[0]).not.toBe(button);
    });

    it('counts the second of the send from the resubmit', () => {
        const {form, button} = page();
        notePress(button);
        vi.advanceTimersByTime(5000);
        // Goes as far as the submit event, which is where the send hold starts.
        vi.spyOn(form, 'requestSubmit').mockImplementation((submitter) => {
            form.dispatchEvent(new SubmitEvent('submit', {bubbles: true, cancelable: true, submitter: submitter ?? null}));
        });

        resubmit(form, button);
        vi.advanceTimersByTime(999);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.hasAttribute('data-busy-by')).toBe(false);

        vi.advanceTimersByTime(1);
        expect(button.dataset.busyBy).toBe('sending');
    });
});
