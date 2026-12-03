module.exports = (api) => {
  // Only instrument for coverage when running under nyc. Without this guard the
  // published dist/ shipped istanbul counters. NYC_CONFIG is set by nyc for
  // every process it spawns, so this works on Windows too (no NODE_ENV=...).
  const underNyc = Boolean(process.env.NYC_CONFIG);
  api.cache.invalidate(() => underNyc);

  return {
    presets: [
      [
        "@babel/preset-env",
        {
          targets: {
            node: "22.23.5",
          },
          // Babel 8 no longer converts ES modules to CommonJS by default. dist/
          // must stay CommonJS: adapters and other consumers require('commitizen').
          modules: "commonjs",
        },
      ],
    ],
    plugins: underNyc ? ["istanbul"] : [],
  };
};
