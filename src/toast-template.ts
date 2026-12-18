/*
 * A toast of a script's words (README, "Toasts"): an upload's result, a bulk action's count. The region prints a
 * <template data-toast-template="tone"> per tone, the app's icon and close button in it; toast() clones the tone's.
 */
import {REGION} from './toast-region.js';
import {MESSAGE, removeOnceHidden, showToast} from './toast.js';

/** A toast's tone: its accent, its message's live role, and whether it hides by itself. */
export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

/**
 * Shows a toast of a script's words: clones the tone's template in the region, writes the message as text, adds it to
 * the region under any already there and shows it as showToast() does. Returns the toast, which is removed once it
 * hides. Throws when the region prints no template for the tone.
 */
export function toast(tone: ToastTone, message: string): HTMLElement {
    const template = document.querySelector<HTMLTemplateElement>(`${REGION} > template[data-toast-template="${tone}"]`);
    const shown = template ? document.importNode(template.content, true).firstElementChild : null;
    const words = shown?.querySelector(MESSAGE);

    if (!template?.parentElement || !(shown instanceof HTMLElement) || !words) {
        throw new Error(`No toast template for "${tone}": print <template data-toast-template="${tone}"> in the region.`);
    }

    words.textContent = message;
    removeOnceHidden(shown);
    template.parentElement.append(shown);
    showToast(shown);

    return shown;
}
