import { sql } from "drizzle-orm";
import { pgTable, text, varchar, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export type SessionState = {
  last_destination?: string;
  nationality2?: string;
  [key: string]: any;
};

export const visaUsers = pgTable("visa_users", {
  id: varchar("id", { length: 50 }).primaryKey(),
  name: varchar("name", { length: 100 }),
  nationality: varchar("nationality", { length: 50 }),
  passportCountry: varchar("passport_country", { length: 50 }),
  purpose: text("purpose"),
  contactInfo: varchar("contact_info", { length: 100 }),
  sessionState: jsonb("session_state").$type<SessionState>().default({}),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const visaCache = pgTable("visa_cache", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  nationality: varchar("nationality", { length: 50 }).notNull(),
  destination: varchar("destination", { length: 50 }),
  endpoint: varchar("endpoint", { length: 100 }).notNull(),
  queryParams: text("query_params").unique().notNull(),
  response: jsonb("response").notNull(),
  lastUpdated: timestamp("last_updated").defaultNow(),
});

export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id", { length: 50 }).notNull(),
  message: text("message").notNull(),
  response: text("response"),
  isUser: boolean("is_user").notNull().default(true),
  timestamp: timestamp("timestamp").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertVisaUserSchema = createInsertSchema(visaUsers).omit({
  createdAt: true,
  updatedAt: true,
}).extend({
  id: z.string().optional(),
  sessionState: z.custom<SessionState>().optional(),
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  timestamp: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type VisaUser = typeof visaUsers.$inferSelect;
export type InsertVisaUser = z.infer<typeof insertVisaUserSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
