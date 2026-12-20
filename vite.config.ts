export default {
  base: "./",
  build: process.env.PORTABLE
    ? {
        assetsInlineLimit: 4000000,
        rolldownOptions: { output: { codeSplitting: false } },
      }
    : {},
  resolve: {
    alias: process.env.OFFLINE ? { "./babylon": "./offline" } : {},
    // OneDrive stores node_modules as cloud-file reparse points, which the
    // bundler's resolver cannot follow; nothing here is a real symlink.
    preserveSymlinks: true,
  },
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
};
