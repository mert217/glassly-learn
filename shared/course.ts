import type { Lesson, Unit, Word } from "./schema";
import { build } from "./builder";
import a1 from "./content/a1";
import a2 from "./content/a2";
import b1 from "./content/b1";
import b2 from "./content/b2";
const q = (prompt: string, sentence: string, options: string[], answer: number, explanation: string, listen = false) => ({ prompt, sentence, options, answer, explanation, listen });
const legacyUnits: Unit[] = [
  { id: 1, level: "A1", title: "İlk cümlenden başla", subtitle: "Tanış, kendini anlat, günlük hayatına İngilizce ekle.", color: "mint", icon: "hello" },
  { id: 2, level: "A2", title: "Dünyaya biraz daha açıl", subtitle: "Bir kahve söyle, yolunu bul, planlarından bahset.", color: "peach", icon: "world" },
  { id: 3, level: "B1", title: "Kendi hikâyeni anlat", subtitle: "Deneyimlerini paylaş ve fikirlerini bağla.", color: "blue", icon: "story" },
];
const legacyLessons: Lesson[] = [
  { id:"hello",unit:1,level:"A1",title:"Hello, world.",subtitle:"Tanışma ve selamlaşma",minutes:5,note:"İlk tanışmada “I'm…” ile adını, “I'm from…” ile nereli olduğunu söyleyebilirsin. “Nice to meet you” tanıştığına memnun olduğunu anlatır.",example:"Hi, I'm Deniz. I'm from Türkiye. Nice to meet you.",translation:"Merhaba, ben Deniz. Türkiye'denim. Tanıştığıma memnun oldum.",questions:[
    q("Boşluğu tamamla.","Hi, I ___ Deniz.",["is","am","are"],1,"I öznesi ile am kullanılır: I am Deniz. Kısaltması I'm Deniz."),
    q("“Tanıştığıma memnun oldum.” nasıl söylenir?","",["Nice to meet you.","See you tomorrow.","I'm fine."],0,"Nice to meet you, ilk tanıştığında kullanabileceğin bir ifadedir."),
    q("Dinle ve duyduğun ifadeyi seç.","Where are you from?",["Nerede çalışıyorsun?","Nerelisin?","Adın ne?"],1,"Where are you from? sorusu nereli olduğunu sorar.",true),
    q("Soruya uygun cevabı bul.","What's your name?",["I'm from Ankara.","My name is Ece.","Good evening."],1,"Adını söylemek için My name is… veya I'm… kullanabilirsin."),
  ]},
  { id:"about",unit:1,level:"A1",title:"This is me.",subtitle:"Kendini tanıtma",minutes:5,note:"He ve she ile is, we ve they ile are kullanılır. Yaşını söylemek için de be fiilini kullanırsın: I'm twenty.",example:"I'm a student. She is my friend. We are twenty.",translation:"Ben öğrenciyim. O benim arkadaşım. Biz yirmi yaşındayız.",questions:[
    q("Doğru fiili seç.","She ___ a teacher.",["am","is","are"],1,"She öznesi ile is kullanılır."),
    q("Cümleyi tamamla.","We ___ students.",["am","is","are"],2,"We öznesi ile are kullanılır."),
    q("“Ben yirmi yaşındayım.” hangisi?","",["I have twenty.","I am twenty.","I twenty years."],1,"Yaş belirtirken İngilizcede be fiili kullanılır: I am twenty."),
    q("Doğru olumsuz cümleyi seç.","",["He not a student.","He isn't a student.","He aren't a student."],1,"He is not, kısaltılarak He isn't olur."),
  ]},
  { id:"routine",unit:1,level:"A1",title:"A day in my life.",subtitle:"Günlük rutinler",minutes:6,note:"Geniş zamanda I/you/we/they ile fiilin yalın biçimi kullanılır. He/she/it ile çoğu fiile -s eklenir. Günlük alışkanlıklar için bu zamanı kullanabilirsin.",example:"I work from home. She drinks tea every morning.",translation:"Evden çalışıyorum. O her sabah çay içer.",questions:[
    q("Doğru fiili seç.","I ___ breakfast at eight.",["have","has","having"],0,"I öznesi ile fiilin yalın biçimi olan have kullanılır."),
    q("Cümleyi tamamla.","He ___ to school every day.",["go","goes","going"],1,"He ile go fiili goes olur."),
    q("“Her sabah” hangi ifade?","",["Every morning","Last morning","At night"],0,"Every morning her sabah demektir."),
    q("Doğru soru cümlesini seç.","",["Do you work here?","Does you work here?","You do work here?"],0,"You ile geniş zaman sorusunda Do kullanılır."),
  ]},
  { id:"home",unit:1,level:"A1",title:"Make yourself at home.",subtitle:"Ev ve çevrendeki eşyalar",minutes:5,note:"Tek bir şeyin varlığını there is, birden fazla şeyin varlığını there are ile anlatabilirsin. In içinde, on üstünde, under altında demektir.",example:"There is a book on the table. There are two chairs.",translation:"Masanın üzerinde bir kitap var. İki sandalye var.",questions:[
    q("Boşluğu tamamla.","There ___ a cat in the room.",["are","is","am"],1,"A cat tekil olduğu için there is kullanılır."),
    q("Doğru ifadeyi seç.","There ___ three windows.",["is","are","be"],1,"Three windows çoğul olduğu için there are kullanılır."),
    q("“Masanın altında” hangi ifade?","",["On the table","In the table","Under the table"],2,"Under, altında anlamına gelir."),
    q("Bir kitabı tarif et.","The book is ___ the shelf.",["on","at","to"],0,"Raf gibi bir yüzeyin üzeri için on kullanılır."),
  ]},
  { id:"cafe",unit:2,level:"A2",title:"A coffee, please.",subtitle:"Kafede sipariş verme",minutes:5,note:"Bir isteği nazikçe belirtmek için I'd like… diyebilirsin. Can I have…? da sipariş verirken kullanışlıdır. To go, paket anlamındadır.",example:"I'd like a latte, please. Can I have it to go?",translation:"Bir latte istiyorum, lütfen. Paket alabilir miyim?",questions:[
    q("Nazik bir sipariş seç.","",["Give coffee.","I'd like a coffee, please.","You coffee now."],1,"I'd like… nazikçe bir şey istediğini belirtir."),
    q("“Paket olsun, lütfen.” nasıl söylenir?","",["To go, please.","To come, please.","To sit, please."],0,"To go, yiyecek veya içeceğini yanında götürmek istediğini anlatır."),
    q("Boşluğu tamamla.","Can I ___ the menu, please?",["having","has","have"],2,"Can gibi modal fiillerden sonra fiilin yalın biçimi kullanılır."),
    q("Fiyat sorusunu bul.","",["How many is it?","How much is it?","How long is it?"],1,"How much is it? bir şeyin fiyatını sormak için kullanılır."),
  ]},
  { id:"directions",unit:2,level:"A2",title:"Find your way.",subtitle:"Şehirde yolunu bulma",minutes:6,note:"Yön tariflerinde go straight, turn left ve turn right ifadeleri sık kullanılır. Next to hemen yanında, opposite ise karşısında demektir.",example:"Go straight and turn left. The station is next to the bank.",translation:"Düz git ve sola dön. İstasyon bankanın hemen yanında.",questions:[
    q("“Sağa dön.” ifadesini seç.","",["Turn left.","Turn right.","Go back."],1,"Turn right sağa dön demektir."),
    q("Dinle ve anlamını seç.","Go straight.",["Düz git.","Sola dön.","Burada bekle."],0,"Go straight, yönünü değiştirmeden düz devam etmek demektir.",true),
    q("“Bankanın yanında” nasıl söylenir?","",["Next to the bank","Under the bank","Through the bank"],0,"Next to, hemen yanında anlamına gelir."),
    q("Nazikçe yol sor.","",["Excuse me, where is the station?","Station you where?","Where the station are?"],0,"Excuse me ile başlayıp where is…? ile bir yerin konumunu sorabilirsin."),
  ]},
  { id:"weekend",unit:2,level:"A2",title:"What's the plan?",subtitle:"Gelecek planları",minutes:6,note:"Önceden düşündüğün bir plan için am/is/are going to + fiil yapısını kullanabilirsin. Tonight bu gece, next week gelecek hafta demektir.",example:"I'm going to visit my family this weekend.",translation:"Bu hafta sonu ailemi ziyaret edeceğim.",questions:[
    q("Boşluğu tamamla.","I'm going to ___ dinner.",["cook","cooks","cooking"],0,"Going to yapısından sonra fiilin yalın biçimi gelir."),
    q("Doğru yardımcı fiili seç.","They ___ going to travel.",["is","am","are"],2,"They öznesi ile are going to kullanılır."),
    q("“Gelecek hafta” hangi ifade?","",["Last week","Next week","Every week"],1,"Next week gelecek hafta, last week geçen hafta demektir."),
    q("Plan sorusunu seç.","",["What are you going to do?","What you going do?","What is you going to do?"],0,"Soruda are yardımcı fiili you öznesinden önce gelir."),
  ]},
  { id:"yesterday",unit:2,level:"A2",title:"How was your day?",subtitle:"Geçmişte olanları anlatma",minutes:6,note:"Geçmişte bitmiş olaylar için past simple kullanılır. Düzenli fiiller çoğunlukla -ed alır; go → went gibi düzensiz fiiller ayrıca öğrenilir. Did ile sorularda fiil yalın olur.",example:"Yesterday I visited a friend. We went to a café.",translation:"Dün bir arkadaşımı ziyaret ettim. Bir kafeye gittik.",questions:[
    q("Cümleyi tamamla.","Yesterday I ___ a film.",["watch","watched","watching"],1,"Geçmiş zaman için watch fiili watched olur."),
    q("Go fiilinin geçmiş zamanı hangisi?","",["Goed","Gone","Went"],2,"Go düzensiz bir fiildir; past simple biçimi went'tir."),
    q("Doğru soru cümlesini seç.","",["Did you enjoy it?","Did you enjoyed it?","Do you enjoyed it?"],0,"Did ile sorularda ana fiil yalın biçimde kullanılır."),
    q("“Dün” hangi kelime?","",["Tomorrow","Yesterday","Tonight"],1,"Yesterday dün, tomorrow yarın demektir."),
  ]},
  { id:"experiences",unit:3,level:"B1",title:"Have you ever…?",subtitle:"Deneyimlerini paylaşma",minutes:7,note:"Zamanını belirtmeden yaşam deneyimlerinden bahsederken have/has + past participle yapısını kullanabilirsin. Ever sorularda 'hiç', never ise 'hiç … değil' anlamını verir.",example:"Have you ever been to London? I've never tried surfing.",translation:"Hiç Londra'da bulundun mu? Hiç sörf yapmayı denemedim.",questions:[
    q("Doğru yardımcı fiili seç.","___ you ever tried sushi?",["Did","Have","Are"],1,"Have you ever…? yaşam deneyimlerini sormanın bir yoludur."),
    q("Boşluğu tamamla.","She has ___ to Italy.",["be","was","been"],2,"Be fiilinin past participle biçimi been'dir."),
    q("“Hiç denemedim.” anlamını seç.","",["I've never tried it.","I've always tried it.","I'm trying it."],0,"Never, deneyimin olmadığını belirtir."),
    q("Zamanı belli olan cümleyi tamamla.","I ___ London in 2022.",["visited","have visited","visiting"],0,"In 2022 gibi bitmiş, belirli bir zamanla past simple kullanılır."),
  ]},
  { id:"opinions",unit:3,level:"B1",title:"Here's what I think.",subtitle:"Fikrini ifade etme",minutes:6,note:"Fikrini I think… veya In my opinion… ile sunabilirsin. Katılmadığını yumuşakça ifade etmek için I see your point, but… diyebilirsin.",example:"I think learning a language takes practice. I see your point, but I prefer studying in the morning.",translation:"Bence dil öğrenmek pratik gerektirir. Ne demek istediğini anlıyorum, ama sabah çalışmayı tercih ediyorum.",questions:[
    q("Fikir bildiren ifadeyi seç.","",["In my opinion, it's useful.","Where is the book?","At seven o'clock."],0,"In my opinion, kişisel görüşünü sunar."),
    q("Nazikçe farklı düşündüğünü belirt.","",["You're always wrong.","I see your point, but I disagree.","No, never speak."],1,"Bu ifade karşı tarafı dinlediğini gösterip farklı görüşünü belirtir."),
    q("Boşluğu tamamla.","I prefer tea ___ coffee.",["than","from","to"],2,"Prefer A to B yapısı A'yı B'ye tercih etmek demektir."),
    q("Gerekçe bildiren kelimeyi seç.","I enjoy reading ___ it helps me relax.",["because","but","although"],0,"Because, bir düşüncenin nedenini açıklar."),
  ]},
  { id:"advice",unit:3,level:"B1",title:"A little advice.",subtitle:"Tavsiye verme ve olasılık",minutes:7,note:"Should + fiil ile tavsiye verebilirsin. Might + fiil bir olasılığı belirtir. Bu yapılardan sonra fiilin yalın biçimi kullanılır.",example:"You should take a break. It might rain later.",translation:"Bir mola vermelisin. Daha sonra yağmur yağabilir.",questions:[
    q("Boşluğu tamamla.","You should ___ more water.",["drink","drinks","drinking"],0,"Should'dan sonra fiilin yalın biçimi olan drink gelir."),
    q("Olasılık bildiren cümleyi seç.","",["It might rain.","It always rains.","It rained yesterday."],0,"Might bir şeyin mümkün olduğunu, kesin olmadığını belirtir."),
    q("Olumsuz tavsiyeyi tamamla.","You ___ stay up so late.",["shouldn't","might to","don't should"],0,"Should not / shouldn't bir şeyi yapmamanı tavsiye eder."),
    q("Yorgun bir arkadaşına uygun tavsiyeyi seç.","",["You should get some rest.","You should run all night.","You should never sleep."],0,"Get some rest, biraz dinlen anlamına gelir."),
  ]},
  { id:"stories",unit:3,level:"B1",title:"Tell me a story.",subtitle:"Cümlelerini birbirine bağla",minutes:7,note:"While aynı anda süren olayları, when bir olayın olduğu anı, although ise karşıtlığı bağlayabilir. Bir hikâyede past continuous arka plandaki süreci anlatır.",example:"While I was walking home, it started to rain. Although I got wet, I enjoyed the walk.",translation:"Eve yürürken yağmur yağmaya başladı. Islanmama rağmen yürüyüşten keyif aldım.",questions:[
    q("Devam eden olayı tamamla.","I was ___ when you called.",["cook","cooked","cooking"],2,"Past continuous: was/were + fiil-ing."),
    q("Karşıtlık bildiren kelimeyi seç.","___ it was cold, we went outside.",["Although","Because","So"],0,"Although, beklentinin aksine bir durum olduğunu anlatır."),
    q("Aynı anda süren iki olayı bağla.","I was reading ___ she was studying.",["while","because","so"],0,"While, aynı zamanda devam eden iki eylemi bağlar."),
    q("Hikâyede olay sırasını belirten ifade hangisi?","",["First, then, finally","Red, blue, green","Here, there, everywhere"],0,"First önce, then sonra, finally son olarak anlamına gelir."),
  ]},
];
const rawWords = [
 ["hello","merhaba","Hello, I'm Deniz.","Tanışma"],["meet","tanışmak","Nice to meet you.","Tanışma"],["friend","arkadaş","She is my friend.","Tanışma"],["from","-den / -dan","I'm from Türkiye.","Tanışma"],
 ["student","öğrenci","I'm a student.","Günlük yaşam"],["morning","sabah","I drink tea every morning.","Günlük yaşam"],["breakfast","kahvaltı","I have breakfast at eight.","Günlük yaşam"],["home","ev","I work from home.","Günlük yaşam"],
 ["table","masa","The book is on the table.","Ev ve çevre"],["shelf","raf","It's on the shelf.","Ev ve çevre"],["under","altında","The cat is under the table.","Ev ve çevre"],["window","pencere","There are two windows.","Ev ve çevre"],
 ["please","lütfen","A coffee, please.","Şehirde"],["menu","menü","Can I have the menu?","Şehirde"],["straight","düz / dosdoğru","Go straight.","Şehirde"],["opposite","karşısında","The café is opposite the bank.","Şehirde"],
 ["visit","ziyaret etmek","I'm going to visit my family.","Planlar"],["travel","seyahat etmek","They are going to travel.","Planlar"],["yesterday","dün","I visited a friend yesterday.","Planlar"],["tomorrow","yarın","See you tomorrow.","Planlar"],
 ["ever","hiç","Have you ever tried sushi?","Deneyimler"],["never","hiç / asla","I've never tried surfing.","Deneyimler"],["experience","deneyim","It was a good experience.","Deneyimler"],["prefer","tercih etmek","I prefer tea to coffee.","Deneyimler"],
 ["opinion","görüş / fikir","In my opinion, it's useful.","Fikirler"],["because","çünkü","I read because it helps me relax.","Fikirler"],["although","-e rağmen","Although it was cold, we went out.","Fikirler"],["agree","aynı fikirde olmak","I agree with you.","Fikirler"],
 ["advice","tavsiye","Thank you for your advice.","Hikâyeler"],["rest","dinlenme / dinlenmek","You should get some rest.","Hikâyeler"],["while","-iken","I was reading while she was studying.","Hikâyeler"],["finally","sonunda / son olarak","Finally, we arrived home.","Hikâyeler"],
];
const legacyLevel: Record<string, string> = { "Tanışma": "A1", "Günlük yaşam": "A1", "Ev ve çevre": "A1", "Şehirde": "A2", "Planlar": "A2", "Deneyimler": "B1", "Fikirler": "B1", "Hikâyeler": "B1" };
const legacyWords: Word[] = rawWords.map(([en,tr,example,category])=>({id:en,en,tr,example,category,level:legacyLevel[category]||"A1"}));

