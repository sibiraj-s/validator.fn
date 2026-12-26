import path from 'node:path';
import fs from 'node:fs/promises';

import gulp from 'gulp';
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { transformAsync } from '@babel/core';
import terser from 'gulp-plugin-terser';

const outDir = path.resolve(import.meta.dirname, 'dist');

// Runs Babel (config from .babelrc.js) over each source module.
const babel = function () {
  return {
    name: 'babel',
    async transform(code, id) {
      if (!/\.[cm]?js$/.test(id) || id.includes('node_modules')) {
        return null;
      }

      const result = await transformAsync(code, { filename: id, sourceMaps: true });
      return result ? { code: result.code, map: result.map } : null;
    },
  };
};

const cleanOutDir = async function () {
  await fs.rm(outDir, { recursive: true, force: true });
};

const compile = async function () {
  const readPkg = async function () {
    const jsonStr = await fs.readFile('./package.json', 'utf-8');
    return JSON.parse(jsonStr);
  };

  const pkg = await readPkg();

  const banner = `/*!
 * @module ${pkg.name}
 * @description ${pkg.description}
 * @version ${pkg.version}
 * @link ${pkg.repository}
 * @licence MIT License, https://opensource.org/licenses/MIT
 */
`;

  const defaultOutputOptions = {
    sourcemap: true,
    globals: {
      lodash: '_',
    },
    banner,
    exports: 'default',
  };

  const bundle = await rollup({
    input: './index.js',
    plugins: [
      nodeResolve(),
      babel(),
    ],
    external: ['lodash'],
  });

  await bundle.write({
    file: 'dist/validator.fn.cjs',
    format: 'cjs',
    ...defaultOutputOptions,
  });

  await bundle.write({
    file: 'dist/validator.fn.mjs',
    format: 'esm',
    ...defaultOutputOptions,
  });

  await bundle.write({
    name: 'Validator',
    file: 'dist/validator.fn.umd.js',
    format: 'umd',
    ...defaultOutputOptions,
  });

  await bundle.close();
};

const minify = function () {
  return gulp
    .src('dist/*.js', { sourcemaps: true })
    .pipe(terser())
    .pipe(gulp.dest('dist/', { sourcemaps: '.' }));
};

const updatePackageJSON = async function () {
  const targetPkgJsonPath = path.resolve(outDir, 'package.json');
  const jsonStr = await fs.readFile(targetPkgJsonPath, 'utf-8');

  const pkgJson = JSON.parse(jsonStr);

  pkgJson.main = 'validator.fn.cjs';
  pkgJson.module = 'validator.fn.mjs';
  pkgJson.exports = {
    '.': {
      require: './validator.fn.cjs',
      default: './validator.fn.mjs',
    },
  };

  delete pkgJson.scripts;
  delete pkgJson.devDependencies;
  delete pkgJson.private;
  delete pkgJson.engines;

  await fs.writeFile(targetPkgJsonPath, JSON.stringify(pkgJson, null, 2));
};

const copyFiles = function () {
  return gulp.src([
    'README.md',
    'CHANGELOG.md',
    'LICENSE',
    'package.json',
  ]).pipe(gulp.dest(outDir));
};

export const build = gulp.series(cleanOutDir, compile, minify, copyFiles, updatePackageJSON);

export default build;
