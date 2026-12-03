// Ders motoru: kısa biçimde yazılan ders verisinden sorular üretir.
// Sorular ders kimliğinden türetilen sabit bir sıralamayla karıştırılır; böylece
// tarayıcı ve Worker aynı soruları ve aynı şık sırasını görür.
import type { Lesson, Question, Unit } from "./schema";

type Pair = [string, string];
export type Spec =
  | { t: "pairs"; kind: string; title: string; subtitle: string; note: string; ex: string; pairs: Pair[] }
  | { t: "fill"; title: string; subtitle: string; note: string; ex: string; items: string[] };
export type UnitSpec = { title: string; subtitle: string; lessons: Spec[] };
export type LevelSpec = { level: string; units: UnitSpec[] };

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed: string) => { let a = hash(seed); return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffle = <T,>(arr: T[], r: () => number) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniq = (a: string[]) => a.filter((x, i) => a.indexOf(x) === i);

const parsePairs = (s: string): Pair[] => s.split(";").map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf("="); return [x.slice(0, i).trim(), x.slice(i + 1).trim()] as Pair; });

// Yazım kısayolları
export const V = (title: string, subtitle: string, ex: string, pairs: string, note = ""): Spec => ({ t: "pairs", kind: "vocab", title, subtitle, note, ex, pairs: parsePairs(pairs) });
export const P = (kind: string, title: string, subtitle: string, note: string, ex: string, pairs: string): Spec => ({ t: "pairs", kind, title, subtitle, note, ex, pairs: parsePairs(pairs) });
export const F = (title: string, subtitle: string, ex: string, pairs: string, note = ""): Spec => ({ t: "pairs", kind: "phrase", title, subtitle, note, ex, pairs: parsePairs(pairs) });
export const G = (title: string, subtitle: string, note: string, ex: string, items: string[]): Spec => ({ t: "fill", title, subtitle, note, ex, items });
export const U = (title: string, subtitle: string, ...lessons: Spec[]): UnitSpec => ({ title, subtitle, lessons });

type KindDef = { f: (a: string) => string; r: (b: string) => string; e: (a: string, b: string) => string; listen: boolean; card: boolean; word: string };
const KINDS: Record<string, KindDef> = {
  vocab: { f: a => `“${a}” ne demek?`, r: b => `“${b}” İngilizcede nasıl söylenir?`, e: (a, b) => `“${a}” kelimesi “${b}” anlamına gelir.`, listen: true, card: true, word: "kelime" },
  phrase: { f: a => `“${a}” ifadesi ne anlama gelir?`, r: b => `“${b}” demek için hangisini söylersin?`, e: (a, b) => `“${a}” ifadesi “${b}” anlamında kullanılır.`, listen: true, card: true, word: "ifade" },
  past: { f: a => `“${a}” fiilinin geçmiş zaman (V2) biçimi hangisi?`, r: b => `Geçmiş zaman (V2) biçimi “${b}” olan fiil hangisi?`, e: (a, b) => `${a} → ${b}. Bu fiil düzensizdir, biçimini ezberlemek gerekir.`, listen: false, card: false, word: "fiil" },
  pp: { f: a => `“${a}” fiilinin V3 (past participle) biçimi hangisi?`, r: b => `V3 biçimi “${b}” olan fiil hangisi?`, e: (a, b) => `${a} → ${b}. have/has ile ve edilgen cümlelerde bu biçim kullanılır.`, listen: false, card: false, word: "fiil" },
  opp: { f: a => `“${a}” kelimesinin zıt anlamlısı hangisi?`, r: b => `“${b}” kelimesinin zıt anlamlısı hangisi?`, e: (a, b) => `“${a}” ile “${b}” zıt anlamlıdır.`, listen: false, card: false, word: "kelime çifti" },
  plural: { f: a => `“${a}” kelimesinin çoğul biçimi hangisi?`, r: b => `Çoğul biçimi “${b}” olan tekil kelime hangisi?`, e: (a, b) => `${a} → ${b}. Bu çoğul biçimi düzensizdir.`, listen: false, card: false, word: "kelime" },
  syn: { f: a => `“${a}” kelimesine en yakın anlamlı hangisi?`, r: b => `“${b}” kelimesine en yakın anlamlı hangisi?`, e: (a, b) => `“${a}” ile “${b}” birbirine yakın anlamlıdır.`, listen: false, card: false, word: "kelime çifti" },
  comp: { f: a => `“${a}” sıfatının karşılaştırma biçimi hangisi?`, r: b => `Karşılaştırma biçimi “${b}” olan sıfat hangisi?`, e: (a, b) => `${a} → ${b}.`, listen: false, card: false, word: "sıfat" },
  sup: { f: a => `“${a}” sıfatının en üstünlük biçimi hangisi?`, r: b => `En üstünlük biçimi “${b}” olan sıfat hangisi?`, e: (a, b) => `${a} → ${b}. En üstünlükte the kullanılır.`, listen: false, card: false, word: "sıfat" },
  noun: { f: a => `“${a}” sözcüğünden türeyen isim hangisi?`, r: b => `“${b}” sözcüğü hangi sözcükten türemiştir?`, e: (a, b) => `${a} → ${b}. Sözcük ailelerini birlikte öğrenmek kelime hazineni büyütür.`, listen: false, card: false, word: "sözcük" },
  adj: { f: a => `“${a}” isminin sıfat biçimi hangisi?`, r: b => `“${b}” sıfatı hangi isimden türemiştir?`, e: (a, b) => `${a} → ${b}. Sıfat yapan ekler: -ful, -ous, -y, -al.`, listen: false, card: false, word: "sözcük" },
  verb: { f: a => `“${a}” sözcüğünün fiil biçimi hangisi?`, r: b => `“${b}” fiili hangi sözcükten türemiştir?`, e: (a, b) => `${a} → ${b}. Fiil yapan ekler: -en, -ify, -ise.`, listen: false, card: false, word: "sözcük" },
  def: { f: a => `“${a}” ne anlama gelir?`, r: b => `“${b}” için hangi kelime uygundur?`, e: (a, b) => `“${a}”: ${b}.`, listen: false, card: false, word: "kelime" },
  pv: { f: a => `“${a}” ifadesi ne demek?`, r: b => `“${b}” için hangi ifadeyi kullanırsın?`, e: (a, b) => `“${a}”: ${b}.`, listen: true, card: true, word: "ifade" },
};

