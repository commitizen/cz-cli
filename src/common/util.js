import fs from 'node:fs';
import path from 'node:path';

export {
  findNearestNodeModules,
  findPackageRoot,
  getParsedJsonFromFile,
  getParsedPackageJsonFromPath,
  isFunction,
  isInTest
}

/**
 * Gets the parsed contents of a json file
 */
function getParsedJsonFromFile (filePath, fileName, encoding = 'utf8') {
  try {
    var packageJsonContents = fs.readFileSync(path.join(filePath, fileName), encoding);
    return JSON.parse(packageJsonContents);
  } catch (e) {
    console.error(e);
  }
}

/**
 * A helper method for getting the contents of package.json at a given path
 */
function getParsedPackageJsonFromPath (path) {
  return getParsedJsonFromFile(path, 'package.json');
}

/**
 * Test if the passed argument is a function
 */
function isFunction (functionToCheck) {
  if (typeof functionToCheck === "undefined")
  {
    return false;
  } else if (functionToCheck === null) {
    return false;
  } else {
    var getType = {};
    var functionType = getType.toString.call(functionToCheck);
    return functionToCheck && (functionType === '[object Function]' || functionType === '[object AsyncFunction]');
  }
}

function isInTest () {
  return typeof global.it === 'function';
}

/**
 * Walks up from `start` (inclusive) to the nearest directory containing a
 * package.json and returns it. Throws if there is none.
 */
function findPackageRoot (start) {
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error('package.json not found in path');
    }
    dir = parent;
  }
}

/**
 * Finds the nearest node_modules directory at or above `cwd` and returns it
 * relative to `cwd` (e.g. 'node_modules' or '../node_modules'), or undefined
 * if there is none.
 */
function findNearestNodeModules (cwd = process.cwd()) {
  let dir = path.resolve(cwd);
  for (;;) {
    const candidate = path.join(dir, 'node_modules');
    if (fs.existsSync(candidate)) {
      return path.relative(cwd, candidate);
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      return undefined;
    }
    dir = parent;
  }
}
