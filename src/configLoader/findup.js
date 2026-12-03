import fs from 'node:fs';
import path from 'node:path';

export default findup;

// Before, "findup-sync" package was used,
// but it does not provide filter callback
function findup (patterns, options, fn) {
    /* jshint -W083 */

    var lastpath;
    var file;

    // Node's fs.globSync has no `nocase` option. Callers pass literal file
    // names, so matching follows the file system's own case sensitivity.
    options = { cwd: path.resolve(options.cwd) };

    do {
        file = patterns.filter(function (pattern) {
            var configPath = fs.globSync(pattern, options)[0];

            if (configPath) {
                return fn(path.join(options.cwd, configPath));
            }
        })[0];

        if (file) {
            return path.join(options.cwd, file);
        }

        lastpath = options.cwd;
        options.cwd = path.resolve(options.cwd, '..');
    } while (options.cwd !== lastpath);
}
