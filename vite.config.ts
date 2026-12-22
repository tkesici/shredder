import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        // three.js is ~80% of the bundle and changes far less often than the game code: in its own
        // chunk it downloads in parallel with the app and stays cached across game updates.
        manualChunks(id) {
          return id.includes('/node_modules/three/') ? 'three' : undefined;
        },
      },
    },
  },
});
