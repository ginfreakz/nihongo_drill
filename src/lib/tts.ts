import { useEffect, useState } from 'react'

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function japaneseVoices(): SpeechSynthesisVoice[] {
  if (!ttsSupported()) return []
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja'))
}

/** Voices load asynchronously in most browsers; this hook re-renders once they arrive. */
export function useJapaneseVoices(): { voices: SpeechSynthesisVoice[]; loaded: boolean } {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => japaneseVoices())
  const [loaded, setLoaded] = useState(() => ttsSupported() && window.speechSynthesis.getVoices().length > 0)
  useEffect(() => {
    if (!ttsSupported()) return
    const update = () => {
      setVoices(japaneseVoices())
      setLoaded(window.speechSynthesis.getVoices().length > 0)
    }
    update()
    window.speechSynthesis.addEventListener('voiceschanged', update)
    // Some browsers never fire voiceschanged; stop waiting after a moment.
    const timer = window.setTimeout(() => setLoaded(true), 1500)
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', update)
      window.clearTimeout(timer)
    }
  }, [])
  return { voices, loaded }
}

export interface SpeakOptions {
  voiceURI?: string
  rate?: number
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  if (!ttsSupported()) return
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'ja-JP'
  u.rate = opts.rate ?? 0.9
  const voices = japaneseVoices()
  const voice = voices.find((v) => v.voiceURI === opts.voiceURI) ?? voices[0]
  if (voice) u.voice = voice
  synth.speak(u)
}
