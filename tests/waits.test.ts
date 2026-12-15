import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

// Each test loads fresh copies of the package, as each bundle on a page has its own: nothing but the DOM is shared.
beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-hold-guard');
});

/** A fresh copy of the package's entries, as another bundle on the page carries it. */
async function copy(): Promise<typeof import('../src/hold.js') & typeof import('../src/send.js')> {
    vi.resetModules();
    const [hold, send] = await Promise.all([import('../src/hold.js'), import('../src/send.js')]);

    return {...hold, ...send};
}

function page(
    markup = '<form method="post"><button disabled data-wait-for="ladder captcha">Get link</button></form>',
): HTMLButtonElement {
    document.body.innerHTML = markup;

    return document.querySelector('button')!;
}

describe('declared waits', () => {
    it('are held by their names on boot, the printed disabled switched to aria-disabled', async () => {
        const button = page();
        const {installSendHold} = await copy();

        installSendHold();

        expect(document.documentElement.hasAttribute('data-hold-guard')).toBe(true);
        expect(button.dataset.heldBy).toBe('ladder captcha');
        expect(button.hasAttribute('data-waits-adopted')).toBe(true);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.disabled).toBe(false);
    });

    it('let go 5 s into the page unless claimed; a claimed one waits for its waiter', async () => {
        const button = page();
        const {claim, installSendHold, release} = await copy();
        installSendHold();

        expect(claim('ladder')).toEqual([button]);
        expect(button.dataset.claimedBy).toBe('ladder');

        vi.advanceTimersByTime(4_999);
        expect(button.dataset.heldBy).toBe('ladder captcha');

        vi.advanceTimersByTime(1);
        expect(button.dataset.heldBy).toBe('ladder');
        expect(button.getAttribute('aria-disabled')).toBe('true');

        release(button, 'ladder');
        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.disabled).toBe(false);
    });

    // A slow connection boots the bundle late: its own waiters, claiming right after the boot, still hold the button.
    it('count the 5 s from the first boot or claim, not from the page\'s start', async () => {
        const button = page();
        const {claim, installSendHold} = await copy();
        vi.advanceTimersByTime(8_000);
        installSendHold();

        expect(claim('ladder')).toEqual([button]);

        vi.advanceTimersByTime(4_999);
        expect(button.dataset.heldBy).toBe('ladder captcha');

        vi.advanceTimersByTime(1);
        expect(button.dataset.heldBy).toBe('ladder');
    });

    // A blocked or slow script never traps the visitor, and a late one never shuts a button the visitor already had.
    it('give a waiter that arrives after its wait let go nothing', async () => {
        const button = page();
        const {claim, installSendHold} = await copy();
        installSendHold();
        vi.advanceTimersByTime(5_000);

        expect(claim('captcha')).toEqual([]);
        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.hasAttribute('data-claimed-by')).toBe(false);
    });

    it('are taken up by a claim that runs before any boot, and never twice', async () => {
        const button = page();
        const waiter = await copy();

        expect(waiter.claim('captcha')).toEqual([button]);
        expect(button.dataset.heldBy).toBe('ladder captcha');
        expect(button.disabled).toBe(true);

        const layout = await copy();
        layout.installSendHold();
        expect(button.dataset.heldBy).toBe('ladder captcha');
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.disabled).toBe(false);

        vi.advanceTimersByTime(5_000);
        expect(button.dataset.heldBy).toBe('captcha');
    });

    // A printed shut button is not open just because no copy has taken its waits up yet.
    it('are taken up by an onceOpen() that runs before any boot', async () => {
        const button = page();
        const {onceOpen, release} = await copy();
        let runs = 0;

        onceOpen(button, () => runs++);
        expect(runs).toBe(0);
        expect(button.dataset.heldBy).toBe('ladder captcha');

        release(button, 'ladder');
        release(button, 'captcha');
        await vi.runOnlyPendingTimersAsync();
        expect(runs).toBe(1);
    });

    it('let go 5 s after a claim that ran before any boot, a late one included', async () => {
        const button = page();
        const {claim} = await copy();
        vi.advanceTimersByTime(6_000);

        expect(claim('ladder')).toEqual([button]);

        vi.advanceTimersByTime(5_000);
        expect(button.dataset.heldBy).toBe('ladder');
        expect(button.disabled).toBe(true);
    });

    // A fragment fetched into a dialog, a form a script inserts: its own 5 s, though the boot's let-go already ran.
    it('let go 5 s after the claim that took up a button printed after the boot\'s let-go', async () => {
        page('<button disabled data-wait-for="captcha">Sign in</button>');
        const {claim, installSendHold} = await copy();
        installSendHold();
        vi.advanceTimersByTime(6_000);
        document.body.insertAdjacentHTML('beforeend', '<button disabled data-wait-for="ladder captcha">Get link</button>');
        const button = document.body.lastElementChild as HTMLButtonElement;

        expect(claim('ladder')).toEqual([button]);

        vi.advanceTimersByTime(4_999);
        expect(button.dataset.heldBy).toBe('ladder captcha');

        vi.advanceTimersByTime(1);
        expect(button.dataset.heldBy).toBe('ladder');
    });

    it('are seen by every copy: one boots, another claims, the first one\'s let-go leaves the claim', async () => {
        const button = page();
        (await copy()).installSendHold();
        const ladder = await copy();

        ladder.claim('ladder');
        vi.advanceTimersByTime(5_000);

        expect(button.dataset.heldBy).toBe('ladder');
    });

    it('are never taken up again once released, by any copy', async () => {
        const button = page('<button disabled data-wait-for="ladder">Get link</button>');
        const first = await copy();
        first.installSendHold();
        first.claim('ladder');
        first.release(button, 'ladder');

        expect((await copy()).claim('ladder')).toEqual([]);
        expect(button.hasAttribute('data-held-by')).toBe(false);
    });

    it('claim only the buttons declared for the name', async () => {
        page('<button data-wait-for="ladder">Get link</button><button>Back</button>');
        const {claim} = await copy();

        expect(claim('captcha')).toEqual([]);
        expect(claim('ladder')).toEqual([document.querySelector('button')]);
    });
});

