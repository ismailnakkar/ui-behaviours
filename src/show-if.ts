import {isCheckbox, isRadio, setHidden} from './helpers.js';

/** A field that data-show-if reads: a radio, a checkbox or a select. */
type Chooser = HTMLInputElement | HTMLSelectElement;

/** The field and the value a data-show-if element is shown for. */
interface Condition {
    name: string;
    value: string;
}

/** Between a field's name and its value in data-show-if: "method=paypal". */
const SHOW_IF_SEPARATOR = '=';

/**
 * A radio picked, a box ticked or a select changed shows its form's data-show-if="name=value" elements while it holds
 * that value and hides them once it does not.
 */
export function showOnChange({target}: Event): void {
    if (!isRadio(target) && !isCheckbox(target) && !(target instanceof HTMLSelectElement)) {
        return;
    }

    for (const element of (target.form ?? document).querySelectorAll<HTMLElement | SVGElement>('[data-show-if]')) {
        const condition = showIfOf(element);

        if (condition?.name === target.name && speaksFor(target, condition.value)) {
            setHidden(element, !holds(target, condition.value));
        }
    }
}

/** A box speaks for its own value alone, as other boxes of its name keep theirs; a radio or select for every value. */
function speaksFor(field: Chooser, value: string): boolean {
    return !isCheckbox(field) || field.value === value;
}

// options, not selectedOptions: happy-dom's list goes stale after its first read, so app tests would see an old pick.
function holds(field: Chooser, value: string): boolean {
    return field instanceof HTMLSelectElement
        ? [...field.options].some((option) => option.selected && option.value === value)
        : field.checked && field.value === value;
}

function showIfOf(element: HTMLElement | SVGElement): Condition | null {
    const condition = element.dataset.showIf ?? '';
    const at = condition.indexOf(SHOW_IF_SEPARATOR);

    return at > 0 ? {name: condition.slice(0, at), value: condition.slice(at + 1)} : null;
}
