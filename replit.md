# GlobalVisaAI - Intelligent Visa Assistant

## Overview

GlobalVisaAI is an AI-powered chatbot application that helps users navigate visa requirements and travel documentation. The system provides intelligent assistance for checking visa requirements, exploring visa-free destinations, comparing passport strengths, and understanding visa types. It leverages Google's Gemini AI for natural language understanding and integrates with external travel APIs to provide accurate, real-time visa information.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Technology Stack:**
- React with TypeScript for type-safe component development
- Vite as the build tool and development server
- Wouter for lightweight client-side routing
- TanStack Query (React Query) for server state management and caching
- Tailwind CSS with shadcn/ui component library for consistent UI design

**Design Decisions:**
- **Component-based UI**: Uses shadcn/ui's "New York" style variant with Radix UI primitives for accessible, customizable components
- **Responsive Design**: Mobile-first approach with dedicated mobile and desktop layouts, including a collapsible sidebar and floating action button for mobile
- **Real-time Chat Interface**: Message-based UI with typing indicators, message history, and quick action prompts
- **State Management**: React hooks for local state, TanStack Query for server state with automatic caching and background refetching disabled for chat consistency

### Backend Architecture

**Technology Stack:**
- Express.js (Node.js) with TypeScript for the API server
- Drizzle ORM for database operations
- PostgreSQL (via @neondatabase/serverless) for data persistence
- Google Generative AI (Gemini 2.5 Flash) for natural language processing
- In-memory storage fallback via MemStorage class

**Core Services:**

1. **AI Service (geminiService.ts)**
   - **Purpose**: Processes user messages to extract intent and parameters
   - **Implementation**: Uses Gemini API with structured JSON schema for intent parsing
   - **Rationale**: Separates NLU concerns from business logic, enabling accurate parameter extraction for visa queries

2. **Travel Buddy Service (travelBuddyService.ts)**
   - **Purpose**: Interfaces with external RapidAPI visa requirement service
   - **Implementation**: HTTP client with rate limit handling and error recovery
   - **Rationale**: Abstracts third-party API integration with graceful degradation when API limits are reached

3. **Storage Layer (storage.ts)**
   - **Purpose**: Provides data persistence abstraction
   - **Implementation**: Interface-based design with in-memory implementation (MemStorage)
   - **Rationale**: Enables easy swapping between storage backends (memory vs. database) without changing business logic
   - **Note**: Currently uses in-memory storage; database implementation pending

### Data Architecture

**Database Schema (shared/schema.ts):**

1. **users table**: Basic authentication (username/password)
2. **visa_users table**: User profile with nationality, passport country, purpose, session state (JSONB for flexible state management)
3. **visa_cache table**: Caches external API responses with nationality, destination, endpoint, and query parameters
4. **chat_messages table**: Stores conversation history with userId, message, response, and timestamps

**Design Rationale:**
- JSONB fields for session_state enable flexible storage of conversation context without schema changes
- Separate visa_cache table optimizes external API usage and reduces costs
- Drizzle ORM with PostgreSQL dialect provides type-safe database operations with migration support

### API Structure

**Main Endpoints:**

1. `GET /api/health` - Health check endpoint
2. `POST /api/visa/chat` - Primary chat interface
   - Accepts: `{ userMessage: string }`
   - Returns: `{ reply: string, timestamp: string }`
   - Validates input with Zod schema

**Request Flow:**
1. User message validated via Zod schema
2. Message processed by Gemini AI for intent extraction
3. Missing parameters identified and user prompted for clarification
4. Complete requests routed to Travel Buddy API (with cache check)
5. AI generates natural language response from API data
6. Conversation stored in chat history

### Authentication & Session Management

**Current Implementation:**
- Mock user ID system (`global_visa_user_session_1`)
- Session state stored in database via sessionState JSONB field
- X-User-ID header support for future authentication integration

**Future Considerations:**
- JWT-based authentication
- Express session middleware with connect-pg-simple for PostgreSQL-backed sessions
- User registration and login flows

## External Dependencies

### Third-Party APIs

1. **Google Generative AI (Gemini)**
   - Model: gemini-2.5-flash
   - Purpose: Natural language understanding and response generation
   - Configuration: Requires `GEMINI_API_KEY` environment variable
   - Usage: Intent parsing with JSON schema, conversational responses

2. **Travel Buddy API (RapidAPI)**
   - Host: visa-requirement.p.rapidapi.com
   - Purpose: Visa requirement data, visa maps, passport rankings
   - Configuration: Requires `TRAVEL_BUDDY_API_KEY`, `TRAVEL_BUDDY_HOST`, `TRAVEL_BUDDY_BASE_URL`
   - Rate Limiting: Handles 429 errors with graceful degradation

### Database

- **PostgreSQL** via Neon serverless driver (@neondatabase/serverless)
- Configuration: `DATABASE_URL` environment variable
- ORM: Drizzle with migration support (drizzle-kit)
- Connection pooling handled by Neon serverless driver

### UI Component Libraries

1. **Radix UI**: Headless accessible components (dialogs, dropdowns, tooltips, etc.)
2. **shadcn/ui**: Pre-styled components built on Radix UI
3. **Tailwind CSS**: Utility-first styling with CSS variables for theming
4. **Lucide React**: Icon library

### Build & Development Tools

1. **Vite**: Frontend build tool with HMR, React plugin, and Replit-specific plugins
2. **TypeScript**: Type safety across frontend and backend
3. **ESBuild**: Backend bundling for production
4. **TSX**: TypeScript execution for development server

### Development Environment

- **Replit-specific**: Cartographer plugin for code navigation, dev banner, runtime error modal
- **Path Aliases**: `@/` for client src, `@shared/` for shared schema, `@assets/` for attached assets
- **Environment Variables**: dotenv for configuration management