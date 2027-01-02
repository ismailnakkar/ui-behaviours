import type {Failure} from './laravel-request.js';

/** What a passkey can fail with beside a request, each said in the app's word for it. */
export type PasskeyProblem = {kind: 'refused' | 'exists' | 'cancelled'};

export type Problem = Failure | PasskeyProblem;

const PROBLEM = '[data-problem]';

/**
 * Says in the form's data-problem why nothing came of it: the server's own sentence, else the app's word for the kind
 * (data-unanswered-text and the like; a missing one says nothing). A page that is over is loaded again instead: the
 * server then leads on.
 */
export function sayProblem(form: HTMLFormElement, problem: Problem): void {
    if (problem.kind === 'over') {
        location.reload();

        return;
    }

    const place = problemOf(form);

    if (place) {
        place.textContent = problem.kind === 'worded' ? problem.sentence : place.dataset[`${problem.kind}Text`] ?? '';
    }
}

/** Empties it, so the same words said again are read out again. */
export function clearProblem(form: HTMLFormElement): void {
    problemOf(form)?.replaceChildren();
}

function problemOf(form: HTMLFormElement): HTMLElement | null {
    return form.querySelector<HTMLElement>(PROBLEM);
}
