/*
 * A table's sticky head and foot inside a scrolling box: the vertical bar's groove runs between them (scrollbar.css's
 * track insets), each inset the measured height of its head or foot, kept as that changes (a font loading, a zoom, a
 * label wrapping). Any box qualifies, the `scrollbar` class's own or one a stylesheet extends it onto.
 */

/** The edge a sticky head or foot is pinned by. */
type Edge = 'top' | 'bottom';

const INSET_TOP = '--scrollbar-track-inset-top';
const INSET_BOTTOM = '--scrollbar-track-inset-bottom';

/** The overflow values that give a box a scrollbar of its own. */
const SCROLLING = new Set(['auto', 'scroll']);

/** The overflow values that leave a box out of the scrolling: a sticky head sticks to the nearest box with any other.
    Empty is a DOM that computes no default. */
const NOT_SCROLLED = new Set(['visible', 'clip', '']);

/** A computed top or bottom that pins nothing: a cell sticky by its left edge, a frozen column, is no head. */
const NO_EDGE = new Set(['auto', '']);

/** Watches the sticky head and foot of each table on the page that scrolls inside a box. */
export function installScrollbarInsets(): void {
    for (const table of document.querySelectorAll('table')) {
        const box = scrollingBox(table);

        if (box) {
            watch(box, table.tHead, 'top', INSET_TOP);
            watch(box, table.tFoot, 'bottom', INSET_BOTTOM);
        }
    }
}

/** Keeps the box's inset at the head's or foot's height, when that sticks by the edge. */
function watch(box: HTMLElement, section: HTMLTableSectionElement | null, edge: Edge, inset: string): void {
    if (section && isSticky(section, edge)) {
        const observer = new ResizeObserver(([entry]) => {
            const size = entry?.borderBoxSize[0];

            if (size) {
                box.style.setProperty(inset, `${size.blockSize}px`);
            }
        });

        observer.observe(section);
    }
}

// The section, its first row or first cell (a stylesheet makes any of them stick), pinned by the edge. By selector, as
// happy-dom gives a section no rows.
function isSticky(section: HTMLTableSectionElement, edge: Edge): boolean {
    return [section, section.querySelector('tr'), section.querySelector('th, td')].some((element) => {
        const style = element && getComputedStyle(element);

        return style?.position === 'sticky' && !NO_EDGE.has(style[edge]);
    });
}

// The box the head sticks to, the nearest that clips or scrolls, when it scrolls: an overflow: hidden one has no bar. A
// table that clips or scrolls (display: block; overflow: auto on a narrow screen) is that box itself: none around it.
function scrollingBox(table: HTMLTableElement): HTMLElement | null {
    for (let box: HTMLElement | null = table; box; box = box.parentElement) {
        const overflow = getComputedStyle(box).overflowY;

        if (!NOT_SCROLLED.has(overflow)) {
            return box !== table && SCROLLING.has(overflow) ? box : null;
        }
    }

    return null;
}
