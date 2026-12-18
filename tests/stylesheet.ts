/** A stylesheet's comments taken out, so a word in one is never read as a rule. */
const uncommented = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Each rule's selector and declarations, in order: the stylesheets nest no block but in @media. */
export function blocks(css: string): {selector: string; body: string}[] {
    return [...uncommented(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = '', body = '']) => ({selector: selector.trim(), body}));
}

/** The custom properties the :where(:root) block declares. */
export function declared(css: string): Set<string> {
    const root = blocks(css).find(({selector}) => selector === ':where(:root)')?.body ?? '';

    return new Set([...root.matchAll(/(--[a-z-]+):/g)].map(([, property = '']) => property));
}

/** Each var(--…) the rules read, with whether it carries a fallback. */
export function reads(css: string): {property: string; fallback: boolean}[] {
    return [...uncommented(css).matchAll(/var\((--[a-z-]+)(,)?/g)].map(([, property = '', fallback]) => ({property, fallback: fallback !== undefined}));
}

/** A physical property or value, where a logical one keeps a right-to-left page (Arabic) right. */
export const PHYSICAL: RegExp = /(?:^|[\s;{])(?:left|right|top|bottom|width|height|min-width|max-width|min-height|max-height|(?:margin|padding|border)-(?:left|right|top|bottom)(?:-[a-z]+)?):|text-align: (?:left|right)|float: (?:left|right)/m;

/** Each selector of each rule, a list split at its commas. */
export function selectors(css: string): string[] {
    return blocks(css).flatMap(({selector}) => selector.split(/,(?![^()]*\))/).map((part) => part.trim()));
}

/**
 * A selector's specificity as [ids, classes, types], :where() weighing nothing: enough for the stylesheets' own
 * selectors, which use no :is(), :not() or :has() outside :where().
 */
export function specificity(selector: string): [number, number, number] {
    const bare = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '');
    const attributes = bare.match(/\[[^\]]*\]/g) ?? [];
    const elements = bare.match(/::[\w-]+/g) ?? [];
    const rest = bare.replace(/\[[^\]]*\]|::[\w-]+/g, ' ');
    const ids = rest.match(/#[\w-]+/g) ?? [];
    const classes = rest.match(/[.:][\w-]+/g) ?? [];
    const types = rest.match(/(?:^|[\s>+~])[a-z][\w-]*/g) ?? [];

    return [ids.length, attributes.length + classes.length, types.length + elements.length];
}
