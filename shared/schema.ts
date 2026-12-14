import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const learners = sqliteTable("learners", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default("Öğrenci"),
  level: text("level").notNull().default("A1"),
  goal: integer("goal").notNull().default(15),
  placed: integer("placed", { mode: "boolean" }).notNull().default(false),
});
export const insertLearnerSchema = createInsertSchema(learners).omit({ id: true });
export type InsertLearner = z.infer<typeof insertLearnerSchema>;
export type Learner = typeof learners.$inferSelect;

export const completions = sqliteTable("completions", {
  id: text("id").primaryKey(),
  learner: text("learner").notNull(),
  lesson: text("lesson").notNull(),
  score: integer("score").notNull(),
  seconds: integer("seconds").notNull(),
  day: text("day").notNull(),
});
export const insertCompletionSchema = createInsertSchema(completions).omit({ id: true });
export type InsertCompletion = z.infer<typeof insertCompletionSchema>;
export type Completion = typeof completions.$inferSelect;

export const reviews = sqliteTable("reviews", {
  id: text("id").primaryKey(),
  learner: text("learner").notNull(),
  word: text("word").notNull(),
  known: integer("known", { mode: "boolean" }).notNull(),
  reviewed: integer("reviewed").notNull(),
  next: integer("next").notNull(),
});
export const insertReviewSchema = createInsertSchema(reviews).omit({ id: true });
export type InsertReview = z.infer<typeof insertReviewSchema>;
export type Review = typeof reviews.$inferSelect;

export type Profile = Learner & {
  completed: Completion[];
  reviews: Review[];
  streak: number;
  minutesToday: number;
  loggedIn: boolean;
  progressScope: "preview" | "browser" | "account";
};
export type Question = { prompt: string; sentence?: string; options: string[]; answer: number; explanation: string; listen?: boolean };
export type Level = "A1" | "A2" | "B1" | "B2";
export type Lesson = { id: string; unit: number; level: string; title: string; subtitle: string; minutes: number; note: string; example: string; translation: string; questions: Question[]; items?: [string, string][] };
export type Unit = { id: number; level: string; title: string; subtitle: string; color: string; icon: string };
export type Word = { id: string; en: string; tr: string; example: string; category: string; level: string };
