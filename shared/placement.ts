// Seviye tespit testi: A1'den B2'ye kademeli 24 soru.
// Her soruda "Bilmiyorum" şıkkı vardır; tahminle yüksek seviyeye atlamayı önler.
export type PlacementQ = { level: "A1" | "A2" | "B1" | "B2"; prompt: string; sentence?: string; options: string[]; answer: number };
export const DONT_KNOW = "Bilmiyorum";
const q = (level: PlacementQ["level"], prompt: string, sentence: string, options: string[], answer: number): PlacementQ => ({ level, prompt, sentence, options, answer });

export const placement: PlacementQ[] = [
  // A1
  q("A1", "Boşluğu tamamla.", "She ___ a teacher.", ["am", "is", "are"], 1),
  q("A1", "“Günaydın.” nasıl söylenir?", "", ["Good night.", "Good morning.", "Goodbye."], 1),
  q("A1", "Boşluğu tamamla.", "I ___ two brothers.", ["has", "have", "is"], 1),
  q("A1", "Boşluğu tamamla.", "There ___ a cat on the sofa.", ["are", "is", "am"], 1),
  q("A1", "Doğru cümleyi seç.", "", ["He like pizza.", "He likes pizza.", "He liking pizza."], 1),
  q("A1", "Boşluğu tamamla.", "This is ___ apple.", ["a", "an", "two"], 1),
  // A2
  q("A2", "Boşluğu tamamla.", "Yesterday I ___ to the cinema.", ["go", "went", "gone"], 1),
  q("A2", "Boşluğu tamamla.", "I'm ___ to visit my aunt tomorrow.", ["going", "go", "went"], 0),
  q("A2", "Boşluğu tamamla.", "This bag is cheaper ___ that one.", ["than", "then", "that"], 0),
  q("A2", "Boşluğu tamamla.", "How ___ water do you drink every day?", ["many", "much", "lot"], 1),
  q("A2", "Boşluğu tamamla.", "There isn't ___ milk in the fridge.", ["any", "some", "a"], 0),
  q("A2", "Boşluğu tamamla.", "You ___ park here. It's not allowed.", ["mustn't", "doesn't", "aren't"], 0),
  // B1
  q("B1", "Boşluğu tamamla.", "I ___ in this city since 2019.", ["live", "lived", "have lived"], 2),
  q("B1", "Boşluğu tamamla.", "If it rains tomorrow, we ___ at home.", ["will stay", "would stay", "stayed"], 0),
  q("B1", "Boşluğu tamamla.", "She was cooking when the phone ___.", ["rang", "rings", "has rung"], 0),
  q("B1", "Boşluğu tamamla.", "This book ___ by millions of people.", ["reads", "is read", "is reading"], 1),
  q("B1", "Boşluğu tamamla.", "I enjoy ___ to music in the evening.", ["listen", "to listen", "listening"], 2),
  q("B1", "Boşluğu tamamla.", "The woman ___ lives next door is a nurse.", ["who", "which", "whose"], 0),
  // B2
  q("B2", "Boşluğu tamamla.", "If I ___ more time, I would learn Spanish.", ["have", "had", "would have"], 1),
  q("B2", "Boşluğu tamamla.", "By the time we arrived, the film ___.", ["already started", "has already started", "had already started"], 2),
  q("B2", "Boşluğu tamamla.", "I wish I ___ speak French.", ["can", "could", "would"], 1),
  q("B2", "Boşluğu tamamla.", "He suggested ___ a taxi to the airport.", ["to take", "taking", "take"], 1),
  q("B2", "Boşluğu tamamla.", "___ being tired, she kept working.", ["Despite", "Because of", "Unless"], 0),
  q("B2", "Boşluğu tamamla.", "Hardly had she sat down ___ the phone rang.", ["than", "when", "then"], 1),
];

export const LEVELS = ["A1", "A2", "B1", "B2"] as const;
export const PASS = 4; // bir seviyeyi geçmek için 6 sorudan en az 4 doğru

/** Seviye bloklarındaki doğru sayılarından başlangıç düzeyini bulur. */
export function placeLevel(correctByLevel: Record<string, number>): "A1" | "A2" | "B1" | "B2" {
  let placed: (typeof LEVELS)[number] = "A1";
  for (let i = 0; i < LEVELS.length - 1; i++) {
    if ((correctByLevel[LEVELS[i]] || 0) >= PASS) placed = LEVELS[i + 1]; else break;
  }
  return placed;
}
