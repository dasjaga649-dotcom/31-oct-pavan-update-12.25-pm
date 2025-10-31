import { type User, type InsertUser, type VisaUser, type InsertVisaUser, type ChatMessage, type InsertChatMessage, visaUsers, chatMessages } from "@shared/schema";
import { randomUUID } from "crypto";
import { db, isDbEnabled } from "./db";
import { eq } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Visa user methods
  getVisaUser(id: string): Promise<VisaUser | undefined>;
  createVisaUser(user: Partial<InsertVisaUser> & { id?: string }): Promise<VisaUser>;
  updateVisaUser(id: string, updates: Partial<VisaUser>): Promise<VisaUser>;

  // Chat methods
  saveChatMessage(message: InsertChatMessage): Promise<ChatMessage>;
  getChatHistory(userId: string): Promise<ChatMessage[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private visaUsers: Map<string, VisaUser>;
  private chatMessages: Map<string, ChatMessage[]>;

  constructor() {
    this.users = new Map();
    this.visaUsers = new Map();
    this.chatMessages = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getVisaUser(id: string): Promise<VisaUser | undefined> {
    return this.visaUsers.get(id);
  }

  async createVisaUser(insertUser: Partial<InsertVisaUser> & { id?: string }): Promise<VisaUser> {
    const id = insertUser.id || randomUUID();
    const now = new Date();

    const visaUser: VisaUser = {
      id,
      name: insertUser.name || null,
      nationality: insertUser.nationality || null,
      passportCountry: insertUser.passportCountry || null,
      purpose: insertUser.purpose || null,
      contactInfo: insertUser.contactInfo || null,
      sessionState: insertUser.sessionState || {},
      createdAt: now,
      updatedAt: now,
    };

    this.visaUsers.set(id, visaUser);
    return visaUser;
  }

  async updateVisaUser(id: string, updates: Partial<VisaUser>): Promise<VisaUser> {
    const existing = this.visaUsers.get(id);
    if (!existing) {
      throw new Error(`Visa user with id ${id} not found`);
    }

    const updated: VisaUser = {
      ...existing,
      ...updates,
      updatedAt: new Date(),
    };

    this.visaUsers.set(id, updated);
    return updated;
  }

  async saveChatMessage(message: InsertChatMessage): Promise<ChatMessage> {
    const id = randomUUID();
    const chatMessage: ChatMessage = {
      id,
      userId: message.userId,
      message: message.message,
      response: message.response ?? null,
      isUser: message.isUser ?? true,
      timestamp: new Date(),
    };

    if (!this.chatMessages.has(message.userId)) {
      this.chatMessages.set(message.userId, []);
    }

    this.chatMessages.get(message.userId)!.push(chatMessage);
    return chatMessage;
  }

  async getChatHistory(userId: string): Promise<ChatMessage[]> {
    return this.chatMessages.get(userId) || [];
  }
}

// DB-backed storage
export class DBStorage implements IStorage {
  async getUser(_id: string): Promise<User | undefined> {
    // Not implemented yet
    return undefined;
  }

  async getUserByUsername(_username: string): Promise<User | undefined> {
    return undefined;
  }

  async createUser(_user: InsertUser): Promise<User> {
    throw new Error('createUser not supported in DBStorage');
  }

  async getVisaUser(id: string): Promise<VisaUser | undefined> {
    if (!db) return undefined;
    try {
      const rows = await db.select().from(visaUsers).where(eq(visaUsers.id, id)).limit(1);
      return rows[0] as VisaUser | undefined;
    } catch (err) {
      console.warn('DB getVisaUser failed', (err as Error).message);
      return undefined;
    }
  }

  async createVisaUser(insertUser: Partial<InsertVisaUser> & { id?: string }): Promise<VisaUser> {
    if (!db) throw new Error('DB not available');
    const id = insertUser.id || randomUUID();
    try {
      await db.insert(visaUsers).values({
        id,
        name: insertUser.name || null,
        nationality: insertUser.nationality || null,
        passportCountry: insertUser.passportCountry || null,
        purpose: insertUser.purpose || null,
        contactInfo: insertUser.contactInfo || null,
        sessionState: insertUser.sessionState || {},
      });

      const created = await db.select().from(visaUsers).where(eq(visaUsers.id, id)).limit(1);
      return created[0] as VisaUser;
    } catch (err) {
      console.error('DB createVisaUser failed', (err as Error).message);
      throw err;
    }
  }

  async updateVisaUser(id: string, updates: Partial<VisaUser>): Promise<VisaUser> {
    if (!db) throw new Error('DB not available');
    try {
      await db.update(visaUsers).set({ ...updates }).where(eq(visaUsers.id, id));
      const rows = await db.select().from(visaUsers).where(eq(visaUsers.id, id)).limit(1);
      return rows[0] as VisaUser;
    } catch (err) {
      console.error('DB updateVisaUser failed', (err as Error).message);
      throw err;
    }
  }

  async saveChatMessage(message: InsertChatMessage): Promise<ChatMessage> {
    if (!db) throw new Error('DB not available');
    try {
      await db.insert(chatMessages).values({
        userId: message.userId,
        message: message.message,
        response: message.response ?? null,
        isUser: message.isUser ?? true,
        timestamp: new Date(),
      });

      const rows = await db.select().from(chatMessages).where(eq(chatMessages.userId, message.userId));
      const last = rows[rows.length - 1];
      return last as ChatMessage;
    } catch (err) {
      console.error('DB saveChatMessage failed', (err as Error).message);
      throw err;
    }
  }

  async getChatHistory(userId: string): Promise<ChatMessage[]> {
    if (!db) return [];
    try {
      const rows = await db.select().from(chatMessages).where(eq(chatMessages.userId, userId));
      // sort by timestamp
      rows.sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      return rows as ChatMessage[];
    } catch (err) {
      console.warn('DB getChatHistory failed', (err as Error).message);
      return [];
    }
  }
}

export const storage = isDbEnabled ? new DBStorage() : new MemStorage();
