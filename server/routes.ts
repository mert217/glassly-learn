import type { Express, Request } from "express";
import type { Server } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { lessons, words, scenarios } from "@shared/course";
import { insertLearnerSchema } from "@shared/schema";
import { storage } from "./storage";

const glassly = process.env.GLASSLY_LEARN_TEST_URL || "https://glassly.biz";
const digest = (s:string) => createHash("sha256").update(s).digest("hex");
const pending = new Map<string,{code:string; verifier:string; until:number; next:number}>();
const connected = new Map<string,{token:string; until:number}>();
const nextStart = new Map<string,number>();
function learner(req:Request) {
  const v=req.get("X-Visitor-Id");
  if(v && v.length<=256)return digest(`visitor:${v}`);
  const s=req.get("X-Learner-Session");
  if(s && /^[0-9a-f-]{36}$/i.test(s))return digest(`tab:${s}`);
  throw Object.assign(new Error("Çalışma alanı kimliği alınamadı. Sayfayı yeniden aç."),{status:400});
}
function clearExpired() {
  const now=Date.now();
  pending.forEach((v,k)=>{if(v.until<=now)pending.delete(k);});
  connected.forEach((v,k)=>{if(v.until<=now)connected.delete(k);});
  nextStart.forEach((v,k)=>{if(v<=now)nextStart.delete(k);});
}
async function call(path:string,body:unknown,token?:string){
  const r=await fetch(`${glassly}/auth/learn/${path}`,{
    method:"POST",redirect:"error",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},
    body:JSON.stringify(body),signal:AbortSignal.timeout(path==="coach"?48000:10000),
  });
  return {status:r.status,ok:r.ok,data:await r.json() as any};
}
export async function registerRoutes(httpServer:Server,app:Express):Promise<Server>{
  app.use("/api",(_req,res,next)=>{res.set("Cache-Control","no-store");next();});
  app.get("/api/profile",async(req,res)=>{res.json(await storage.profile(learner(req)));});
  app.patch("/api/profile",async(req,res)=>{
    const p=insertLearnerSchema.extend({name:z.string().trim().min(1).max(40),level:z.enum(["A1","A2","B1","B2"]),goal:z.union([z.literal(5),z.literal(15),z.literal(30)]),placed:z.boolean().optional()}).safeParse(req.body);
    if(!p.success){res.status(400).json({message:"Tercihlerini kontrol et."});return;}
    res.json(await storage.update(learner(req),p.data));
  });
  app.post("/api/lessons/:id/complete",async(req,res)=>{
    const id=learner(req);
    const l=lessons.find(l=>l.id===req.params.id);if(!l){res.status(404).json({message:"Ders bulunamadı."});return;}
    const b=z.object({answers:z.array(z.number().int().nonnegative()).length(l.questions.length),seconds:z.number().int().min(1).max(3600)}).safeParse(req.body);
    if(!b.success||b.data.answers.some((a,i)=>a>=l.questions[i].options.length)){res.status(400).json({message:"Geçerli cevapları seç."});return;}
    const score=Math.round(b.data.answers.filter((a,i)=>a===l.questions[i].answer).length/l.questions.length*100);
    await storage.complete(id,l.id,score,b.data.seconds);
    res.json({score});
  });
  app.post("/api/reviews",async(req,res)=>{
    const b=z.object({word:z.string(),known:z.boolean()}).safeParse(req.body);
    if(!b.success||!words.some(w=>w.id===b.data.word)){res.status(400).json({message:"Kart bulunamadı."});return;}
    res.json(await storage.review(learner(req),b.data.word,b.data.known));
  });
  app.get("/api/coach/status",(req,res)=>{
    clearExpired();const id=learner(req);const p=pending.get(id);
    res.json({connected:connected.has(id),pending:p?{code:p.code,until:p.until}:null,dailyLimit:10,minuteLimit:2});
  });
  app.post("/api/coach/connect",async(req,res)=>{
    clearExpired();const id=learner(req);
    if(connected.has(id)){res.status(409).json({message:"Glassly hesabın zaten bağlı."});return;}
    if(nextStart.has(id)||pending.size>=1000||connected.size>=1000){res.status(429).json({message:"Biraz bekleyip tekrar dene."});return;}
    nextStart.set(id,Date.now()+8000);
    const verifier=randomBytes(32).toString("hex");
    try{
      const r=await call("start",{proof:digest(verifier)});
      if(!r.ok||!(/^[A-F0-9]{12}$/).test(r.data.code)){res.status(r.status===429?429:503).json({message:"Glassly bağlantısı başlatılamadı. Biraz sonra tekrar dene."});return;}
      const {code}=r.data,until=Date.now()+300000;
      pending.set(id,{code,verifier,until,next:0});res.json({code,until});
    }catch{res.status(503).json({message:"Glassly bağlantısı başlatılamadı. Biraz sonra tekrar dene."});}
  });
  app.post("/api/coach/check",async(req,res)=>{
    clearExpired();const id=learner(req);const p=pending.get(id);
    if(!p){res.json({connected:connected.has(id),pending:false});return;}
    if(p.next>Date.now()){res.json({connected:false,pending:true});return;}
    p.next=Date.now()+3500;
    try{
      const r=await call("exchange",{code:p.code,verifier:p.verifier});
      if(pending.get(id)!==p){res.json({connected:connected.has(id),pending:false});return;}
      if(r.status===202){res.json({connected:false,pending:true});return;}
      if(r.status===404||r.status===409){pending.delete(id);res.json({connected:false,pending:false});return;}
      if(!r.ok||typeof r.data.token!=="string"||!/^gly_learn_[a-f0-9]{64}$/.test(r.data.token)||!Number.isFinite(r.data.tokenExp)){res.status(503).json({message:"Bağlantı doğrulanamadı."});return;}
      connected.set(id,{token:r.data.token,until:r.data.tokenExp});pending.delete(id);res.json({connected:true,pending:false});
    }catch{res.status(503).json({message:"Bağlantı doğrulanamadı."});}
  });
  app.post("/api/coach/disconnect",async(req,res)=>{
    const id=learner(req);const link=connected.get(id);
    if(link) {
      try {const r=await call("disconnect",{},link.token);if(!r.ok&&r.status!==401)throw new Error("unavailable");}
      catch {res.status(503).json({message:"Bağlantı kaldırılamadı. Tekrar dene."});return;}
    }
    connected.delete(id);pending.delete(id);res.json({ok:true});
  });
  app.post("/api/coach",async(req,res)=>{
    clearExpired();const id=learner(req);const link=connected.get(id);
    if(!link){res.status(401).json({message:"Önce Glassly hesabını bağla."});return;}
    const b=z.object({scenario:z.string(),messages:z.array(z.object({role:z.enum(["user","assistant"]),content:z.string().trim().min(1).max(1400)})).min(1).max(9)}).safeParse(req.body);
    if(!b.success||!scenarios.some(s=>s.id===b.data.scenario)||b.data.messages.at(-1)?.role!=="user"){res.status(400).json({message:"Geçerli bir pratik mesajı yaz."});return;}
    try{
      const r=await call("coach",b.data,link.token);
      if(r.status===401&&connected.get(id)===link)connected.delete(id);
      if(!r.ok){res.status([400,401,429,503].includes(r.status)?r.status:503).json({message:r.data.error?.message||"Glassly koçu şu an yanıt veremiyor."});return;}
      res.json({content:r.data.content});
    }catch{res.status(503).json({message:"Glassly koçu şu an yanıt veremiyor. Biraz sonra tekrar dene."});}
  });
  return httpServer;
}
