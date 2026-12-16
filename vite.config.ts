import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Supabase settings can come from our own VITE_ names or from the names the
// Vercel ↔ Supabase integration sets. Only the project URL and the public
// anon/publishable key are passed to the browser; the service-role key and the
// database passwords the integration also sets are never read here.
const pick = (env: Record<string, string>, names: string[]) => names.map((n) => env[n]).find(Boolean) ?? '';

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env } as Record<string, string>;
  const url = pick(env, ['VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']);
  const key = pick(env, [
    'VITE_SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
  ]);
  const google = pick(env, ['VITE_GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_ID']);
  const notion = pick(env, ['VITE_NOTION_CLIENT_ID', 'NOTION_CLIENT_ID']);
  return {
    plugins: [react()],
    worker: { format: 'es' },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(key),
      // Public OAuth client ids (not secrets) for the optional Google Docs and Notion exports.
      'import.meta.env.VITE_GOOGLE_CLIENT_ID': JSON.stringify(google),
      'import.meta.env.VITE_NOTION_CLIENT_ID': JSON.stringify(notion),
    },
    // Transformers.js and ONNX Runtime load their own WebAssembly at run time.
    optimizeDeps: { exclude: ['@huggingface/transformers', 'onnxruntime-web'] },
  };
});
