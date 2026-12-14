import { useEffect, useMemo, useRef, useState } from "react";
import { QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { Router, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { ArrowDownToLine, ArrowLeft, ArrowRight, AudioLines, BookOpen, Check, CheckCheck, ChevronDown, ChevronRight, CircleHelp, Clock3, Coffee, Flame, Globe2, ClipboardCheck, GraduationCap, Headphones, History, House, Layers3, Lock, LogIn, LogOut, Menu, MessageCircle, Mic, RotateCcw, Send, Settings2, Sparkles, Star, Target, Volume2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Lesson, Profile } from "@shared/schema";
import { lessons, scenarios, units, words, levels } from "@shared/course";
import { placement, placeLevel, DONT_KNOW, PASS } from "@shared/placement";
import { GUEST_LESSONS, GUEST_WORDS } from "@shared/guest";
import { canSpeakFromServer } from "@shared/tts";
import { apiRequest, queryClient } from "@/lib/queryClient";

const nav: [string,string,LucideIcon][] = [["/","Bugün",House],["/path","Öğrenme yolu",BookOpen],["/words","Kelime kartları",Layers3],["/coach","Konuşma koçu",MessageCircle],["/history","Çalışma geçmişi",History]];
const empty: Profile={id:"",name:"Öğrenci",level:"A1",goal:15,placed:true,completed:[],reviews:[],streak:0,minutesToday:0,loggedIn:true,progressScope:"preview"};
const errText=(e:unknown)=>{const s=e instanceof Error?e.message:String(e);try{return JSON.parse(s.slice(s.indexOf("{"))).message||"İşlem tamamlanamadı.";}catch{return "Bağlantı kurulamadı. Lütfen tekrar dene.";}};
let bestVoice:SpeechSynthesisVoice|null=null;
function pickVoice(){
  // Cihazdaki en doğal İngilizce sesi seç: sinirsel/online sesler önde, robotik (eSpeak, compact) sesler sonda.
  const vs=window.speechSynthesis.getVoices().filter(v=>/^en([-_]|$)/i.test(v.lang));
  if(!vs.length)return null;
  const score=(v:SpeechSynthesisVoice)=>{
    const n=`${v.name} ${v.voiceURI}`.toLowerCase();let x=0;
    if(/natural|neural|premium|enhanced|online|studio|wavenet/.test(n))x+=60;
    if(/google (us|uk) english/.test(n))x+=45;
    if(/samantha|ava\b|allison|susan|serena|daniel|karen|moira|tessa|zoe|jenny|aria|guy|sonia|libby|ryan|emma|brian/.test(n))x+=35;
    if(/network/.test(n))x+=25;
    if(/en[-_]us/i.test(v.lang))x+=12;else if(/en[-_]gb/i.test(v.lang))x+=8;
    if(!v.localService)x+=6;
    if(/espeak|compact|festival|pico|robot|zira|david|mark\b/.test(n))x-=80;
    return x;
  };
  return vs.slice().sort((a,b)=>score(b)-score(a))[0];
}
if(typeof window!=="undefined"&&"speechSynthesis" in window){
  const load=()=>{bestVoice=pickVoice();};load();
  window.speechSynthesis.addEventListener?.("voiceschanged",load);
}
let audioNow:HTMLAudioElement|null=null;
// Ders metinlerini sunucudaki doğal sesle çalar; olmazsa (ya da koç yanıtları gibi serbest metinlerde) cihazın sesine döner.
function speak(text:string,onError:(s:string)=>void) {
  if(canSpeakFromServer(text)){
    try{
      audioNow?.pause();
      if("speechSynthesis" in window)window.speechSynthesis.cancel();
      const a=new Audio(`/api/tts?t=${encodeURIComponent(text.trim())}`);
      audioNow=a;
      const fallback=()=>{if(audioNow===a){audioNow=null;speakDevice(text,onError);}};
      a.addEventListener("error",fallback);
      a.play().catch(e=>{if((e as DOMException)?.name!=="AbortError")fallback();});
      return;
    }catch{/* cihaz sesine dön */}
  }
  audioNow?.pause();audioNow=null;
  speakDevice(text,onError);
}
function speakDevice(text:string,onError:(s:string)=>void) {
  if(!("speechSynthesis" in window)){onError("Bu tarayıcı sesli okumayı desteklemiyor.");return;}
  try {
    window.speechSynthesis.cancel();
    const s=new SpeechSynthesisUtterance(text);
    const v=bestVoice||pickVoice();
    if(v){s.voice=v;s.lang=v.lang;}else s.lang="en-US";
    s.rate=.9;s.pitch=1;
    s.onerror=e=>{if((e as SpeechSynthesisErrorEvent).error==="canceled"||(e as SpeechSynthesisErrorEvent).error==="interrupted")return;onError("Ses çalınamadı. Cihazının ses ayarlarını kontrol et.");};
    window.speechSynthesis.speak(s);
  }catch{onError("Sesli okuma şu anda kullanılamıyor.");}
}
function Btn({children,onClick,kind="",disabled=false,test="button-action",type="button"}:{children:React.ReactNode;onClick?:()=>void;kind?:string;disabled?:boolean;test?:string;type?:"button"|"submit"}) {return <button type={type} data-testid={test} className={`btn ${kind}`} disabled={disabled} onClick={onClick}>{children}</button>;}
function Meter({value=0}:{value?:number}){return <div className="meter"><span style={{width:`${Math.max(0,Math.min(100,value))}%`}}/></div>;}
function AppBody(){
  const [path,go]=useLocation();
  const [menu,setMenu]=useState(false);
  const [lesson,setLesson]=useState<Lesson|null>(null);
  const [install,setInstall]=useState(false);
  const [notice,setNotice]=useState("");
  const [placeOpen,setPlaceOpen]=useState(false);
  const [welcome,setWelcome]=useState(true);
  const [login,setLogin]=useState("");
  const [installPrompt,setInstallPrompt]=useState<any>(null);
  const installed=/; wv\)/.test(navigator.userAgent)||window.matchMedia("(display-mode: standalone)").matches||(navigator as any).standalone===true;
  useEffect(()=>{const fn=(e:Event)=>{e.preventDefault();setInstallPrompt(e);};window.addEventListener("beforeinstallprompt",fn);return()=>window.removeEventListener("beforeinstallprompt",fn);},[]);
  async function installNow(){if(!installPrompt)return;installPrompt.prompt();try{await installPrompt.userChoice;}catch{}setInstallPrompt(null);setInstall(false);}
  const profile=useQuery<Profile>({queryKey:["/api/profile"],queryFn:async()=> (await apiRequest("GET","/api/profile")).json()});
  const p=profile.data||empty;
  const openLesson=(l:Lesson)=>{if(!p.loggedIn&&p.completed.length>=GUEST_LESSONS&&!p.completed.some(c=>c.lesson===l.id)){setLogin("Bir ders tamamladın, harika başladın. Devam etmek ve ilerlemeni kaydetmek için Glassly ile giriş yap.");return;}setLesson(l);};
  useEffect(()=>{if(p.loggedIn&&login)setLogin("");},[p.loggedIn]);
  const next=lessons.find(l=>l.level===p.level&&!p.completed.some(c=>c.lesson===l.id))||lessons.find(l=>!p.completed.some(c=>c.lesson===l.id))||lessons[0];
  useEffect(()=>{setMenu(false);window.scrollTo(0,0);document.title=`Chit · ${nav.find(n=>n[0]===path)?.[1]||"Ayarlar"}`;},[path]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(""),6500);return()=>clearTimeout(t);},[notice]);
  const navigate=(s:string)=>{go(s);setMenu(false);};
  return <div className="app">
    {menu&&<button aria-label="Menüyü kapat" className="scrim" onClick={()=>setMenu(false)}/>}
    <aside className={`sidebar ${menu?"open":""}`}>
      <button className="wordmark" data-testid="link-brand" onClick={()=>navigate("/")}><img src="/logo.png" alt="Chit" className="wordmark-img"/><span>İngilizce, hayatın içinde.</span></button>
      <div className="course-switch"><span className="language-icon"><Globe2 size={19}/></span><span>İngilizce öğreniyorum<small>Türkçe anlatımlı</small></span><ChevronDown size={14}/></div>
      <p className="nav-caption">ÇALIŞMA ALANIN</p>
      <nav aria-label="Ana menü">{nav.map(([url,label,Icon])=><button key={url} data-testid={`nav-${url==="/"?"today":url.slice(1)}`} className={`nav-item ${path===url?"active":""}`} onClick={()=>navigate(url)} aria-current={path===url?"page":undefined}><Icon size={19}/><span>{label}</span>{url==="/coach"&&<span className="tiny-badge">AI</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="pocket"><span className="pocket-icon"><ArrowDownToLine size={20}/></span><h3>Chit hep yanında.</h3><p>Telefonunda ya da bilgisayarında, kaldığın yerden öğren.</p><button data-testid="button-install" onClick={()=>setInstall(true)}>Cihazına ekle <ArrowRight size={15}/></button></div>
      <button className={`nav-item ${path==="/settings"?"active":""}`} data-testid="nav-settings" onClick={()=>navigate("/settings")}><Settings2 size={19}/>Ayarlar</button>
      <div className="learner"><span className="avatar">{p.name.slice(0,1).toLocaleUpperCase("tr")}</span><div><strong>{p.name}</strong><small>Her gün, biraz daha ileri.</small></div><button aria-label="Profil ayarları" data-testid="button-profile" onClick={()=>navigate("/settings")}><ChevronRight size={17}/></button></div></div>
    </aside>
    <nav className="tabbar" aria-label="Alt menü">{nav.map(([url,label,Icon])=><button key={url} data-testid={`tab-${url==="/"?"today":url.slice(1)}`} className={`tab ${path===url?"active":""}`} onClick={()=>navigate(url)} aria-current={path===url?"page":undefined}><Icon size={22}/><span>{({"/":"Bugün","/path":"Harita","/words":"Kartlar","/coach":"Koç","/history":"Geçmiş"} as Record<string,string>)[url]}</span></button>)}</nav>
    <div className="workspace"><header className="topbar"><div><button className="mobile-menu icon-btn" aria-label="Menüyü aç" data-testid="button-menu" onClick={()=>setMenu(!menu)}><Menu size={22}/></button><span className="breadcrumb">Çalışma alanın <ChevronRight size={13}/><strong>{nav.find(n=>n[0]===path)?.[1]||"Ayarlar"}</strong></span></div><div className="top-meta"><span className="streak-pill" title="Ardışık çalışma günün"><Flame size={17}/><strong data-testid="text-streak">{p.streak}</strong><span>gün</span></span><button className="level-pill" data-testid="button-level" onClick={()=>navigate("/settings")}><span>{p.level}</span> İngilizce <ChevronDown size={13}/></button></div></header>
    <main>
      {profile.isLoading?<div className="loading" role="status"><div className="skeleton"/><div className="skeleton short"/>Çalışma alanın hazırlanıyor…</div>:profile.isError?<div className="empty-state"><Globe2/><h2>Çalışma alanına bağlanamadık.</h2><p>İlerlemeni göstermek için bağlantı gerekiyor.</p><Btn onClick={()=>profile.refetch()} test="button-retry">Tekrar dene</Btn></div>:<>
      {path==="/"&&<><div className="page-heading"><div><p className="eyebrow">KÜÇÜK ADIMLAR, YENİ DÜNYALAR</p><h1>Bugün kendine bir iyilik yap.</h1><p>Biraz İngilizce, biraz özgüven. Kaldığımız yerden devam edelim.</p></div><span className="date-label">{new Date().toLocaleDateString("tr-TR",{day:"numeric",month:"long",weekday:"long"})}</span></div>
      <div className="home-grid"><div className="home-main">
        <section className="hero-card"><div className="hero-copy"><span className="capsule"><span/> GÜNÜN KONUŞMA PRATİĞİ</span><h2>Bir kahveyle<br/>başlasın sohbet.</h2><p>“A coffee, please.” ile başla.<br/>Gerisini birlikte getiririz.</p><Btn onClick={()=>navigate("/coach")} test="button-hero-coach">Hadi, konuşalım <ArrowRight size={17}/></Btn><div className="hero-foot"><Headphones size={15}/> Gerçek hayat senaryoları · Kendi hızında</div></div><img src="cafe.webp" alt="Sakin bir kafe, masada bir fincan kahve ve açık defter" className="cafe-image"/></section>
        <section className="continue-section"><div className="section-heading"><h2>Günün dersi</h2><button className="text-btn" data-testid="link-all-lessons" onClick={()=>navigate("/path")}>Öğrenme yolum <ArrowRight size={15}/></button></div><button className="next-lesson" data-testid="button-next-lesson" onClick={()=>openLesson(next)}><span className="lesson-cover"><BookOpen size={27}/><small>{next.level}</small></span><div><span className="eyebrow">ÜNİTE {next.unit} · {next.level} İNGİLİZCE</span><h3>{next.title}</h3><p>{next.subtitle}</p><span className="muted small"><Clock3 size={13}/> {next.minutes} dk <span className="separator">·</span> {next.questions.length} kısa alıştırma</span></div><span className="round-arrow"><ArrowRight size={20}/></span></button></section>
        {!installed&&<section className="apk-card" data-testid="phone-card"><span className="feature-icon mint"><ArrowDownToLine size={22}/></span><div><h3>Chit cebinde olsun.</h3><p>Telefonunun ana ekranına ekle, uygulama gibi tek dokunuşla aç.</p></div><button className="apk-link" data-testid="button-phone-install" onClick={()=>setInstall(true)}><ArrowDownToLine size={17}/> Telefonuma yükle</button></section>}
        <section><div className="section-heading"><h2>Bugün nasıl çalışmak istersin?</h2></div><div className="practice-grid"><button className="practice-card" data-testid="button-practice-words" onClick={()=>navigate("/words")}><span className="feature-icon mint"><Layers3 size={24}/></span><h3>Bir kelime, bir kapı.</h3><p>Kartlarını çevir, dinle,<br/>yeni kelimelere yer aç.</p><span className="card-bottom">Kelime çalış <ArrowRight size={16}/></span></button><button className="practice-card" data-testid="button-practice-listen" onClick={()=>openLesson(lessons[0])}><span className="feature-icon peach"><AudioLines size={24}/></span><h3>Önce kulak ver.</h3><p>Kısa cümleleri dinle,<br/>İngilizcenin ritmini yakala.</p><span className="card-bottom">Dinleyerek öğren <ArrowRight size={16}/></span></button></div></section>
      </div><aside className="right-rail"><Quests p={p}/><section className="goal-card"><div className="section-heading"><h2>Bugünkü hedefin</h2><Target size={18}/></div><div className="goal-ring" style={{"--progress":`${Math.min(100,p.minutesToday/p.goal*100)}%`} as React.CSSProperties}><div><strong data-testid="text-minutes">{p.minutesToday}<small> / {p.goal}</small></strong><span>dakika</span></div></div><h3>{p.minutesToday>=p.goal?"Kendine verdiğin sözü tuttun.":"Her dakika bir adım."}</h3><p>{p.minutesToday>=p.goal?"Bugünkü hedef tamam. İstersen devam et.":"Bir kısa dersle güzel bir başlangıç yap."}</p><Week p={p}/></section>
      <section className="level-card"><div className="level-card-top"><span className="level-square">{p.level}</span><div><strong>{p.level==="A1"?"Temelleri atıyoruz":p.level==="A2"?"Dünyaya açılıyoruz":p.level==="B1"?"Hikâyeni anlatıyoruz":"Akıcılığa yaklaşıyoruz"}</strong><small>Seçtiğin çalışma düzeyi</small></div></div><div className="progress-label"><span>Öğrenme yolun</span><strong>{p.completed.length} / {lessons.length} ders</strong></div><Meter value={p.completed.length/lessons.length*100}/><button className="text-btn" data-testid="link-progress" onClick={()=>navigate("/path")}>Yolculuğunu gör <ArrowRight size={15}/></button></section>
      <WordOfDay level={p.level} notice={setNotice}/>
      <p className="rail-note"><Sparkles size={14}/> Kendi hızında öğren. Kendinle yarış.</p></aside></div>
      <footer className="home-footer"><span>İngilizce bir ders değil, yeni bir alışkanlık.</span><span>Chit ile, adım adım.</span><span><a href="/gizlilik/">Gizlilik</a> · <a href="/kvkk/">KVKK</a></span></footer></>}
      {path==="/path"&&<PathMap key={p.level} p={p} next={next} start={openLesson} notice={setNotice}/>}
      {path==="/words"&&<Words p={p} notice={setNotice} onLogin={()=>setLogin("5 kelime çalıştın. Devam etmek ve kelimelerini kaydetmek için Glassly ile giriş yap.")}/>}
      {path==="/coach"&&<Coach notice={setNotice}/>}
      {path==="/history"&&<><PageHead eyebrow="EMEĞİN GÖRÜNÜR OLSUN" title="Küçük adımların birikiyor." text="Tamamladığın dersler ve kelime tekrarların burada."/><div className="history-stats"><div><BookOpen/><strong>{p.completed.length}</strong><span>tamamlanan ders</span></div><div><Layers3/><strong>{p.reviews.filter(r=>r.known).length}</strong><span>bildiğin kelime</span></div><div><Flame/><strong>{p.streak}</strong><span>günlük seri</span></div></div><section className="history-panel"><div className="section-heading"><h2>Ders geçmişin</h2><span className="small muted">En güncel kayıtlar</span></div>{p.completed.length===0?<div className="empty-state"><BookOpen size={36}/><h3>İlk sayfa henüz boş.</h3><p>Bir ders tamamla, yolculuğun burada görünmeye başlasın.</p><Btn onClick={()=>openLesson(next)} test="button-history-start">İlk dersime başla <ArrowRight size={16}/></Btn></div>:p.completed.slice().reverse().map(c=>{
        const lesson=lessons.find(l=>l.id===c.lesson);
        return <button className="lesson-row" data-testid={`history-${c.lesson}`} key={c.id} disabled={!lesson} onClick={()=>lesson&&openLesson(lesson)}><span className="lesson-number done"><CheckCheck size={20}/></span><div><h3>{lesson?.title??"Artık sunulmayan ders"}</h3><p>{new Date(c.day+"T12:00:00").toLocaleDateString("tr-TR",{day:"numeric",month:"long",year:"numeric"})} · Son çalışma: {Math.max(1,Math.round(c.seconds/60))} dk</p></div><span className="score-badge">%{c.score}</span><RotateCcw size={17}/></button>;
      })}</section><p className="disclosure">Tekrar çalıştığında dersin en iyi puanı ve son çalışma süresi saklanır.{p.progressScope==="account"?" Glassly hesabınla giriş yaptığın cihazlarda ilerlemeni görebilirsin.":" İlerlemen bu tarayıcıya bağlı."}</p></>}
      {path==="/settings"&&<Settings key={JSON.stringify([p.id,p.level,p.loggedIn])} p={p} notice={setNotice} install={()=>setInstall(true)} placement={()=>setPlaceOpen(true)} onLogin={()=>setLogin("İlerlemeni kaydetmek için Glassly ile giriş yap.")}/>}
      {!["/","/path","/words","/coach","/history","/settings"].includes(path)&&<div className="empty-state"><h1>Bu sayfa burada değil.</h1><Btn onClick={()=>navigate("/")}>Bugüne dön</Btn></div>}
      </>}
    </main></div>
    {lesson&&<LessonDialog lesson={lesson} close={()=>setLesson(null)} notice={setNotice} guest={!p.loggedIn} onLogin={()=>{setLesson(null);setLogin("İlerlemeni kaydetmek için Glassly ile giriş yap.");}}/>}
    {login&&<LoginModal reason={login} close={()=>setLogin("")} notice={setNotice}/>}
    {profile.data&&!profile.data.placed&&welcome&&!placeOpen&&<Welcome p={p} start={()=>setPlaceOpen(true)} close={()=>setWelcome(false)} notice={setNotice}/>}
    {placeOpen&&<PlacementTest p={p} close={()=>{setPlaceOpen(false);setWelcome(false);}} notice={setNotice}/>}
    {install&&<div className="modal-backdrop" onClick={()=>setInstall(false)}><section className="modal install-modal" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={e=>e.stopPropagation()}><button className="close-btn" aria-label="Kapat" data-testid="button-install-close" onClick={()=>setInstall(false)}><X/></button><span className="feature-icon mint"><ArrowDownToLine/></span><h2 id="install-title">Chit’i telefonuna ekle.</h2><p>İndirme dosyası yok. Chit’i tarayıcıdan ana ekrana ekliyorsun, sonra uygulama gibi açılıyor.</p>{installPrompt&&<Btn onClick={installNow} test="button-install-now"><ArrowDownToLine size={17}/> Şimdi yükle</Btn>}<div className="install-step"><strong>Android · Chrome</strong><p>Sağ üstteki <b>⋮</b> menüsü → <b>Ana ekrana ekle</b> (Add to Home screen) → <b>Yükle</b> (Install)</p></div><div className="install-step"><strong>iPhone / iPad · Safari</strong><p><b>Paylaş</b> düğmesi (Share) → aşağı kaydır → <b>Ana Ekrana Ekle</b> (Add to Home Screen) → <b>Ekle</b></p><p className="muted apk-note">iPhone’da bu adım sadece Safari’de çalışır. Chrome’dan açtıysan bağlantıyı Safari’de aç.</p></div><div className="install-step"><strong>Bilgisayar · Chrome / Edge</strong><p>Adres çubuğundaki yükleme simgesini veya tarayıcı menüsündeki <b>Yükle</b> (Install) seçeneğini kullan.</p></div><p className="disclosure">İlerleme ve AI için internet gerekir. Kurulum seçeneği önizleme penceresinde görünmeyebilir; kalıcı site adresinden dene.</p><Btn onClick={()=>setInstall(false)} test="button-install-ok">Tamam</Btn></section></div>}
    {notice&&<div className="toast" role="status" data-testid="status-notice">{notice}<button aria-label="Bildirimi kapat" onClick={()=>setNotice("")}><X size={16}/></button></div>}
  </div>;
}
const availLevels = levels.filter(lv=>lessons.some(l=>l.level===lv));
const levelNote: Record<string,string> = {
  A1: "Temelden başlıyoruz. Tüm üniteler sana açık; sırayla ilerlemeni öneririz.",
  A2: "A1 konularını biliyorsun. A2'den devam ediyoruz; A1 dersleri istersen tekrar için açık.",
  B1: "Günlük İngilizceyi rahat kullanıyorsun. B1'den devam ediyoruz; önceki dersler tekrar için açık.",
  B2: "İleri düzeydesin. B2'den devam ediyoruz; önceki tüm dersler tekrar için açık.",
};
function Welcome({p,start,close,notice}:{p:Profile;start:()=>void;close:()=>void;notice:(s:string)=>void}){
  const skip=useMutation({mutationFn:async()=>(await apiRequest("PATCH","/api/profile",{name:p.name,level:"A1",goal:p.goal,placed:true})).json(),onSuccess:()=>{queryClient.invalidateQueries({queryKey:["/api/profile"]});close();},onError:e=>notice(errText(e))});
  return <div className="modal-backdrop"><section className="modal install-modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title"><button className="close-btn" aria-label="Kapat" data-testid="button-welcome-close" onClick={close}><X/></button><span className="feature-icon mint"><ClipboardCheck/></span><h2 id="welcome-title">Önce seviyeni belirleyelim.</h2><p>{placement.length} kısa soru, yaklaşık 3 dakika. Bildiğin konuları tekrar etmeden, tam sana uygun yerden başlarsın. Emin olmadığın sorularda “Bilmiyorum” demekten çekinme; tahmin etmek sonucu bozar.</p><Btn onClick={start} test="button-placement-start">Seviye testine başla <ArrowRight size={16}/></Btn><Btn kind="secondary" onClick={()=>skip.mutate()} disabled={skip.isPending} test="button-placement-skip">Sıfırdan başla (A1)</Btn></section></div>;
}
function PlacementTest({p,close,notice}:{p:Profile;close:()=>void;notice:(s:string)=>void}){
  const qs=useMemo(()=>placement.filter(q=>availLevels.includes(q.level)).map(q=>{const idx=q.options.map((_,k)=>k);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]];}return {...q,options:[...idx.map(k=>q.options[k]),DONT_KNOW],answer:idx.indexOf(q.answer)};}),[]);
  const [i,setI]=useState(0);const [choice,setChoice]=useState<number|null>(null);const [correct,setCorrect]=useState<Record<string,number>>({});const [result,setResult]=useState<string|null>(null);
  const save=useMutation({mutationFn:async(level:string)=>(await apiRequest("PATCH","/api/profile",{name:p.name,level,goal:p.goal,placed:true})).json(),onSuccess:(_r,level)=>{setResult(level);queryClient.invalidateQueries({queryKey:["/api/profile"]});},onError:e=>notice(errText(e))});
  const q=qs[i];
  useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!save.isPending)close();};window.addEventListener("keydown",fn);return()=>window.removeEventListener("keydown",fn);},[close,save.isPending]);
  function next(){
    if(choice===null||save.isPending)return;
    const c={...correct,[q.level]:(correct[q.level]||0)+(choice===q.answer?1:0)};
    setCorrect(c);
    const blockEnd=(i+1)%6===0;
    if(i===qs.length-1||(blockEnd&&c[q.level]<PASS)){const lv=placeLevel(c);save.mutate(availLevels.includes(lv)?lv:availLevels[availLevels.length-1]);}
    else{setI(i+1);setChoice(null);}
  }
  return <div className="modal-backdrop"><section className="modal lesson-modal" role="dialog" aria-modal="true" aria-labelledby="placement-title">
    <div className="lesson-modal-top"><span>SEVİYE TESTİ</span><button className="icon-btn" data-testid="button-placement-close" aria-label="Testi kapat" onClick={close}><X size={22}/></button></div>
    <Meter value={result?100:i/qs.length*100}/>
    {result?<div className="result"><span className="result-icon"><ClipboardCheck size={36}/></span><p className="eyebrow">SEVİYEN BELLİ OLDU</p><h2 id="placement-title">Başlangıç düzeyin: {result}</h2><p>{levelNote[result]}</p><span className="saved-note"><Check size={15}/> Seviyen kaydedildi</span><Btn onClick={close} test="button-placement-done">Öğrenmeye başla <ArrowRight size={16}/></Btn></div>
    :<><div className="question-area"><p className="eyebrow">{q.level} · SORU {i%6+1} / 6</p><h2 id="placement-title">{q.prompt}</h2>{q.sentence&&<p className="question-sentence">{q.sentence}</p>}<div className="options">{q.options.map((o,k)=><button key={k} data-testid={`placement-answer-${k}`} className={`option ${choice===k?"selected":""}`} onClick={()=>setChoice(k)}><span>{k===q.options.length-1?"?":String.fromCharCode(65+k)}</span>{o}</button>)}</div></div>
    <div className="modal-actions"><span>Cevaplar test bitince değil, sana uygun dersler için kullanılır.</span><Btn onClick={next} disabled={choice===null||save.isPending} test="button-placement-next">{save.isPending?"Kaydediliyor…":i===qs.length-1?"Testi bitir":"Devam et"} <ArrowRight size={17}/></Btn></div></>}
  </section></div>;
}
function PageHead({eyebrow,title,text}:{eyebrow:string;title:string;text:string}){return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{text}</p></div></div>;}
const xpOf=(p:Profile)=>p.completed.reduce((a,c)=>a+10+Math.round(c.score/10),0)+p.reviews.filter(r=>r.known).length*2;
const offsets=[0,46,74,46,0,-46,-74,-46];
function PathMap({p,next,start,notice}:{p:Profile;next:Lesson;start:(l:Lesson)=>void;notice:(s:string)=>void}){
  const [tab,setTab]=useState(next.level);
  const firstOfLevel=Math.max(0,lessons.findIndex(l=>l.level===p.level));
  const idxNext=lessons.indexOf(next);
  const doneIn=(lv:string)=>lessons.filter(l=>l.level===lv&&p.completed.some(c=>c.lesson===l.id)).length;
  const totalIn=(lv:string)=>lessons.filter(l=>l.level===lv).length;
  let n=0;
  return <>
    <PageHead eyebrow="ÖĞRENME HARİTASI" title="Adım adım yukarı çık." text="Her ders bir sonrakinin kapısını açar. Yeşil daire senin şu anki durağın."/>
    <div className="map-stats"><span><Flame size={16}/>{p.streak} gün seri</span><span><Sparkles size={16}/>{xpOf(p)} XP</span><span><Check size={16}/>{p.completed.length}/{lessons.length} ders</span></div>
    <div className="level-tabs" role="tablist" aria-label="Seviye seç">{availLevels.map(lv=><button key={lv} role="tab" aria-selected={tab===lv} data-testid={`map-tab-${lv}`} className={tab===lv?"selected":""} onClick={()=>setTab(lv)}><strong>{lv}</strong><small>{doneIn(lv)}/{totalIn(lv)} ders</small></button>)}</div>
    <div className="map">{units.filter(u=>u.level===tab).map(u=><section className="map-unit" key={u.id}>
      <div className={`map-banner ${u.color}`}><div><p className="eyebrow">{u.level} · {lessons.filter(l=>l.unit===u.id&&p.completed.some(c=>c.lesson===l.id)).length}/{lessons.filter(l=>l.unit===u.id).length} DERS</p><h2>{u.title}</h2><p>{u.subtitle}</p></div></div>
      <div className="map-nodes">{lessons.filter(l=>l.unit===u.id).map(l=>{
        const i=n++;const idx=lessons.indexOf(l);const c=p.completed.find(x=>x.lesson===l.id);const cur=l.id===next.id&&!c;
        const open=!!c||cur||idx<firstOfLevel||idx<idxNext;
        const state=c?"done":cur?"current":open?"open":"locked";
        return <div className="map-row" key={l.id} style={{"--x":`${offsets[i%8]}px`} as React.CSSProperties}>
          {cur&&<span className="node-start">BAŞLA</span>}
          <button data-testid={`lesson-${l.id}`} className={`node ${state}`} aria-label={`${l.title}${c?`, tamamlandı, %${c.score}`:state==="locked"?", kilitli":""}`}
            onClick={()=>open?start(l):notice(`Önce “${next.title}” dersini bitir.`)}>
            {c?<Check size={28} strokeWidth={3}/>:state==="locked"?<Lock size={24}/>:<Star size={28} fill="currentColor"/>}
          </button>
          <span className="node-label"><strong>{l.title}</strong><small>{c?`%${c.score} başarı`:`${l.minutes} dk`}</small></span>
        </div>;})}</div>
    </section>)}</div>
    <p className="disclosure">Bu içerikler pratik amaçlıdır; resmî seviye tespiti veya sertifika programı değildir.</p>
  </>;
}
function WordOfDay({level,notice}:{level:string;notice:(s:string)=>void}){
  // Her gün (İstanbul saatiyle) farklı bir kelime; liste bitmeden tekrar etmez.
  const day=Math.floor(Date.parse(new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Istanbul"}))/864e5);
  const pool=useMemo(()=>{const l=words.filter(w=>w.level===level);return l.length?l:words;},[level]);
  const w=pool[(day*7919)%pool.length];
  return <section className="word-day" data-testid="word-day"><span className="eyebrow">CEBİNE BİR KELİME AT</span><button className="icon-btn" aria-label="Kelimeyi dinle" data-testid="button-word-day-audio" onClick={()=>speak(w.example?`${w.en}. ${w.example}`:w.en,notice)}><Volume2 size={19}/></button><h3>{w.en}</h3><p>{w.category} · {w.tr}</p>{w.example&&<blockquote>“{w.example}”</blockquote>}</section>;
}
function Quests({p}:{p:Profile}){
  const t=new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Istanbul"});
  const lessonsToday=p.completed.filter(c=>c.day===t).length;
  const cardsToday=p.reviews.filter(r=>new Date(r.reviewed).toLocaleDateString("sv-SE",{timeZone:"Europe/Istanbul"})===t).length;
  const q=[{k:"ders",t:"Bir ders tamamla",v:Math.min(lessonsToday,1),m:1},{k:"kart",t:"5 kelime kartı çalış",v:Math.min(cardsToday,5),m:5},{k:"sure",t:`${p.goal} dakika çalış`,v:Math.min(p.minutesToday,p.goal),m:p.goal}];
  return <section className="quests"><div className="section-heading"><h2>Günlük görevler</h2><span className="xp-chip"><Sparkles size={14}/>{xpOf(p)} XP</span></div>
    {q.map(x=><div className={`quest ${x.v>=x.m?"ok":""}`} key={x.k} data-testid={`quest-${x.k}`}><span className="quest-icon">{x.v>=x.m?<Check size={16}/>:<Target size={16}/>}</span><div><strong>{x.t}</strong><Meter value={x.v/x.m*100}/></div><small>{x.v}/{x.m}</small></div>)}
  </section>;
}
function Week({p}:{p:Profile}){const now=new Date();const monday=new Date(now);monday.setDate(now.getDate()-((now.getDay()+6)%7));return <div className="week">{["P","S","Ç","P","C","C","P"].map((s,i)=>{const d=new Date(monday);d.setDate(monday.getDate()+i);const day=d.toLocaleDateString("sv-SE",{timeZone:"Europe/Istanbul"});const active=p.completed.some(c=>c.day===day);return <div key={i}><span>{s}</span><span className={`day-dot ${active?"filled":""} ${d.toDateString()===now.toDateString()?"today":""}`} title={d.toLocaleDateString("tr-TR")}>{active?<Check size={13}/>:null}</span></div>;})}</div>;}
function LessonDialog({lesson:l,close,notice,guest,onLogin}:{lesson:Lesson;close:()=>void;notice:(s:string)=>void;guest:boolean;onLogin:()=>void}){
  const [stage,setStage]=useState(-1);const [choice,setChoice]=useState<number|null>(null);const [answers,setAnswers]=useState<number[]>([]);const start=useRef(Date.now());const [result,setResult]=useState<number|null>(null);
  const save=useMutation({mutationFn:async(a:number[])=> (await apiRequest("POST",`/api/lessons/${l.id}/complete`,{answers:a,seconds:Math.max(1,Math.min(3600,Math.round((Date.now()-start.current)/1000)))})).json(),onSuccess:r=>{setResult(r.score);queryClient.invalidateQueries({queryKey:["/api/profile"]});}});
  const q=l.questions[stage];
  useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.key==="Escape")close();};window.addEventListener("keydown",fn);return()=>window.removeEventListener("keydown",fn);},[close]);
  function next(){if(choice===null)return;const a=[...answers,choice];if(stage===l.questions.length-1){save.mutate(a);}else{setAnswers(a);setStage(stage+1);setChoice(null);}}
  return <div className="modal-backdrop"><section className="modal lesson-modal" role="dialog" aria-modal="true" aria-labelledby="lesson-title"><div className="lesson-modal-top"><span>{l.level} · ÜNİTE {l.unit}</span><button className="icon-btn" data-testid="button-lesson-close" aria-label="Dersi kapat" onClick={close}><X size={22}/></button></div><Meter value={result!==null?100:Math.max(0,stage)/l.questions.length*100}/>
    {result!==null?<div className="result"><span className="result-icon"><CheckCheck size={36}/></span><p className="eyebrow">BİR KÜÇÜK ADIM DAHA</p><h2 id="lesson-title">Emeğine sağlık.</h2><p>“{l.title}” dersini tamamladın.</p><strong className="result-score">%{result}</strong><p>{result>=75?"Çok güzel bir başlangıç. Öğrendiklerini günlük hayatına taşı.":"Pratik yaptıkça oturacak. İstersen dersi tekrar çalışabilirsin."}</p>{guest?<><div className="connection-info" data-testid="login-after-lesson"><LogIn size={22}/><div><strong>Devam etmek için giriş yap.</strong><p>İlk dersini bitirdin. Sonraki derslere geçmek ve ilerlemeni kaydetmek için Glassly ile giriş yapman gerekiyor.</p></div></div><Btn onClick={onLogin} test="button-lesson-login">Glassly ile giriş yap <ArrowRight size={16}/></Btn><Btn kind="secondary" onClick={close} test="button-lesson-done">Şimdi değil</Btn></>:<><span className="saved-note"><Check size={15}/> İlerlemen kaydedildi</span><Btn onClick={close} test="button-lesson-done">Çalışma alanına dön <ArrowRight size={16}/></Btn></>}</div>:stage===-1?<><div className="lesson-intro"><span className="feature-icon mint"><BookOpen size={28}/></span><p className="eyebrow">{l.subtitle}</p><h2 id="lesson-title">{l.title}</h2><p>{l.note}</p>{l.items&&<ul className="vocab-list" aria-label="Bu dersin kelimeleri">{l.items.map(([en,tr])=><li key={en}><button className="icon-btn" aria-label={`${en} kelimesini dinle`} onClick={()=>speak(en,notice)}><Volume2 size={16}/></button><b>{en}</b><span>{tr}</span></li>)}</ul>}<div className="example"><button className="icon-btn" data-testid="button-example-audio" aria-label="Örneği dinle" onClick={()=>speak(l.example,notice)}><Volume2 size={21}/></button><strong>{l.example}</strong><span>{l.translation}</span></div></div><div className="modal-actions"><span><Clock3 size={15}/> Yaklaşık {l.minutes} dakika</span><Btn onClick={()=>setStage(0)} test="button-exercises-start">Hadi, deneyelim <ArrowRight size={17}/></Btn></div></>:<><div className="question-area"><p className="eyebrow">ALIŞTIRMA {stage+1} / {l.questions.length}</p><h2 id="lesson-title">{q.prompt}</h2>{q.listen?<div className="listen-question"><button className="audio-large" data-testid="button-question-audio" aria-label="İngilizce cümleyi dinle" onClick={()=>speak(q.sentence||"",notice)}><Volume2 size={28}/></button><span>Dinle ve anlamını bul.<small>Ses kullanılamıyorsa metni açabilirsin.</small></span><details><summary>Cümleyi göster</summary>{q.sentence}</details></div>:q.sentence&&<p className="question-sentence">{q.sentence}</p>}<div className="options">{q.options.map((o,i)=><button key={i} data-testid={`answer-${i}`} disabled={choice!==null} className={`option ${choice===i?"selected":""} ${choice!==null&&i===q.answer?"correct":""} ${choice===i&&i!==q.answer?"incorrect":""}`} onClick={()=>setChoice(i)}><span>{String.fromCharCode(65+i)}</span>{o}{choice!==null&&i===q.answer&&<Check size={19}/>}</button>)}</div>{choice!==null&&<div className={`explanation ${choice===q.answer?"good":""}`} data-testid="text-explanation"><strong>{choice===q.answer?"Tam da böyle.":"Birlikte bakalım."}</strong><p>{q.explanation}</p></div>}{save.isError&&<p role="alert" className="error">{errText(save.error)}</p>}</div><div className="modal-actions"><span>{choice===null?"Acele etme, kendi hızında.":"Küçük bir pratik, kalıcı bir adım."}</span><Btn onClick={next} disabled={choice===null||save.isPending} test="button-question-next">{save.isPending?"Kaydediliyor…":stage===l.questions.length-1?"Dersi tamamla":"Devam et"} <ArrowRight size={17}/></Btn></div></>}
  </section></div>;
}
function Words({p,notice,onLogin}:{p:Profile;notice:(s:string)=>void;onLogin:()=>void}){
  const [lv,setLv]=useState(p.level);const [filter,setFilter]=useState("Tümü");const [index,setIndex]=useState(0);const [flipped,setFlipped]=useState(false);const [done,setDone]=useState(false);
  const pool=lv==="Tümü"?words:words.filter(w=>w.level===lv);
  const list=filter==="Tekrar zamanı"?pool.filter(w=>!p.reviews.find(r=>r.word===w.id)||p.reviews.find(r=>r.word===w.id)!.next<=Date.now()):filter==="Tümü"?pool:pool.filter(w=>w.category===filter);
  const w=list[index];
  const locked=!p.loggedIn&&p.reviews.length>=GUEST_WORDS;
  const review=useMutation({mutationFn:async(known:boolean)=>(await apiRequest("POST","/api/reviews",{word:w.id,known})).json(),onSuccess:()=>{queryClient.invalidateQueries({queryKey:["/api/profile"]});setFlipped(false);if(filter==="Tekrar zamanı"){setIndex(0);}else if(index+1>=list.length){setDone(true);}else setIndex(index+1);},onError:e=>{if(/login_required/.test(String(e)))onLogin();else notice(errText(e));}});
  function change(v:string){setFilter(v);setIndex(0);setFlipped(false);setDone(false);}
  function changeLevel(v:string){setLv(v);change("Tümü");}
  return <><PageHead eyebrow="KELİMELERE YER AÇ" title="Bir kelime, yeni bir dünya." text="Önce hatırlamayı dene. Kartı çevir, örneği dinle, kendini değerlendir."/><div className="words-toolbar"><div className="segmented">{["Tümü","Tekrar zamanı"].map(f=><button key={f} data-testid={`filter-${f==="Tümü"?"all":"due"}`} className={filter===f?"selected":""} onClick={()=>change(f)}>{f}</button>)}</div><label className="select-label">Seviye <select data-testid="select-word-level" value={lv} onChange={e=>changeLevel(e.target.value)}><option>Tümü</option>{availLevels.map(l=><option key={l}>{l}</option>)}</select></label><label className="select-label">Konu <select data-testid="select-word-category" value={["Tümü","Tekrar zamanı"].includes(filter)?"Tümü":filter} onChange={e=>change(e.target.value)}><option>Tümü</option>{Array.from(new Set(pool.map(w=>w.category))).map(c=><option key={c}>{c}</option>)}</select></label></div>
  {locked?<div className="empty-state flash-end" data-testid="login-words"><LogIn size={38}/><h2>Devam etmek için giriş yap.</h2><p>{GUEST_WORDS} kelime çalıştın. Kelimelerini kaydetmek ve yenilerini öğrenmek için Glassly ile giriş yapman gerekiyor.</p><Btn onClick={onLogin} test="button-words-login">Glassly ile giriş yap <ArrowRight size={16}/></Btn></div>:done||!w?<div className="empty-state flash-end"><CheckCheck size={38}/><h2>Bugün cebine yeni kelimeler attın.</h2><p>{!w?"Şimdilik tekrar bekleyen kartın yok.":"Bu kart grubunu tamamladın. İstersen yeniden çalış."}</p><Btn onClick={()=>{setIndex(0);setDone(false);if(!w)change("Tümü");}} test="button-cards-restart">Kartlara dön <RotateCcw size={16}/></Btn></div>:<div className="flash-workspace"><div className="flash-meta"><span>{w.category}</span><span data-testid="text-card-index">{index+1} / {list.length}</span></div><button className={`flashcard ${flipped?"flipped":""}`} data-testid="button-flashcard" onClick={()=>setFlipped(!flipped)} aria-label="Kelime kartını çevir"><span className="eyebrow">{flipped?"TÜRKÇE ANLAMI":"BU KELİMEYİ HATIRLIYOR MUSUN?"}</span><strong data-testid="text-flash-word">{flipped?w.tr:w.en}</strong>{flipped?(w.example?<p>{w.example}</p>:null):<span className="flip-hint"><RotateCcw size={16}/> Anlamını görmek için dokun</span>}<span className="flash-decoration" aria-hidden="true">Aa</span></button><button className="listen-word text-btn" data-testid="button-card-audio" onClick={()=>speak(flipped&&w.example?w.example:w.en,notice)}><Volume2 size={19}/> {flipped&&w.example?"Örnek cümleyi dinle":"Telaffuzu dinle"}</button><div className="review-actions"><Btn kind="secondary" test="button-card-again" disabled={!flipped||review.isPending} onClick={()=>review.mutate(false)}><RotateCcw size={17}/> Tekrar göreyim</Btn><Btn test="button-card-known" disabled={!flipped||review.isPending} onClick={()=>review.mutate(true)}><Check size={18}/> Bunu biliyorum</Btn></div><p className="small muted">Bildiklerin 1 gün, tekrar istediklerin 5 dakika sonra yeniden gelir.</p></div>}<div className="words-summary"><span><Layers3 size={18}/> {pool.length} kelimelik set{lv!=="Tümü"?` · ${lv}`:""}</span><span><Check size={17}/> {p.reviews.filter(r=>r.known).length} kelimeyi biliyorsun</span></div></>;
}
type Msg={role:"user"|"assistant";content:string};
function Coach({notice}:{notice:(s:string)=>void}){
 const [scenario,setScenario]=useState(scenarios[0]);const [messages,setMessages]=useState<Msg[]>([]);const [input,setInput]=useState("");const bottom=useRef<HTMLDivElement>(null);
 const statusKey=["/api/coach/status"];
 const status=useQuery<{connected:boolean;pending:{code:string;until:number}|null;dailyLimit:number;minuteLimit:number}>({queryKey:statusKey,staleTime:0,queryFn:async()=>(await apiRequest("GET","/api/coach/status")).json()});
 const pending=status.data?.pending;
 const [checking,setChecking]=useState(false);
 const checkingRef=useRef(false);
 const refresh=()=>queryClient.invalidateQueries({queryKey:statusKey});
 const connect=useMutation({mutationFn:async()=>(await apiRequest("POST","/api/coach/connect",{})).json(),onSuccess:refresh,onError:e=>notice(errText(e))});
 const disconnect=useMutation({mutationFn:async()=>(await apiRequest("POST","/api/coach/disconnect",{})).json(),onSuccess:()=>{setMessages([]);setInput("");refresh();},onError:e=>notice(errText(e))});
 async function check(manual=false){
   if(checkingRef.current)return;
   checkingRef.current=true;if(manual)setChecking(true);
   try {const r=await (await apiRequest("POST","/api/coach/check",{})).json();if(r.connected){notice("Glassly hesabın bağlandı.");await refresh();}else if(!r.pending){await refresh();if(manual)notice("Bağlantı isteğinin süresi doldu. Yeniden başlat.");}else if(manual){notice("Kodu Glassly sekmesinde onayladıktan sonra tekrar dene.");}}
   catch(e){if(manual)notice(errText(e));}
   finally{checkingRef.current=false;if(manual)setChecking(false);}
 }
 useEffect(()=>{if(!pending)return;const t=setInterval(()=>void check(),4000);return()=>clearInterval(t);},[pending?.code]);
 const send=useMutation({mutationFn:async(m:Msg[])=>(await apiRequest("POST","/api/coach",{scenario:scenario.id,messages:m.slice(-9)})).json(),onSuccess:r=>{setMessages(m=>[...m,{role:"assistant",content:r.content}]);},onError:(e,attempt)=>{setMessages(m=>m.slice(0,-1));setInput(attempt.at(-1)?.content||"");notice(errText(e));refresh();}});
 function submit(e:React.FormEvent){e.preventDefault();const t=input.trim();if(!t||send.isPending||!status.data?.connected)return;const m:Msg[]=[...messages,{role:"user",content:t}];setMessages(m);setInput("");send.mutate(m);}
 useEffect(()=>{if(messages.length)bottom.current?.scrollIntoView({behavior:"smooth",block:"nearest"});},[messages]);
 function microphone(){const Recognition=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;if(!Recognition){notice("Bu tarayıcı konuşmayı yazıya çevirmeyi desteklemiyor. Mesajını yazarak gönderebilirsin.");return;}try{const r=new Recognition();r.lang="en-GB";r.interimResults=false;r.onresult=(e:any)=>setInput(e.results[0][0].transcript);r.onerror=()=>notice("Mikrofona erişilemedi. Tarayıcı izinlerini kontrol et.");r.start();notice("Dinliyorum. İngilizce cümleni söyle.");}catch{notice("Mikrofon başlatılamadı.");}}
 return <><PageHead eyebrow="HATA YAPMAK DA ÖĞRENMEK" title="Kelimeler sohbete dönüşsün." text="Gerçek hayatı prova et. Glassly ile İngilizce yazış, kısa Türkçe düzeltmeler al."/><div className="coach-layout"><div className="scenarios"><p className="eyebrow">BİR SENARYO SEÇ</p>{scenarios.map((s,i)=>{const Icon=[Coffee,Globe2,GraduationCap,MessageCircle][i];return <button className={`scenario ${s.id===scenario.id?"active":""}`} data-testid={`scenario-${s.id}`} key={s.id} disabled={send.isPending} onClick={()=>{setScenario(s);setMessages([]);setInput("");}}><Icon size={21}/><div><strong>{s.title}</strong><p>{s.subtitle}</p><small>{s.level} · Yazılı konuşma</small></div></button>;})}<p className="disclosure">AI yanılabilir. Düzeltmeleri öğrenme desteği olarak kullan. Kişisel ve hassas bilgi paylaşma.</p></div><section className="chat-panel"><div className="chat-head"><span className="coach-avatar"><AudioLines size={21}/></span><div><strong>Glassly konuşma koçu</strong><small>{status.isLoading?"Bağlantı kontrol ediliyor…":status.data?.connected?"Glassly hesabın bağlı":"Glassly hesabın henüz bağlı değil"}</small></div><span className="capsule">{scenario.level}</span></div><div className="chat-messages"><div className="scenario-intro"><span className="eyebrow">SENARYO BAŞLANGICI · ÖRNEK CÜMLE</span><p>{scenario.starter}</p><button className="text-btn" data-testid="button-scenario-audio" onClick={()=>speak(scenario.starter,notice)}><Volume2 size={16}/> Dinle</button></div>{!status.isLoading&&!status.data?.connected&&<div className="connection-info" data-testid="status-coach-offline"><CircleHelp size={22}/><div><strong>{pending?"Glassly’de bağlantıya izin ver.":"Glassly hesabınla pratik yap."}</strong>{pending?<><p>Glassly sekmesindeki kodu bununla karşılaştır, izin ver ve buraya dön.</p><code className="connect-code">{pending.code}</code><a className="btn" data-testid="link-approve" target="_blank" rel="noopener noreferrer" href={`https://glassly.biz/app/learn/#${pending.code}`}>Glassly’de onayla <ArrowRight size={16}/></a><div className="connect-actions"><button className="text-btn" data-testid="button-check-link" disabled={checking} onClick={()=>check(true)}>{checking?"Kontrol ediliyor…":"Onayı kontrol et"}</button><button className="text-btn" data-testid="button-cancel-link" disabled={disconnect.isPending} onClick={()=>disconnect.mutate()}>Vazgeç</button></div></>:<><p>Glassly’de izin vererek bağlan. API anahtarı kopyalaman gerekmez. Dersleri ve kartları misafir olarak deneyebilirsin.</p><Btn test="button-connect-glassly" disabled={connect.isPending} onClick={()=>connect.mutate()}>{connect.isPending?"Bağlantı hazırlanıyor…":"Glassly hesabınla bağlan"} <ArrowRight size={16}/></Btn></>}</div></div>}{messages.map((m,i)=><div key={i} className={`chat-bubble ${m.role}`}><span>{m.role==="user"?"Sen":"Glassly"}</span><p>{m.content}</p>{m.role==="assistant"&&<button className="text-btn" aria-label="Yanıtı dinle" data-testid={`button-reply-audio-${i}`} onClick={()=>speak(m.content,notice)}><Volume2 size={16}/></button>}</div>)}{send.isPending&&<p className="muted" role="status">Glassly yanıtını hazırlıyor…</p>}<div ref={bottom}/></div><form className="chat-composer" onSubmit={submit}><input data-testid="input-coach" aria-label="İngilizce mesajın" maxLength={1000} placeholder="İngilizce bir cümleyle başla…" value={input} onChange={e=>setInput(e.target.value)} disabled={!status.data?.connected||send.isPending}/><button type="button" className="icon-btn" aria-label="Konuşarak yaz" data-testid="button-microphone" disabled={!status.data?.connected||send.isPending} onClick={microphone}><Mic size={21}/></button><button type="submit" className="send-btn" aria-label="Mesajı gönder" data-testid="button-send" disabled={!status.data?.connected||!input.trim()||send.isPending}><Send size={18}/></button></form><p className="chat-quota">Pratik, kendi hesabının API kotasından düşer: günlük 10, dakikada 2 istek. {status.data?.connected&&<button className="text-btn" data-testid="button-disconnect-link" disabled={disconnect.isPending||send.isPending} onClick={()=>disconnect.mutate()}>Bağlantıyı kaldır</button>}</p></section></div></>;
}
function Settings({p,notice,install,placement:openPlacement,onLogin}:{p:Profile;notice:(s:string)=>void;install:()=>void;placement:()=>void;onLogin:()=>void}){
  const logout=useMutation({mutationFn:async()=>(await apiRequest("POST","/api/auth/logout",{})).json(),onSuccess:()=>{queryClient.invalidateQueries();notice("Çıkış yaptın.");},onError:e=>notice(errText(e))});
 const [name,setName]=useState(p.name);const [level,setLevel]=useState(p.level);const [goal,setGoal]=useState(p.goal);
 const save=useMutation({mutationFn:async()=>(await apiRequest("PATCH","/api/profile",{name:name.trim(),level,goal})).json(),onSuccess:()=>{queryClient.invalidateQueries({queryKey:["/api/profile"]});notice("Çalışma tercihlerin kaydedildi.");},onError:e=>notice(errText(e))});
 return <><PageHead eyebrow="SENİN HIZIN, SENİN YOLUN" title="Kendine göre bir çalışma alanı." text="Küçük, sürdürülebilir bir hedef seç. İstediğin zaman değiştirebilirsin."/><div className="settings-grid"><section className="settings-card"><h2>Çalışma tercihlerin</h2><form onSubmit={e=>{e.preventDefault();save.mutate();}}><label>Görünür adın<input data-testid="input-name" value={name} required maxLength={40} onChange={e=>setName(e.target.value)}/></label><label>Çalışma düzeyin<select data-testid="select-level" value={level} onChange={e=>setLevel(e.target.value)}><option value="A1">A1 · Yeni başlıyorum</option><option value="A2">A2 · Temelleri biliyorum</option><option value="B1">B1 · Pratik yapmak istiyorum</option>{availLevels.includes("B2")&&<option value="B2">B2 · Akıcı konuşmaya yaklaşıyorum</option>}</select></label><button type="button" className="text-btn" data-testid="button-placement" onClick={openPlacement}><ClipboardCheck size={16}/> Seviye testini çöz</button><label>Günlük hedefin<select data-testid="select-goal" value={goal} onChange={e=>setGoal(Number(e.target.value))}><option value={5}>5 dakika · Küçük bir başlangıç</option><option value={15}>15 dakika · Güzel bir alışkanlık</option><option value={30}>30 dakika · Biraz daha odak</option></select></label><Btn type="submit" disabled={save.isPending||!name.trim()} test="button-save-settings">{save.isPending?"Kaydediliyor…":"Tercihlerimi kaydet"} <Check size={17}/></Btn></form></section><div><section className="settings-card"><h2>Cihazında Chit</h2><p>Telefon, tablet ve bilgisayarda ana ekrandan açılan tek çalışma alanı.</p><Btn kind="secondary" onClick={install} test="button-settings-install"><ArrowDownToLine size={17}/> Kurulum seçenekleri</Btn></section><section className="settings-card" data-testid="account-card"><h2>Hesabın</h2>{p.progressScope==="preview"?<p>Önizleme modundasın. İlerlemen bu tarayıcıya bağlı.</p>:p.loggedIn?<><p>{p.progressScope==="account"?"Glassly hesabınla giriş yaptın. İlerlemeni giriş yaptığın cihazlarda görebilirsin.":"Glassly hesabınla giriş yaptın. İlerlemen bu tarayıcıya bağlı."}</p><Btn kind="secondary" onClick={()=>logout.mutate()} disabled={logout.isPending} test="button-logout"><LogOut size={17}/> Çıkış yap</Btn></>:<><p>Giriş yapmadan ilerleme sadece bu tarayıcıda durur. Glassly ile giriş yaparsan dersin, kelimelerin ve serin kaydedilir.</p><Btn onClick={onLogin} test="button-settings-login"><LogIn size={17}/> Glassly ile giriş yap</Btn></>}</section><section className="settings-card privacy-note"><h2>Gizlilik</h2><p>{p.progressScope==="account"?"İlerlemen Glassly hesabına bağlı. ":""}Eğitim tokeni tarayıcıya gönderilmez ve Glassly sohbet geçmişine erişemez.</p></section></div></div></>;
}
function LoginModal({reason,close,notice}:{reason:string;close:()=>void;notice:(s:string)=>void}){
  const statusKey=["/api/coach/status"];
  const status=useQuery<{connected:boolean;pending:{code:string;until:number}|null}>({queryKey:statusKey,staleTime:0,queryFn:async()=>(await apiRequest("GET","/api/coach/status")).json()});
  const pending=status.data?.pending;
  const [checking,setChecking]=useState(false);const checkingRef=useRef(false);
  const refresh=()=>queryClient.invalidateQueries({queryKey:statusKey});
  const connect=useMutation({mutationFn:async()=>(await apiRequest("POST","/api/coach/connect",{})).json(),onSuccess:refresh,onError:e=>notice(errText(e))});
  const cancel=useMutation({mutationFn:async()=>(await apiRequest("POST","/api/coach/disconnect",{})).json(),onSuccess:refresh,onError:e=>notice(errText(e))});
  async function check(manual=false){
    if(checkingRef.current)return;checkingRef.current=true;if(manual)setChecking(true);
    try{const r=await (await apiRequest("POST","/api/coach/check",{})).json();if(r.connected){notice("Giriş yaptın. İlerlemen kaydedilecek.");await queryClient.invalidateQueries();}else if(!r.pending){await refresh();if(manual)notice("Giriş isteğinin süresi doldu. Yeniden başlat.");}else if(manual){notice("Kodu Glassly sekmesinde onayladıktan sonra tekrar dene.");}}
    catch(e){if(manual)notice(errText(e));}
    finally{checkingRef.current=false;if(manual)setChecking(false);}
  }
  useEffect(()=>{if(!pending)return;const t=setInterval(()=>void check(),4000);return()=>clearInterval(t);},[pending?.code]);
  useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.key==="Escape")close();};window.addEventListener("keydown",fn);return()=>window.removeEventListener("keydown",fn);},[close]);
  return <div className="modal-backdrop" onClick={close}><section className="modal install-modal" role="dialog" aria-modal="true" aria-labelledby="login-title" data-testid="login-modal" onClick={e=>e.stopPropagation()}><button className="close-btn" aria-label="Kapat" data-testid="button-login-close" onClick={close}><X/></button><span className="feature-icon mint"><LogIn/></span><h2 id="login-title">Glassly ile giriş yap</h2><p>{reason}</p>
    {pending?<><p>Glassly sekmesindeki kodu bununla karşılaştır, izin ver ve buraya dön.</p><code className="connect-code">{pending.code}</code><a className="btn" data-testid="link-login-approve" target="_blank" rel="noopener noreferrer" href={`https://glassly.biz/app/learn/#${pending.code}`}>Glassly’de onayla <ArrowRight size={16}/></a><div className="connect-actions"><button className="text-btn" data-testid="button-login-check" disabled={checking} onClick={()=>check(true)}>{checking?"Kontrol ediliyor…":"Onayı kontrol et"}</button><button className="text-btn" data-testid="button-login-cancel" disabled={cancel.isPending} onClick={()=>cancel.mutate()}>Vazgeç</button></div></>
    :<Btn onClick={()=>connect.mutate()} disabled={connect.isPending||status.isLoading} test="button-login-glassly">{connect.isPending?"Hazırlanıyor…":"Glassly ile giriş yap"} <ArrowRight size={16}/></Btn>}
    <p className="disclosure">Giriş yaparak <a href="/gizlilik/" target="_blank" rel="noopener noreferrer">Gizlilik Politikası</a> ve <a href="/kvkk/" target="_blank" rel="noopener noreferrer">KVKK Aydınlatma Metni</a>’ni okuduğunu kabul edersin.</p>
    <p className="disclosure">Şifre veya API anahtarı paylaşmazsın; Glassly’de sadece izin verirsin. Şimdiye kadarki çalışman hesabına taşınır.</p></section></div>;
}
export default function App(){return <QueryClientProvider client={queryClient}><Router hook={useHashLocation}><AppBody/></Router></QueryClientProvider>;}
