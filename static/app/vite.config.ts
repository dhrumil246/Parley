import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Forge serves Custom UI from a sub-path, so assets must be relative. `--mode mock` swaps in demo data for local design review.
export default defineConfig(({ mode }) => ({
  plugins: [react()], base: './', build: { outDir: 'dist' },
  resolve: mode === 'mock' ? { alias: { '@forge/bridge': new URL('./mock/bridge.ts', import.meta.url).pathname } } : {},
}));
