import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

export function buildSchoolDemos(root) {
  return build({
    entryPoints: [fileURLToPath(new URL('modules/school-demos/index.tsx', root))],
    outfile: fileURLToPath(new URL('dist/assets/school-demos.mjs', root)),
    tsconfig: fileURLToPath(new URL('tsconfig.school-demos.json', root)),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    minify: true,
    legalComments: 'inline',
  });
}
