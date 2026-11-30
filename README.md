# Glassly Learn

Türkçe anlatımlı, kısa İngilizce dersleri olan açık kaynak öğrenme uygulaması: öğrenme haritası, günlük görevler, sesli kelime kartları ve isteğe bağlı [Glassly](https://glassly.biz) konuşma koçu.

- Arayüz: React, Vite, Tailwind
- Arka uç: Cloudflare Worker + D1 (`worker/index.ts`)
- Ders içeriği: `shared/course.ts`

## Çalıştırma

```bash
npm install
npm run dev:worker   # http://localhost:5000
```

## Yayınlama

```bash
npm run deploy       # wrangler deploy; D1 veritabanı "engly-db" ilk yayında oluşur
```

Konuşma koçu isteğe bağlıdır. Öğrenci Glassly hesabıyla izin verir, uygulama API anahtarı görmez.

## Lisans

MIT
