import {afterEach, beforeAll, describe, expect, it, vi} from 'vitest';
import * as entry from '../src/send.js';
import {installSendHold} from '../src/send.js';

// The send hold alone, as a page that runs no installUiBehaviours() (a closed link-page bundle) installs it. Its
// behaviour is pinned in ui-behaviours.test.js; this file pins the entry.
beforeAll(() => {
    installSendHold();
    installSendHold();
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
});

function submit(submitter: HTMLElement | null): boolean {
    const event = new SubmitEvent('submit', {bubbles: true, cancelable: true, submitter});
    document.querySelector('form')!.dispatchEvent(event);

    return !event.defaultPrevented;
}

describe('@ismailnakkar/ui-behaviours/send', () => {
    // A link island runs no installUiBehaviours(): the send hold boots its holds.
    it('guards the page\'s held buttons', () => {
        expect(document.documentElement.hasAttribute('data-hold-guard')).toBe(true);
    });

    it('exports installSendHold and nothing else', () => {
        expect(Object.keys(entry)).toEqual(['installSendHold']);
    });

    it('refuses a second submit and holds the buttons, installed once however often it is called', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post"><button>Get link</button></form>';
        const button = document.querySelector('button')!;

        expect(submit(button)).toBe(true);
        expect(submit(button)).toBe(false);
        vi.runAllTimers();

        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.dataset.heldBy).toBe('sending');
    });

    it('lets a kept page\'s send go after 5 seconds', () => {
        vi.useFakeTimers();
        document.body.innerHTML = '<form method="post" data-submit-keeps-page><button>Get link</button></form>';
        const button = document.querySelector('button')!;
        submit(button);

        vi.advanceTimersByTime(5_000);

        expect(button.hasAttribute('aria-disabled')).toBe(false);
    });
});
