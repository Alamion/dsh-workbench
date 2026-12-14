import { defineConfig } from 'tsup';

/**
 * Host half is an ordinary ESM package entry; the browser half is a classic script that registers
 * through the Host's module loader (`window.__ModuleLoader__.load({ id, factory(require) })`), which
 * is the contract every DSH client bundle follows.
 */
const external = [/^@deepseek-ai\//, 'react', 'react-dom', 'react/jsx-runtime'];

export default defineConfig([
    {
        entry: { index: 'src/host/index.ts' },
        format: ['esm'],
        outDir: 'lib',
        external,
        clean: true,
    },
    {
        entry: { client: 'src/client/index.ts' },
        format: ['cjs'],
        outDir: 'lib',
        external,
        clean: false,
        outExtension: () => ({ js: '.js' }),
        banner: {
            js: 'window.__ModuleLoader__.load({id:"@alamion/dsh-workbench",factory:require=>{var module={exports:{}};var exports=module.exports;',
        },
        footer: { js: 'return module.exports;}});' },
    },
]);
