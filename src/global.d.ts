/// <reference types="vite/client" />
import type { BrainAPI } from '../shared/types';

declare global {
  interface Window {
    brainAPI: BrainAPI;
  }
}
