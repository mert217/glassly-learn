// Sesli okuma: sunucudan doğal (sinirsel) ses alınabilen metinler.
// Yalnızca ders içeriğindeki metinler seslendirilir; böylece uç nokta rastgele metin için kötüye kullanılamaz.
import { lessons, words, scenarios } from "./course";

export const TTS_MAX = 400;
let cached: Set<string> | null = null;

export function ttsTexts(): Set<string> {
  if (cached) return cached;
  const s = new Set<string>();
  const add = (t?: string) => { const v = t?.trim(); if (v) s.add(v); };
  for (const w of words) { add(w.en); add(w.example); if (w.example) add(`${w.en}. ${w.example}`); }
  for (const l of lessons) {
    add(l.example);
    for (const q of l.questions) if (q.listen) add(q.sentence);
    for (const it of l.items ?? []) add(it[0]);
  }
  for (const sc of scenarios) add(sc.starter);
  return (cached = s);
}

export const canSpeakFromServer = (text: string) => text.length <= TTS_MAX && ttsTexts().has(text.trim());
