const OPEN_DROPDOWNS = 'details[data-dropdown][open]';

/** data-dropdown: a click outside an open menu closes it. A <details> has no light dismiss of its own, unlike a popover. */
export function closeDropdownsOutside({target}: MouseEvent): void {
    for (const dropdown of document.querySelectorAll<HTMLDetailsElement>(OPEN_DROPDOWNS)) {
        if (!(target instanceof Node && dropdown.contains(target))) {
            dropdown.open = false;
        }
    }
}

/** data-dropdown: Escape closes every open menu and focuses its summary. */
export function closeDropdownsOnEscape({key}: KeyboardEvent): void {
    if (key !== 'Escape') {
        return;
    }

    for (const dropdown of document.querySelectorAll<HTMLDetailsElement>(OPEN_DROPDOWNS)) {
        dropdown.open = false;
        dropdown.querySelector<HTMLElement>(':scope > summary')?.focus();
    }
}
