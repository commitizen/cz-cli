// A legacy adapter: a module commitizen loads with require().
module.exports = {
  prompter: function (cz, commit) {
    commit('feat: from a legacy adapter');
  }
};
