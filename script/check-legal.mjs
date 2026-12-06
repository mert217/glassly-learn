// Yayından önce gizlilik/KVKK sayfalarındaki yer tutucuların doldurulduğunu denetler.
// "npm run build:client" öncesinde otomatik çalışır; doldurulmamışsa yayını durdurur.
import { readFileSync } from "node:fs";
const files = ["client/public/gizlilik/index.html", "client/public/kvkk/index.html"];
let bad = 0;
for (const f of files) {
  const left = readFileSync(f, "utf8").match(/\{\{[A-Z_]+\}\}/g);
  if (left) { bad++; console.error(`HATA ${f}: doldurulmamış alan → ${[...new Set(left)].join(", ")}`); }
}
if (bad) {
  console.error("\nÖnce şunu çalıştır (kendi bilgilerinle):\n  sed -i 's/{{AD_SOYAD}}/Ad Soyad/g; s/{{E_POSTA}}/adres@ornek.com/g' " + files.join(" "));
  process.exit(1);
}
console.log("Gizlilik ve KVKK sayfaları hazır.");
