import {closestTo, isField} from './helpers.js';

const COPY_FLASH_MS = 1500;

const COPIED = 'data-copied';
const COPY_FAILED = 'data-copy-failed';

const copyTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/**
 * data-copy="id": the button copies the element with that id, flashes data-copied or data-copy-failed, and says the
 * result in its data-copy-status region.
 */
export async function copyOnClick(event: MouseEvent): Promise<void> {
    const button = closestTo(event, '[data-copy]');
    const source = button ? document.getElementById(button.dataset.copy ?? '') : null;

    if (!button || !source || event.defaultPrevented) {
        return;
    }

    const status = button.dataset.copyStatus ? document.getElementById(button.dataset.copyStatus) : null;

    // Emptied first, so the same words said again are read out again.
    status?.replaceChildren();

    const copied = await copyText(copiedTextOf(source));

    flashCopyResult(button, copied, status);

    if (!copied) {
        selectForManualCopy(source);
    }
}

// innerText, not textContent: one line per block as laid out, so a list of recovery codes copies one a line.
function copiedTextOf(source: HTMLElement): string {
    if (source.dataset.copyValue !== undefined) {
        return source.dataset.copyValue;
    }

    if (isField(source)) {
        return source.value;
    }

    return (source.innerText ?? source.textContent ?? '').trim();
}

async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);

        return true;
    } catch {
        // Absent on plain http, rejects when refused.
        return false;
    }
}

function flashCopyResult(button: HTMLElement, copied: boolean, status: HTMLElement | null): void {
    const said = status ? sayCopyResult(status, copied) : null;

    clearTimeout(copyTimers.get(button));
    button.toggleAttribute(COPIED, copied);
    button.toggleAttribute(COPY_FAILED, !copied);
    copyTimers.set(button, setTimeout(() => {
        button.removeAttribute(COPIED);
        button.removeAttribute(COPY_FAILED);

        // Its own words only: the page may have said something else there since.
        if (status?.textContent === said) {
            status.textContent = '';
        }
    }, COPY_FLASH_MS));
}

/** Writes the live region's words for the result, its data-copied-text or data-copy-failed-text, and returns them. */
function sayCopyResult(status: HTMLElement, copied: boolean): string {
    status.textContent = (copied ? status.dataset.copiedText : status.dataset.copyFailedText) ?? '';

    return status.textContent;
}

// select() alone may leave the field unfocused; focused, Ctrl/Cmd+C copies it by hand.
function selectForManualCopy(source: HTMLElement): void {
    if (isField(source)) {
        source.focus();
        source.select();
    } else {
        getSelection()?.selectAllChildren(source);
    }
}
