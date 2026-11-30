import { fileURLToPath } from 'node:url';

const relative = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default {
  root: relative('.'),
  resolve: {
    alias: [
      { find: '@/hooks/useAuth', replacement: relative('./session.ts') },
      { find: '@/components/Link', replacement: relative('./link.tsx') },
      { find: 'next/navigation', replacement: relative('./session.ts') },
      { find: '@', replacement: relative('../../src') },
    ],
  },
  define: {
    'process.env.NEXT_PUBLIC_API_URL': 'new URLSearchParams(window.location.search).get("api")',
  },
  oxc: { jsx: { runtime: 'automatic' } },
};
