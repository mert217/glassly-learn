// Ders içeriğini doğrular: npx tsx script/check-content.ts
import { lessons, units, words, levels } from "../shared/course";
import { placement } from "../shared/placement";

let errors = 0, warns = 0;
const err = (m: string) => { errors++; console.log("HATA  ", m); };
const warn = (m: string) => { warns++; console.log("uyarı ", m); };

const ids = new Set<string>();
for (const l of lessons) {
  if (ids.has(l.id)) err(`yinelenen ders kimliği: ${l.id}`);
  ids.add(l.id);
  if (!units.some(u => u.id === l.unit)) err(`${l.id}: ünite yok`);
  if (!l.example || !l.translation) err(`${l.id} (${l.title}): örnek veya çeviri eksik`);
  if (l.questions.length < 4) err(`${l.id} (${l.title}): ${l.questions.length} soru var`);
  l.questions.forEach((q, i) => {
    if (new Set(q.options).size !== q.options.length) err(`${l.id} s${i + 1}: yinelenen şık ${JSON.stringify(q.options)}`);
    if (q.options.length < 3) err(`${l.id} s${i + 1}: ${q.options.length} şık`);
    if (!(q.answer >= 0 && q.answer < q.options.length)) err(`${l.id} s${i + 1}: cevap dizini geçersiz`);
    if (q.prompt === "Boşluğu tamamla." && !q.sentence?.includes("___")) err(`${l.id} s${i + 1}: cümlede ___ yok: ${q.sentence}`);
    if (q.sentence && q.prompt === "Boşluğu tamamla." && q.sentence.split("___").length > 2) warn(`${l.id} s${i + 1}: birden fazla ___`);
  });
  if (l.items) {
    const en = l.items.map(x => x[0].toLowerCase()), tr = l.items.map(x => x[1].toLowerCase());
    if (new Set(en).size !== en.length) err(`${l.id} (${l.title}): yinelenen İngilizce öğe`);
    if (new Set(tr).size !== tr.length) err(`${l.id} (${l.title}): yinelenen Türkçe karşılık`);
    if (l.items.length < 6) warn(`${l.id} (${l.title}): yalnızca ${l.items.length} öğe`);
    if (l.items.some(x => !x[0] || !x[1])) err(`${l.id}: boş öğe`);
  }
}
const titles = new Map<string, string>();
for (const l of lessons) { const k = l.level + l.title.toLowerCase(); if (titles.has(k)) warn(`aynı başlık: ${l.id} / ${titles.get(k)} (${l.title})`); titles.set(k, l.id); }
placement.forEach((q, i) => { if (new Set(q.options).size !== q.options.length || q.answer >= q.options.length) err(`seviye testi s${i + 1} hatalı`); });

console.log("\n— Özet —");
for (const lv of levels) console.log(lv, "ders:", lessons.filter(l => l.level === lv).length, "· ünite:", units.filter(u => u.level === lv).length, "· kart:", words.filter(w => w.level === lv).length);
console.log("TOPLAM ders:", lessons.length, "· ünite:", units.length, "· kelime kartı:", words.length);
console.log("hata:", errors, "· uyarı:", warns);
process.exit(errors ? 1 : 0);
