import type { TinyASR } from './index.js'

/** Null during SSR and until mounted. The hook owns and disposes the instance. */
export function useTinyASR(options?: { assetsUrl?: string }): TinyASR | null
