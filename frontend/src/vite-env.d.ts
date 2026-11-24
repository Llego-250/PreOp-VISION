/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_MOCKING?: 'enabled' | 'disabled';
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_DEFAULT_MODEL_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
