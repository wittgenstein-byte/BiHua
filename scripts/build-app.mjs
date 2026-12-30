import { build } from 'vite';
import config from '../vite.config.js';

// Load the ESM config directly so esbuild need not scan parent directories.
await build({ ...config, configFile: false });
