import {isRadio} from './helpers.js';

/** A field data-clear-on empties. */
type Clearable = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** A radio picked empties its form's fields marked data-clear-on="name", which belong to the value picked before. */
export function clearOnPick({target}: Event): void {
    if (!isRadio(target)) {
        return;
    }

    for (const field of (target.form ?? document).querySelectorAll<Clearable>('[data-clear-on]')) {
        if (field.dataset.clearOn === target.name) {
            field.value = '';
        }
    }
}