const mk = (prompt: string, sentence: string, correct: string, wrongs: string[], explanation: string, r: () => number, listen = false): Question => {
  const options = shuffle(uniq([correct, ...wrongs.filter(w => w !== correct)]), r);
  return { prompt, sentence, options, answer: options.indexOf(correct), explanation, listen };
};

function pairQuestions(id: string, kind: string, pairs: Pair[]): Question[] {
  const K = KINDS[kind] || KINDS.vocab;
  const r = rng(id);
  const n = Math.min(6, pairs.length);
  const order = shuffle(pairs.map((_, i) => i), r).slice(0, n);
  const types = K.listen ? ["f", "r", "l", "f", "r", "l"] : ["f", "r", "f", "r", "f", "r"];
  const bs = pairs.map(p => p[1]), as = pairs.map(p => p[0]);
  return order.map((pi, qi) => {
    const [a, b] = pairs[pi]; const t = types[qi];
    const pickWrong = (pool: string[], ans: string, avoid = "") => shuffle(uniq(pool.filter(x => x !== ans && x !== avoid)), r).slice(0, 2);
    if (t === "l") return mk("Dinle ve anlamını seç.", a, b, pickWrong(bs, b), K.e(a, b), r, true);
    if (t === "r") return mk(K.r(b), "", a, pickWrong(as, a, b), K.e(a, b), r);
    return mk(K.f(a), "", b, pickWrong(bs, b, a), K.e(a, b), r);
  });
}

function fillQuestions(id: string, note: string, items: string[]): Question[] {
  const r = rng(id);
  const rule = note.split(/(?<=[.!?])\s/)[0];
  return items.map(it => {
    const parts = it.split("|").map(s => s.trim());
    let prompt = "Boşluğu tamamla."; let sentence = parts[0];
    if (sentence.startsWith("?")) { prompt = sentence.slice(1); sentence = ""; }
    const ok = parts[1]; const wrong = parts.slice(2);
    const text = sentence ? `Doğru cümle: “${sentence.replace("___", ok)}”.` : `Doğru cevap: “${ok}”.`;
    return mk(prompt, sentence, ok, wrong, `${text} ${rule}`, r);
  });
}

const COLORS = ["mint", "peach", "blue", "sun", "rose"];
const ICONS = ["hello", "world", "story"];

export function build(levels: LevelSpec[], firstUnitId: number) {
  const units: Unit[] = []; const lessons: Lesson[] = []; const cards: { id: string; en: string; tr: string; example: string; category: string; level: string }[] = [];
  let uid = firstUnitId;
  for (const L of levels) {
    let n = 0;
    L.units.forEach((u, ui) => {
      const unit: Unit = { id: uid++, level: L.level, title: u.title, subtitle: u.subtitle, color: COLORS[(uid + ui) % COLORS.length], icon: ICONS[ui % 3] };
      units.push(unit);
      for (const s of u.lessons) {
        const id = `${L.level.toLowerCase()}-${String(++n).padStart(3, "0")}`;
        const [example, translation] = s.ex.split("|");
        const minutes = L.level === "A1" ? 5 : L.level === "A2" ? 6 : 7;
        if (s.t === "pairs") {
          const K = KINDS[s.kind] || KINDS.vocab;
          const note = s.note || `Bu derste “${s.subtitle}” konusundan ${s.pairs.length} ${K.word} öğreniyorsun. Her birini dinle, anlamını düşün, sonra örnek cümleyi sesli tekrar et.`;
          lessons.push({ id, unit: unit.id, level: L.level, title: s.title, subtitle: s.subtitle, minutes, note, example, translation, questions: pairQuestions(id, s.kind, s.pairs), items: s.pairs });
          if (K.card) for (const [en, tr] of s.pairs) cards.push({ id: en, en, tr, example: "", category: unit.title, level: L.level });
        } else {
          lessons.push({ id, unit: unit.id, level: L.level, title: s.title, subtitle: s.subtitle, minutes, note: s.note, example, translation, questions: fillQuestions(id, s.note, s.items) });
        }
      }
    });
  }
  return { units, lessons, cards };
}
