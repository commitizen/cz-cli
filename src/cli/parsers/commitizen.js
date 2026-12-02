import minimist from 'minimist';

export {
  parse
};

/**
 * Takes args, parses with minimist and some ugly vudoo, returns output
 *
 * TODO: Aww shit this is ugly. Rewrite with mega leet tests plz, kthnx.
 */
function parse (rawGitArgs) {

   var args = minimist(rawGitArgs, {
     boolean: true,
     // minimist does not camelCase, but init() reads camelCase option names.
     alias: {
       'save-dev': 'saveDev',
       'save-exact': 'saveExact',
       'include-commitizen': 'includeCommitizen'
     }
   });

   return args;
}
