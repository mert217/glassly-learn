import { learners, completions, reviews, type Profile, type InsertLearner } from "@shared/schema";
import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
const sqlite = new Database("data.db");
sqlite.pragma("journal_mode = WAL");
sqlite.exec(`CREATE TABLE IF NOT EXISTS learners (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT 'Öğrenci', level TEXT NOT NULL DEFAULT 'A1', goal INTEGER NOT NULL DEFAULT 15, placed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS completions (id TEXT PRIMARY KEY, learner TEXT NOT NULL, lesson TEXT NOT NULL, score INTEGER NOT NULL, seconds INTEGER NOT NULL, day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, learner TEXT NOT NULL, word TEXT NOT NULL, known INTEGER NOT NULL, reviewed INTEGER NOT NULL, next INTEGER NOT NULL);`);
const db = drizzle(sqlite);
export const today = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Istanbul"});
export const storage = {
  async profile(id: string): Promise<Profile> {
    db.insert(learners).values({id}).onConflictDoNothing().run();
    const p = db.select().from(learners).where(eq(learners.id,id)).get()!;
    const completed = db.select().from(completions).where(eq(completions.learner,id)).all();
    const rev = db.select().from(reviews).where(eq(reviews.learner,id)).all();
    const days = new Set(completed.map(c=>c.day));
    let streak=0;
    const now=new Date();
    if(!days.has(today())) now.setDate(now.getDate()-1);
    while(days.has(now.toLocaleDateString("sv-SE",{timeZone:"Europe/Istanbul"}))) {streak++;now.setDate(now.getDate()-1);}
    return {...p,loggedIn:true,progressScope:"preview",completed,reviews:rev,streak,minutesToday:Math.floor(completed.filter(c=>c.day===today()).reduce((a,c)=>a+c.seconds,0)/60)};
  },
  async update(id: string, value: InsertLearner) {
    await this.profile(id);
    db.update(learners).set(value).where(eq(learners.id,id)).run();
    return this.profile(id);
  },
  async complete(id:string,lesson:string,score:number,seconds:number) {
    const key=id+":"+lesson;
    const old=db.select().from(completions).where(eq(completions.id,key)).get();
    db.insert(completions).values({id:key,learner:id,lesson,score,seconds,day:today()})
      .onConflictDoUpdate({target:completions.id,set:{score:Math.max(old?.score||0,score),seconds,day:today()}}).run();
    return this.profile(id);
  },
  async review(id:string,word:string,known:boolean) {
    const now=Date.now();
    db.insert(reviews).values({id:id+":"+word,learner:id,word,known,reviewed:now,next:now+(known?864e5:3e5)})
      .onConflictDoUpdate({target:reviews.id,set:{known,reviewed:now,next:now+(known?864e5:3e5)}}).run();
    return this.profile(id);
  },
};
