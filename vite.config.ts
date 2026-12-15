import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  // Transformers.js and ONNX Runtime load their own WebAssembly at run time.
  optimizeDeps: { exclude: ['@huggingface/transformers', 'onnxruntime-web'] },
});
