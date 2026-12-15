import {closestTo, moveFocusTo} from './helpers.js';

const DISMISS_FADE_MS = 150;

/**
 * data-dismiss: the button fades its banner out and hides it. Focus is moved out first: focus inside a hidden element
 * falls to <body> and loses the keyboard user's place.
 */
export function dismissBanner(event: MouseEvent): void {
    const banner = closestTo(event, '[data-dismiss]')?.parentElement;

    if (!banner || event.defaultPrevented) {
        return;
    }

    if (banner.contains(document.activeElement)) {
        moveFocusTo(document.querySelector('main'), {preventScroll: true});
    }

    fadeOut(banner);
}

// Hidden, not removed, so a page may show the banner again; inert while it fades, at once under reduced motion or
// without the Web Animations API. A cancelled fade leaves it shown: that is how a page shows it again mid-fade.
function fadeOut(banner: HTMLElement): void {
    const release = (): void => {
        banner.inert = false;
    };
    const hide = (): void => {
        banner.hidden = true;
        release();
    };

    if (typeof banner.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        hide();

        return;
    }

    banner.inert = true;
    banner.animate({opacity: [1, 0]}, {duration: DISMISS_FADE_MS, easing: 'ease-in'}).finished.then(hide, release);
}
