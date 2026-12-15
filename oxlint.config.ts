import devConfig from '@ismailnakkar/dev-config/oxlint';
import {defineConfig} from 'oxlint';

export default defineConfig({
    extends: [devConfig],
    // The package's own: oxlint reads ignorePatterns from the config it loads, never from one it extends.
    ignorePatterns: ['dist/**', 'node_modules/**'],
    overrides: [
        {
            // A stylesheet's type stub declares nothing and is a module only by its `export {}`, which an empty file
            // (no-empty-file) cannot replace.
            files: ['src/*.d.css.ts'],
            rules: {'unicorn/require-module-specifiers': 'off'},
        },
    ],
});
