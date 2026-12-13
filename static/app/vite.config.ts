import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Forge serves Custom UI from a sub-path, so assets must be relative.
export default defineConfig({ plugins: [react()], base: './', build: { outDir: 'dist' } });
