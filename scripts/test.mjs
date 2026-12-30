import { startVitest } from 'vitest/node';

// The data pipeline runs in Node and does not need the frontend Vite plugins.
const vitest = await startVitest('test', process.argv.slice(2), {
  config: false,
  watch: false
});
await vitest.close();
