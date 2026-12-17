export default {
  base: "./",
  build: process.env.PORTABLE
    ? {
        assetsInlineLimit: 4000000,
        rolldownOptions: { output: { codeSplitting: false } },
      }
    : {},
  resolve: { alias: process.env.OFFLINE ? { "./babylon": "./offline" } : {} },
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
};