// Yeni içerik: shared/content/*.ts dosyalarındaki ders verisinden üretilir.
// Mevcut 12 ders kimlikleriyle birlikte korunur; öğrencilerin ilerlemesi bozulmaz.
const gen = build([a1, a2, b1, b2], 4);
const order = ["A1", "A2", "B1", "B2"];
export const units: Unit[] = order.flatMap(lv => [...legacyUnits.filter(u => u.level === lv), ...gen.units.filter(u => u.level === lv)]);
export const lessons: Lesson[] = units.flatMap(u => [...legacyLessons, ...gen.lessons].filter(l => l.unit === u.id));
const seen = new Set(legacyWords.map(w => w.id.toLowerCase()));
export const words: Word[] = [...legacyWords, ...gen.cards.filter(c => { const k = c.id.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })];
export const levels = order;
export const scenarios = [
 {id:"cafe",title:"Küçük bir kahve molası",subtitle:"Bir kahve sipariş et ve sohbeti sürdür.",level:"A1",prompt:"You are the barista in a friendly cafe. Start by asking what I would like to drink.",starter:"Hi! Welcome to our café. What would you like to drink?"},
 {id:"travel",title:"Bir sonraki durak: Londra",subtitle:"Yol sor, bilet al, kendini anlat.",level:"A2",prompt:"You are a helpful local near a train station. Help me find my way and practise asking for directions.",starter:"Hello! You look a little lost. Where would you like to go?"},
 {id:"interview",title:"İlk iş görüşmen",subtitle:"Deneyimlerini ve hedeflerini anlat.",level:"B1",prompt:"You are a friendly interviewer. Ask one question at a time about my skills and experiences.",starter:"Thanks for coming in today. Could you tell me a little about yourself?"},
 {id:"daily",title:"Sadece sohbet edelim",subtitle:"Günün nasıl geçti? İngilizce anlat.",level:"A1",prompt:"Have a friendly everyday conversation about my day. Ask one simple question at a time.",starter:"Hi! It's good to see you. How is your day going?"},
];
