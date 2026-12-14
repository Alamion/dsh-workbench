// Preview-only seams: use the actual pane UI, but supply fixture state and tab badges.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const outdir = `${root}tmp/preview`;
await mkdir(outdir, { recursive: true });
await build({
    absWorkingDir: root,
    entryPoints: ['prototype/preview.jsx'],
    outdir,
    bundle: true,
    minify: true,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
        {
            name: 'workbench-preview',
            setup(builder) {
                builder.onLoad(
                    { filter: /src\/client\/(workspace|pane)\.tsx$/ },
                    async ({ path }) => {
                        const source = await readFile(path, 'utf8');
                        const contents = path.endsWith('workspace.tsx')
                            ? source.replace('useLayoutHistory()', 'host.previewLayout')
                            : source.replace(
                                  '<span className="wb-tab-label">',
                                  '{host.previewMark(id)}<span className="wb-tab-label">'
                              );
                        if (contents === source) throw Error(`Update the preview seam for ${path}`);
                        return { contents, loader: 'tsx' };
                    }
                );
            },
        },
    ],
});
await writeFile(
    `${outdir}/index.html`,
    `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Workbench · B</title><link rel="stylesheet" href="preview.css"></head>
<body><div id="preview"></div><script src="preview.js"></script></body></html>`
);
