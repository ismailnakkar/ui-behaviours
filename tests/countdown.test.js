import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const RESEND = 'data-wait-for="cooldown" data-countdown-words="Send again in :seconds s"';

// The countdown starts as the behaviours are installed, once per page: each case loads a fresh copy after its markup.
async function install(markup) {
    document.body.innerHTML = `<p role="status" data-hold-status></p><form method="post">${markup}</form>`;
    const {installUiBehaviours} = await import('../src/index.js');

    installUiBehaviours();

    return document.querySelector('button');
}

const resend = (seconds, extra = '') => `<button type="submit" disabled ${RESEND} data-countdown-seconds="${seconds}"`
    + ` ${extra}>Send a new code</button>`;

const status = () => document.querySelector('[data-hold-status]').textContent;

beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-hold-guard');
});

describe('a countdown', () => {
    it('claims the cooldown and holds the button plain, its words showing the seconds left', async () => {
        const button = await install(resend(3));

        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.dataset.claimedBy).toBe('cooldown');
        expect(button.dataset.labelBy).toBe('cooldown');
        expect(button.hasAttribute('data-busy-by')).toBe(false);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.textContent).toBe('Send again in 3 s');
    });

    it('ticks each second and opens with its own label at zero', async () => {
        const button = await install(resend(3));

        vi.advanceTimersByTime(999);
        expect(button.textContent).toBe('Send again in 3 s');

        vi.advanceTimersByTime(1);
        expect(button.textContent).toBe('Send again in 2 s');

        vi.advanceTimersByTime(1000);
        expect(button.textContent).toBe('Send again in 1 s');
        expect(button.getAttribute('aria-disabled')).toBe('true');

        vi.advanceTimersByTime(1000);
        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.hasAttribute('data-label-by')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.disabled).toBe(false);
        expect(button.innerHTML).toBe('Send a new code');
    });

    it('outlives the 5 s let-go of unclaimed waits', async () => {
        const button = await install(resend(60));

        vi.advanceTimersByTime(5000);
        expect(button.dataset.heldBy).toBe('cooldown');
        expect(button.textContent).toBe('Send again in 55 s');

        vi.advanceTimersByTime(55_000);
        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.textContent).toBe('Send a new code');
    });

    it.each(['0', '-4', 'soon', ''])('opens at once for %j seconds', async (seconds) => {
        const button = await install(resend(seconds));

        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.hasAttribute('aria-disabled')).toBe(false);
        expect(button.textContent).toBe('Send a new code');
    });

    it('counts on from a button printed in its waiting look, then brings its idle label back', async () => {
        const button = await install(`<button type="submit" disabled ${RESEND} data-countdown-seconds="2"`
            + ' data-label-by="cooldown"><template data-idle-label>Send a new code</template>Send again in 2 s</button>');

        expect(button.textContent).toBe('Send again in 2 s');

        vi.advanceTimersByTime(1000);
        expect(button.textContent).toBe('Send again in 1 s');

        vi.advanceTimersByTime(1000);
        expect(button.innerHTML).toBe('Send a new code');
    });

    // Screen readers hear the words on the button when they reach it, not a number every second.
    it('says nothing in the status region', async () => {
        await install(resend(3));

        vi.advanceTimersByTime(3000);
        expect(status()).toBe('');
    });

    it('keeps the button shut at zero while another waiter still holds it', async () => {
        const button = await install(resend(1).replace('"cooldown"', '"cooldown captcha"'));
        const {claim} = await import('../src/hold.js');
        claim('captcha');

        vi.advanceTimersByTime(1000);
        expect(button.dataset.heldBy).toBe('captcha');
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(button.textContent).toBe('Send a new code');
    });

    it('stops once another script lets the cooldown go', async () => {
        const button = await install(resend(3));
        const {release} = await import('../src/hold.js');

        release(button, 'cooldown');
        vi.advanceTimersByTime(1000);

        expect(button.hasAttribute('data-held-by')).toBe(false);
        expect(button.textContent).toBe('Send a new code');
    });

    // A background tab's timers run late: the words follow the clock, not the number of ticks.
    it('shows the seconds left by the clock after a late tick', async () => {
        const button = await install(resend(10));

        vi.advanceTimersByTime(999);
        // The tick due at 1 s runs 4 s late.
        vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 4001);
        vi.advanceTimersByTime(1);

        expect(button.textContent).toBe('Send again in 5 s');
    });

    it('leaves a cooldown without data-countdown-seconds to its own waiter', async () => {
        const button = await install(`<button type="submit" disabled data-wait-for="cooldown">Send a new code</button>`);
        const {claim} = await import('../src/hold.js');

        expect(button.hasAttribute('data-claimed-by')).toBe(false);
        expect(claim('cooldown')).toEqual([button]);
    });
});
