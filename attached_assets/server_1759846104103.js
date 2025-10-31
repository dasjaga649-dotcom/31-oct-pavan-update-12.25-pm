// ✅ Must be the first line
require("dotenv").config({ path: __dirname + "/.env" });

const express = require("express");
const visaRoutes = require("./src/routes/visa");
// 🚨 CRITICAL: Import the database service to access the initialization function
const db = require("./src/db/db");

const app = express();

console.log("✅ Visa routes loaded successfully!");
app.use(express.json());

// Middleware to log incoming requests
app.use((req, res, next) => {
    console.log("➡️ Incoming Request:", req.method, req.url);
    next();
});

// Root route for health check
app.get("/", (req, res) => {
    res.json({ message: "GlobalVisaAI Chatbot backend is running!" });
});

// Visa route
app.use("/api/visa", visaRoutes);

const PORT = process.env.PORT || 8080;

/**
 * Main function to initialize services and start the server.
 */
async function startServer() {
    try {
        // 🚨 CRITICAL: WAIT for DB tables to be ready before starting the web server.
        // This ensures the "users" table exists before any request handlers try to query it.
        await db.ensureDatabaseInitialized();

        app.listen(PORT, () => {
            console.log(`✅ Server running on port ${PORT}`);
            console.log("📁 Loaded from:", __dirname);
            console.log("🔑 GEMINI_API_KEY:", process.env.GEMINI_API_KEY ? "Loaded ✅" : "Missing ❌");
            console.log("🌎 Travel Buddy Host:", process.env.TRAVEL_BUDDY_HOST ? "Loaded ✅" : "Missing ❌");
        });
    } catch (error) {
        console.error("🛑 Failed to start server due to critical error:", error.message);
        process.exit(1); // Exit if DB fails
    }
}

startServer();
