import { fileURLToPath } from 'node:url';

const relative = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export default {
  root: relative('.'),
  css: { postcss: relative('../..') },
  resolve: {
    alias: [
      { find: '@/api/attendances.service', replacement: relative('./fixtures.ts') },
      { find: '@', replacement: relative('../../src') },
    ],
  },
  oxc: { jsx: { runtime: 'automatic' } },
};
