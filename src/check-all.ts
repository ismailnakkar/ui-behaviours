import {isCheckbox} from './helpers.js';

/**
 * data-check-all="name": the header box checks or clears every enabled box named `name`, and a row's change sets its
 * header checked, mixed (indeterminate) or clear.
 */
export function checkAll({target}: Event): void {
    if (!isCheckbox(target)) {
        return;
    }

    const group = target.dataset.checkAll;

    if (group !== undefined) {
        for (const box of checkboxesNamed(group)) {
            box.checked = target.checked;
        }

        return;
    }

    for (const header of document.querySelectorAll<HTMLInputElement>('input[data-check-all]')) {
        if (header.dataset.checkAll === target.name) {
            const rows = checkboxesNamed(target.name);
            const checked = rows.filter((box) => box.checked).length;

            header.checked = rows.length > 0 && checked === rows.length;
            header.indeterminate = checked > 0 && checked < rows.length;
        }
    }
}

function checkboxesNamed(name: string): HTMLInputElement[] {
    return [...document.getElementsByName(name)].filter((box): box is HTMLInputElement => isCheckbox(box) && !box.disabled);
}
