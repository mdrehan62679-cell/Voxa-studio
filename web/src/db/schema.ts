import { pgTable, text, integer, boolean, timestamp, real } from "drizzle-orm/pg-core";

export const voices = pgTable("voices", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  edgeVoice: text("edge_voice").notNull(),
  gender: text("gender").notNull(),
  accent: text("accent").notNull(),
  language: text("language").notNull(),
  languageCode: text("language_code").notNull(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  tags: text("tags").array().notNull().default([]),
  popularity: integer("popularity").notNull().default(50),
  favorite: boolean("favorite").notNull().default(false),
  hue: integer("hue").notNull().default(80),
  isNew: boolean("is_new").notNull().default(false),
});

export const apiKeys = pgTable("api_keys", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  key: text("key").notNull(),
  requests: integer("requests").notNull().default(0),
  chars: integer("chars").notNull().default(0),
  lastUsedAt: timestamp("last_used_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const generations = pgTable("generations", {
  id: text("id").primaryKey(),
  text: text("text").notNull(),
  voiceId: text("voice_id"),
  voiceName: text("voice_name").notNull(),
  source: text("source").notNull().default("studio"), // studio | clone | api
  speed: real("speed").notNull().default(1),
  pitch: real("pitch").notNull().default(0), // semitones
  volume: real("volume").notNull().default(1),
  charCount: integer("char_count").notNull(),
  audioBase64: text("audio_base64").notNull(),
  mimeType: text("mime_type").notNull().default("audio/mpeg"),
  apiKeyId: text("api_key_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const clones = pgTable("clones", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  gender: text("gender").notNull().default("Female"),
  accent: text("accent").notNull().default("American"),
  baseEdgeVoice: text("base_edge_voice").notNull(),
  avgPitch: real("avg_pitch").notNull().default(190),
  pitchRange: real("pitch_range").notNull().default(80),
  sampleDuration: real("sample_duration").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Voice = typeof voices.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type Generation = typeof generations.$inferSelect;
export type Clone = typeof clones.$inferSelect;

export const dubbingJobs = pgTable("dubbing_jobs", {
  id: text("id").primaryKey(),
  sourceUrl: text("source_url").notNull(),
  sourceLang: text("source_lang").notNull().default("auto"),
  detectedLang: text("detected_lang"),
  targetLang: text("target_lang").notNull(),
  voiceGender: text("voice_gender").notNull().default("male"),
  status: text("status").notNull().default("queued"), // queued | running | done | failed
  stage: text("stage").notNull().default("queued"),
  progress: integer("progress").notNull().default(0),
  message: text("message"),
  title: text("title"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type DubbingJob = typeof dubbingJobs.$inferSelect;
