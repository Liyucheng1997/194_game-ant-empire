import esbuild from 'esbuild';
const o = { entryPoints: ['src/main.js'], bundle: true, format: 'iife', outfile: 'dist/ant-empire.js', target: 'es2022', charset: 'utf8', minify: !process.argv.includes('--dev'), logLevel: 'info', loader: { '.css': 'text' } };
if (process.argv.includes('--watch')) { const c = await esbuild.context({ ...o, minify: false, sourcemap: 'inline' }); await c.watch(); } else await esbuild.build(o);