describe('the guard', () => {
    it('stops a press on a held button before the page\'s listeners, and lets an open one through', async () => {
        const button = page('<form method="post"><button><span>Pay</span></button></form>');
        const {hold, installSendHold, release} = await copy();
        installSendHold();
        const pressed = vi.fn();
        button.addEventListener('click', pressed);
        hold(button, 'captcha');

        const held = new MouseEvent('click', {bubbles: true, cancelable: true});
        button.querySelector('span')!.dispatchEvent(held);
        expect(held.defaultPrevented).toBe(true);
        expect(pressed).not.toHaveBeenCalled();

        release(button, 'captcha');
        button.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
        expect(pressed).toHaveBeenCalledOnce();
    });

    it('refuses a submit a held button makes, a script\'s requestSubmit(button) included', async () => {
        const button = page('<form method="post"><button>Pay</button></form>');
        const {hold, installSendHold} = await copy();
        installSendHold();
        const sent = vi.fn();
        document.querySelector('form')!.addEventListener('submit', sent);
        hold(button, 'captcha');

        const submit = new SubmitEvent('submit', {bubbles: true, cancelable: true, submitter: button});
        document.querySelector('form')!.dispatchEvent(submit);

        expect(submit.defaultPrevented).toBe(true);
        expect(sent).not.toHaveBeenCalled();
    });

    // Focus stays on an aria-disabled button: the reason it waits (aria-describedby) is still heard.
    it('keeps a held button focusable', async () => {
        const button = page('<button>Pay</button>');
        const {hold, installSendHold} = await copy();
        installSendHold();
        button.focus();

        hold(button, 'request');

        expect(button.matches(':disabled')).toBe(false);
        expect(document.activeElement).toBe(button);
    });
});
