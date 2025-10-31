import dotenv from "dotenv";
dotenv.config();

import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { travelBuddyService } from "./services/travelBuddyService";

// ✅ Initialize Travel Buddy API safely
try {
  travelBuddyService.init();
} catch (err) {
  console.error("❌ Failed to initialize TravelBuddyService:", err);
  process.exit(1);
}

// ✅ Required Environment Variables
const REQUIRED_ENV_VARS = [
  "PORT",
  "DATABASE_URL",
  "GEMINI_API_KEY",
  "TRAVEL_BUDDY_API_KEY",
];

// ✅ Check and log environment variables
console.log("✅ Environment variables loaded:");
const envSummary: Record<string, string> = {};

REQUIRED_ENV_VARS.forEach((key) => {
  if (!process.env[key]) {
    console.warn(`⚠️ Missing environment variable: ${key}`);
    envSummary[key] = "❌ Missing";
  } else {
    envSummary[key] = "✅ Present";
  }
});

envSummary["TRAVEL_BUDDY_BASE_URL"] =
  process.env.TRAVEL_BUDDY_BASE_URL || "https://visa-requirement.p.rapidapi.com";
envSummary["TRAVEL_BUDDY_HOST"] =
  process.env.TRAVEL_BUDDY_HOST || "visa-requirement.p.rapidapi.com";

console.log(envSummary);

const app = express();

// ✅ Enable CORS for all origins
app.use(cors());

// ✅ Extend IncomingMessage for rawBody (for webhook/signature verification)
declare module "http" {
  interface IncomingMessage {
    rawBody?: Buffer;
  }
}

// ✅ Capture raw JSON body (for webhooks if needed)
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.use(express.urlencoded({ extended: false }));

// ✅ Request logger middleware
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: any;

  const originalJson = res.json.bind(res);
  res.json = (body, ...args) => {
    capturedJsonResponse = body;
    return originalJson(body, ...args);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 120) logLine = logLine.slice(0, 119) + "…";
      log(logLine);
    }
  });

  next();
});

// ✅ Global error handler (must come after routes)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || 500;
  const message = err.message || "Internal Server Error";
  console.error("❌ Server error:", err);
  res.status(status).json({ error: message });
});

// ✅ Async startup (with route registration + TravelBuddy init)
(async () => {
  try {
    // ⏳ Register routes (this includes /api/visa)
    const server = await registerRoutes(app);

    // ✅ Fallback for TravelBuddy URLs
    process.env.TRAVEL_BUDDY_BASE_URL =
      process.env.TRAVEL_BUDDY_BASE_URL ||
      "https://visa-requirement.p.rapidapi.com";
    process.env.TRAVEL_BUDDY_HOST =
      process.env.TRAVEL_BUDDY_HOST || "visa-requirement.p.rapidapi.com";

    // ✅ Setup Vite in dev / serve static in prod
    if (app.get("env") === "development") {
      await setupVite(app, server);
    } else {
      serveStatic(app);
    }

    // ✅ Safe host + port
    const port = parseInt(process.env.PORT || "5000", 10);
    const host = process.env.HOST || "0.0.0.0";

    // ✅ Start server with graceful error handling
    server.on("error", (err: any) => {
      if (err && err.code === "EADDRINUSE") {
        console.error(`❌ Port ${port} is already in use. Please free the port or set PORT to a different value.`);
        process.exit(1);
      }
      console.error("❌ Server error:", err);
      process.exit(1);
    });

    server.listen(port, host, () => {
      log(`🚀 Server running on http://${host}:${port}`);
    });
  } catch (err) {
    console.error("❌ Startup error:", err);
    process.exit(1);
  }
})();
