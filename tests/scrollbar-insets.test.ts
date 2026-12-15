import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

/** Each head or foot the behaviour watches => its ResizeObserver's callback: a case resizes a section by hand. */
let observed: Map<Element, ResizeObserverCallback>;

class FakeResizeObserver {
    readonly #callback: ResizeObserverCallback;

    constructor(callback: ResizeObserverCallback) {
        this.#callback = callback;
    }

    observe(target: Element): void {
        observed.set(target, this.#callback);
    }
}

function resize(selector: string, blockSize: number): void {
    const target = document.querySelector(selector)!;
    // The entry's fields the behaviour reads; it never touches the observer.
    const entry = {target, borderBoxSize: [{blockSize, inlineSize: 600}]} as unknown as ResizeObserverEntry;

    observed.get(target)!([entry], {} as ResizeObserver);
}

const watched = (): string[] => [...observed.keys()].map((target) => target.localName);

/** A cell that sticks only by its left edge, with the top and bottom Chrome computes for it. */
const FROZEN_COLUMN = 'position: sticky; top: auto; bottom: auto; left: 0';

// A null foot leaves the table without one.
function table(
    {head = 'position: sticky; top: 0', foot = '', box = 'overflow-y: auto'}: {head?: string; foot?: string | null; box?: string} = {},
): string {
    return `<div class="box" style="${box}"><table>
        <thead><tr><th style="${head}">Date</th></tr></thead>
        <tbody><tr><td>Nov 1</td></tr></tbody>
        ${foot === null ? '' : `<tfoot><tr><td style="${foot}">Total</td></tr></tfoot>`}
    </table></div>`;
}

const inset = (edge: string): string => document.querySelector<HTMLElement>('.box')!.style.getPropertyValue(`--scrollbar-track-inset-${edge}`);

// Install measures the page as it is, once: each case loads a fresh copy after its markup.
async function install(markup: string): Promise<void> {
    document.body.innerHTML = markup;
    const {installUiBehaviours} = await import('../src/index.js');

    installUiBehaviours();
}

beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    observed = new Map();
});

afterEach(() => {
    document.body.innerHTML = '';
});

describe('the scrollbar insets', () => {
    it('start the groove below a sticky head, at its measured height', async () => {
        await install(table());
        resize('thead', 41.5);

        expect(inset('top')).toBe('41.5px');
        expect(inset('bottom')).toBe('');
    });

    it('end it above a sticky foot', async () => {
        await install(table({foot: 'position: sticky; bottom: 0'}));
        resize('tfoot', 42);

        expect(inset('bottom')).toBe('42px');
    });

    it('follow the head as it resizes', async () => {
        await install(table());
        resize('thead', 40);
        resize('thead', 64);

        expect(inset('top')).toBe('64px');
    });

    it('read a head that sticks as a whole, not by its cells', async () => {
        await install(table({head: ''}).replace('<thead>', '<thead style="position: sticky; top: 0">'));

        expect(watched()).toEqual(['thead']);
    });

    it('read a head that sticks by its row', async () => {
        await install(table({head: ''}).replace('<thead><tr>', '<thead><tr style="position: sticky; top: 0">'));

        expect(watched()).toEqual(['thead']);
    });

    it('read the head of a table with no foot', async () => {
        await install(table({foot: null}));
        resize('thead', 40);

        expect(watched()).toEqual(['thead']);
        expect(inset('top')).toBe('40px');
    });

    it('leave a head and foot alone that do not stick', async () => {
        await install(table({head: ''}));

        expect(watched()).toEqual([]);
    });

    // A frozen first column sticks by its left edge: neither the head nor the foot is pinned.
    it('leave a table alone whose first column sticks', async () => {
        await install(table({head: FROZEN_COLUMN, foot: FROZEN_COLUMN}));

        expect(watched()).toEqual([]);
    });

    // Its top and bottom left unset, as happy-dom computes them (''): still not pinned.
    it('leave a table alone whose first column sticks with no top or bottom set', async () => {
        await install(table({head: 'position: sticky; left: 0', foot: 'position: sticky; left: 0'}));

        expect(watched()).toEqual([]);
    });

    // A rounded card clips it: the head sticks to the card, which has no bar, not to the box around it.
    it('leave a table alone that a clipping box holds inside a scrolling one', async () => {
        await install(`<div style="overflow-y: auto">${table({box: 'overflow-y: hidden'})}</div>`);

        expect(watched()).toEqual([]);
    });

    // The page scrolls it: there is no box whose bar runs beside the head.
    it('leave a sticky table alone that no box scrolls', async () => {
        await install(table({box: ''}));

        expect(watched()).toEqual([]);
    });

    // The head sticks to the table itself: the box around it has nothing to keep clear of.
    it.each([
        'display: block; overflow-y: auto',
        'overflow-y: hidden',
    ])('leave a table alone that is itself %s', async (style) => {
        await install(table({foot: 'position: sticky; bottom: 0'}).replace('<table>', `<table style="${style}">`));

        expect(watched()).toEqual([]);
    });

    it('read a table that states an overflow which scrolls nothing', async () => {
        await install(table().replace('<table>', '<table style="overflow-y: visible">'));
        resize('thead', 40);

        expect(inset('top')).toBe('40px');
    });

    it('set the nearest scrolling box, the one the head sticks to', async () => {
        await install(`<div style="overflow-y: auto">${table({box: 'overflow-y: scroll'})}</div>`);
        resize('thead', 40);

        expect(inset('top')).toBe('40px');
    });

    // A plain wrapper computes visible in a browser and nothing in happy-dom: one of each.
    it('set the scrolling box through wrappers that do not scroll', async () => {
        const wrapped = table()
            .replace('<table>', '<div><div style="overflow-y: visible"><table>')
            .replace('</table>', '</table></div></div>');

        await install(wrapped);
        resize('thead', 40);

        expect(inset('top')).toBe('40px');
    });
});
