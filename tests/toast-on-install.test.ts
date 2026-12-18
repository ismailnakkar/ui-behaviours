import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

// The page's toasts are shown as the behaviours are installed, once per page: each case loads a fresh copy after its
// markup.
async function install(markup: string): Promise<void> {
    document.body.innerHTML = markup;
    const {installUiBehaviours} = await import('../src/index.js');

    installUiBehaviours();
}

beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', (media: string) => ({matches: true, media}));
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('toasts on install', () => {
    it('says each printed toast and hides a success 6 seconds later', async () => {
        await install('<div data-toasts><div data-toast data-tone="success"><p role="status">Link saved.</p>'
            + '<button type="button" data-dismiss aria-label="Close"></button></div></div>');
        const saved = document.querySelector<HTMLElement>('[data-toast]')!;

        expect(saved.querySelector('p')!.textContent).toBe('');
        vi.advanceTimersByTime(250);
        expect(saved.querySelector('p')!.textContent).toBe('Link saved.');
        vi.advanceTimersByTime(6000);
        expect(saved.hidden).toBe(true);
    });
});
