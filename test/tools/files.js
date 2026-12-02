import fs from 'node:fs';
import path from 'node:path';

export {
  writeFilesToPath
};

/**
 * Opinionated writing of files to a path.
 *
 * Expects files to be an object where each sub
 * object has properties filename and contents.
 */
function writeFilesToPath (files, directoryPath) {
  Object.values(files).forEach((file) => {
    fs.writeFileSync(path.resolve(directoryPath, file.filename), file.contents);
  });
}
