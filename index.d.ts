export type Language = 'es' | 'en' | 'it' | 'pt'
export interface Word {
  text: string
  /** Seconds from the beginning of the recording. */
  start: number
  end: number
  join?: boolean
}
export interface Transcript {
  text: string
  words: Word[]
  language: Language
}
export interface LiveTranscript extends Transcript {
  final: boolean
}
export interface LiveSession {
  stop(): Promise<LiveTranscript>
  cancel(): void
}
export interface TinyASR {
  startLive(options?: {
    language?: Language | `${Language}-${string}`
    onUpdate?: (result: LiveTranscript) => void
    onError?: (error: Error) => void
  }): Promise<LiveSession>
  preload(): Promise<void>
  transcribe(
    audio: Blob,
    options?: { language?: Language | `${Language}-${string}` },
  ): Promise<Transcript>
  dispose(): void
}
export function createTinyASR(options?: { assetsUrl?: string }): TinyASR
