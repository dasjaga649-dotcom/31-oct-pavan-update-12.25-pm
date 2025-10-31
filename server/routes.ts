import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { handleVisaQuery } from "./services/aiService";
import { z } from "zod";

const chatMessageSchema = z.object({
  userMessage: z.string().min(1, "Message cannot be empty"),
});

export async function registerRoutes(app: Express): Promise<Server> {
  
  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ 
      status: "ok", 
      message: "GlobalVisaAI backend is running!",
      timestamp: new Date().toISOString()
    });
  });

  // Main visa chat endpoint
  app.post("/api/visa/chat", async (req, res) => {
    try {
      const { userMessage } = chatMessageSchema.parse(req.body);
      
      // For now, use a mock user ID - in production this would come from auth
      const userId = req.headers['x-user-id'] as string || "global_visa_user_session_1";
      
      // Process the message through AI service
      const aiResponse = await handleVisaQuery(userId, userMessage);
      
      // Store the conversation
      await storage.saveChatMessage({
        userId,
        message: userMessage,
        response: null,
        isUser: true
      });

      await storage.saveChatMessage({
        userId,
        message: aiResponse,
        response: null,
        isUser: false
      });

      res.json({
        reply: aiResponse,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error("Visa chat error:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          error: "Invalid request format",
          details: error.errors
        });
      }
      
      res.status(500).json({ 
        error: "Internal server error",
        message: "I apologize, but I'm experiencing technical difficulties. Please try again."
      });
    }
  });

  // Get chat history
  app.get("/api/visa/history/:userId", async (req, res) => {
    try {
      const { userId } = req.params;
      const messages = await storage.getChatHistory(userId);
      
      res.json({ 
        messages,
        count: messages.length
      });
      
    } catch (error) {
      console.error("Chat history error:", error);
      res.status(500).json({ 
        error: "Failed to retrieve chat history"
      });
    }
  });

  // Get user profile
  app.get("/api/visa/profile/:userId", async (req, res) => {
    try {
      const { userId } = req.params;
      const profile = await storage.getVisaUser(userId);
      
      if (!profile) {
        return res.status(404).json({ 
          error: "User profile not found"
        });
      }
      
      res.json(profile);
      
    } catch (error) {
      console.error("Profile retrieval error:", error);
      res.status(500).json({ 
        error: "Failed to retrieve user profile"
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
