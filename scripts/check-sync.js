// Verifies that versions, package entry points, ESM/CJS bundles, types, and CHANGELOG are in sync.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const src = require(path.join(root, 'src/StateGuard.js'));

const errors = [];
const check = (cond, msg) => {
    if (!cond) errors.push(msg);
};

async function main() {
    check(src.version === pkg.version, `src/StateGuard.js version (${src.version}) !== package.json (${pkg.version})`);

    const minPath = path.join(root, pkg.main);
    check(fs.existsSync(minPath), `package.json "main" missing: ${pkg.main}`);
    if (fs.existsSync(minPath)) {
        const min = require(minPath);
        check(min.version === pkg.version, `dist/state-guard.min.js version (${min.version}) !== package.json (${pkg.version})`);
        check(
            JSON.stringify(Object.keys(min).sort()) === JSON.stringify(Object.keys(src).sort()),
            'dist/state-guard.min.js exports do not match src/StateGuard.js'
        );
        const gzipBytes = zlib.gzipSync(fs.readFileSync(minPath)).length;
        check(gzipBytes <= 2500, `dist/state-guard.min.js gzipped size (${gzipBytes} B) exceeds 2500 B cap`);
    }

    const mjsPath = path.join(root, pkg.module);
    check(fs.existsSync(mjsPath), `package.json "module" missing: ${pkg.module}`);
    if (fs.existsSync(mjsPath)) {
        const esm = await import(pathToFileURL(mjsPath).href);
        const srcKeys = Object.keys(src).sort();
        const esmNamedKeys = Object.keys(esm).filter(k => k !== 'default').sort();
        check(
            JSON.stringify(esmNamedKeys) === JSON.stringify(srcKeys),
            `dist/state-guard.mjs named exports (${esmNamedKeys.join(',')}) !== src/StateGuard.js (${srcKeys.join(',')})`
        );
        check(esm.default && esm.default.version === pkg.version, 'dist/state-guard.mjs default export version mismatch');
    }

    check(fs.existsSync(path.join(root, pkg.types)), `package.json "types" missing: ${pkg.types}`);

    for (const [subpath, targets] of Object.entries(pkg.exports || {})) {
        for (const [cond, rel] of Object.entries(targets)) {
            check(fs.existsSync(path.join(root, rel)), `exports["${subpath}"].${cond} missing: ${rel}`);
        }
    }

    const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    check(changelog.includes(`## ${pkg.version}`), `CHANGELOG.md is missing section "## ${pkg.version}"`);

    if (errors.length) {
        console.error('Sync check failed:\n' + errors.map(e => `  - ${e}`).join('\n'));
        process.exit(1);
    }
    console.log(`sync-check: all artifacts, exports, types, and CHANGELOG match v${pkg.version}`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
