/*
 * A table's sticky head and foot inside a scrolling box: the vertical bar's groove runs between them (scrollbar.css's
 * track insets), each inset the measured height of its head or foot, kept as that changes (a font loading, a zoom, a
 * label wrapping). Any box qualifies, the `scrollbar` class's own or one a stylesheet extends it onto.
 */

const INSET_TOP = '--scrollbar-track-inset-top';
const INSET_BOTTOM = '--scrollbar-track-inset-bottom';

/** The overflow values that give a box a scrollbar of its own. */
const SCROLLING = new Set(['auto', 'scroll']);

/** The overflow values that leave a box out of the scrolling: a sticky head sticks to the nearest box with any other.
    Empty is a DOM that computes no default. */
const NOT_SCROLLED = new Set(['visible', 'clip', '']);

/** A computed top or bottom that pins nothing: a cell sticky by its left edge, a frozen column, is no head. */
const NO_EDGE = new Set(['auto', '']);

/** Each watched head or foot => the box whose inset it sets. */
const boxes = new WeakMap();

/** Watches the sticky head and foot of each table on the page that scrolls inside a box. */
export function installScrollbarInsets() {
    const observer = new ResizeObserver(setInsets);

    for (const table of document.querySelectorAll('table')) {
        const box = scrollingBox(table);

        for (const section of box ? [table.tHead, table.tFoot] : []) {
            if (section && isSticky(section)) {
                boxes.set(section, box);
                observer.observe(section);
            }
        }
    }
}

function setInsets(entries) {
    for (const {target, borderBoxSize: [size]} of entries) {
        boxes.get(target).style.setProperty(target.localName === 'thead' ? INSET_TOP : INSET_BOTTOM, `${size.blockSize}px`);
    }
}

// The section, or its cells (a stylesheet makes either stick), pinned by the head's top or the foot's bottom.
function isSticky(section) {
    const edge = section.localName === 'thead' ? 'top' : 'bottom';

    return [section, section.querySelector('th, td')].some((element) => {
        const style = element && getComputedStyle(element);

        return style?.position === 'sticky' && !NO_EDGE.has(style[edge]);
    });
}

// The box the head sticks to, the nearest that clips or scrolls, when it scrolls: an overflow: hidden one has no bar.
function scrollingBox(table) {
    for (let box = table.parentElement; box; box = box.parentElement) {
        const overflow = getComputedStyle(box).overflowY;

        if (!NOT_SCROLLED.has(overflow)) {
            return SCROLLING.has(overflow) ? box : null;
        }
    }

    return null;
}
