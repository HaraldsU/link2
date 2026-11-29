// Website entry point: wires the Worker fetcher and localStorage into the UI.
// (The extension popup will have its own entry with an active-tab fetcher.)
import { mount } from './app.js';
import { fetchPage } from '../src/fetchers/worker.js';
import { createStorage } from '../src/platform/storage.js';

mount({ fetchPage, storage: createStorage() });
