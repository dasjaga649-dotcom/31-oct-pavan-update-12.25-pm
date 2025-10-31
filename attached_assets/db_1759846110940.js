// ⚠️ IMPORTANT: You must install 'pg' (npm install pg) and ensure PostgreSQL is running.
const { Pool } = require('pg');

// Initialize the PostgreSQL Connection Pool
const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
});

pool.on('error', (err) => {
    console.error('❌ Database connection pool error:', err);
});

let dbInitialized = false;

// --- Database Initialization ---

const CREATE_USER_TABLE = `
    CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100) NULL,
        nationality VARCHAR(50) NULL,
        passport_country VARCHAR(50) NULL,
        purpose TEXT NULL,
        contact_info VARCHAR(100) NULL,
        session_state JSONB DEFAULT '{}'
    );`;

const CREATE_CACHE_TABLE = `
    CREATE TABLE IF NOT EXISTS visa_cache (
        id SERIAL PRIMARY KEY,
        nationality VARCHAR(50) NOT NULL,
        destination VARCHAR(50),
        endpoint VARCHAR(100) NOT NULL,
        query_params TEXT UNIQUE,
        response JSONB NOT NULL,
        last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );`;

/**
 * Ensures database connection and required tables exist.
 */
async function ensureDatabaseInitialized() {
    if (dbInitialized) return;
    try {
        await pool.query(CREATE_USER_TABLE);
        await pool.query(CREATE_CACHE_TABLE);
        dbInitialized = true;
        console.log("✅ Database tables initialized (users, visa_cache).");
    } catch (err) {
        console.error("❌ Error initializing database tables:", err);
        throw err;
    }
}

// --- User Data Functions ---

/**
 * Fetches user data by ID. Returns a default object if not found.
 */
async function getUserData(userId) {
    if (!dbInitialized) return createDefaultUserData(userId);

    try {
        const res = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
        if (res.rows.length > 0) {
            return res.rows[0];
        }
        return createDefaultUserData(userId);
    } catch (err) {
        console.error("❌ Error fetching user data:", err);
        return createDefaultUserData(userId);
    }
}

/**
 * Creates a default user data object.
 */
function createDefaultUserData(userId) {
    return {
        id: userId,
        name: null,
        nationality: null,
        passport_country: null,
        purpose: null,
        contact_info: null,
        session_state: {},
    };
}

/**
 * Saves or updates user data.
 * FIX: Using EXCLUDED.column_name to prevent the "column id specified more than once" error.
 */
async function saveUserData(userData) {
    if (!dbInitialized) return;

    // Destructure for clarity
    const { id, name, nationality, passport_country, purpose, contact_info, session_state } = userData;
    const sessionStateJson = JSON.stringify(session_state);

    // Use $N placeholders for all values
    const values = [
        id, name, nationality, passport_country, purpose, contact_info, sessionStateJson
    ];

    const sql = `
        INSERT INTO users (id, name, nationality, passport_country, purpose, contact_info, session_state)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
        ON CONFLICT (id) 
        DO UPDATE SET 
            name = EXCLUDED.name,
            nationality = EXCLUDED.nationality,
            passport_country = EXCLUDED.passport_country,
            purpose = EXCLUDED.purpose,
            contact_info = EXCLUDED.contact_info,
            session_state = EXCLUDED.session_state;
    `;

    try {
        await pool.query(sql, values);
    } catch (err) {
        console.error("❌ Error saving user data:", err);
    }
}

// --- Caching Functions ---

function createCacheKey(endpoint, params) {
    const key = JSON.stringify({ endpoint, ...params });
    return key;
}

async function getCache(endpoint, params) {
    if (!dbInitialized) return null;

    const queryKey = createCacheKey(endpoint, params);
    const res = await pool.query(
        `SELECT response FROM visa_cache 
         WHERE query_params = $1 
         AND last_updated > NOW() - INTERVAL '7 days'`,
        [queryKey]
    );

    return res.rows.length > 0 ? res.rows[0].response : null;
}

async function setCache(endpoint, params, response) {
    if (!dbInitialized) return;

    const queryKey = createCacheKey(endpoint, params);
    const destination = params.destination || null;

    const sql = `
        INSERT INTO visa_cache (nationality, destination, endpoint, query_params, response)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (query_params) 
        DO UPDATE SET 
            response = $5, 
            last_updated = CURRENT_TIMESTAMP;
    `;

    try {
        await pool.query(sql, [params.nationality, destination, endpoint, queryKey, JSON.stringify(response)]);
    } catch (err) {
        // Log the error but continue execution
        console.error("❌ Error setting cache data:", err);
    }
}

module.exports = {
    ensureDatabaseInitialized,
    getUserData,
    saveUserData,
    getCache,
    setCache,
};
