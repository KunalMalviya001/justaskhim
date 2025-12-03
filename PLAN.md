# Cloud Migration Plan: Jesus_Chatbot

## Overview

Migrate the Jesus_Chatbot from a local development setup to a production-ready cloud architecture using Cloudflare's edge infrastructure and a free-tier database solution.

**Current State**: Standalone CLI apps and React SPA with direct Gemini API calls from the frontend.

**Target State**: 
- **Frontend**: React SPA deployed on Cloudflare Pages
- **Backend**: Secure API on Cloudflare Workers using Hono framework
- **Database**: Free-tier database for conversation history persistence
- **Security**: API keys secured server-side, rate limiting, CORS protection

---

## User Review Required

> [!IMPORTANT]
> **Database Selection Required**: This plan presents four free-tier database options. Please review the comparison table below and confirm your preferred choice before implementation begins.

> [!WARNING]
> **Breaking Change**: The frontend will no longer make direct Gemini API calls. All AI interactions will be proxied through the Cloudflare Workers backend, requiring frontend code refactoring.

> [!CAUTION]
> **API Key Security**: The current web app exposes the Gemini API key in the frontend bundle (`process.env.API_KEY`). This **must** be migrated to server-side environment variables to prevent unauthorized usage.

---

## Database Options Comparison

| Feature | **Cloudflare D1** | **Supabase** | **Neon** | **MongoDB Atlas** |
|---------|-------------------|--------------|----------|-------------------|
| **Type** | SQLite (Edge) | PostgreSQL | PostgreSQL | NoSQL (Document) |
| **Free Tier** | 5GB storage, 5M reads/day | 500MB, 2 projects | 0.5GB, 1 project | 512MB, Shared cluster |
| **Latency** | ⚡ Ultra-low (edge) | ~50-200ms | ~50-150ms | ~100-300ms |
| **CF Workers Integration** | ✅ Native | ✅ REST API | ✅ REST API | ✅ REST API |
| **Schema Management** | SQL migrations | Built-in migrations | SQL migrations | Schema-less |
| **Real-time Features** | ❌ No | ✅ Yes | ❌ No | ✅ Change Streams |
| **Complexity** | Low | Medium | Low | Medium |
| **Best For** | Edge-first apps | Full-featured apps | Simple SQL apps | Flexible schemas |

**Selected Database**: **Cloudflare D1** ✅

**Why D1?**
- ✅ **No credit card required** for free tier
- ✅ Native Cloudflare Workers integration (zero-latency binding)
- ✅ Generous free tier: 5GB storage, 5M reads/day, 100k writes/day
- ✅ Edge-optimized with global replication
- ✅ No connection overhead or cold starts

---

## Proposed Changes

### Backend (Cloudflare Workers)

#### [NEW] [worker/src/index.ts](file:///Users/creole/Projects/Jesus_Chatbot/worker/src/index.ts)

- **Hono API Framework**: Lightweight, secure, TypeScript-first framework for Cloudflare Workers
- **Endpoints**:
  - `POST /api/chat` - Main chat endpoint (intent classification + response generation)
  - `GET /api/health` - Health check endpoint
  - `POST /api/history` - Save conversation history to database
  - `GET /api/history/:sessionId` - Retrieve conversation history
- **Security Features**:
  - CORS middleware with origin whitelist
  - Rate limiting using Cloudflare Workers KV
  - API key validation for Gemini API (server-side only)
  - Input sanitization and validation
  - Request size limits

#### [NEW] [worker/src/services/gemini.ts](file:///Users/creole/Projects/Jesus_Chatbot/worker/src/services/gemini.ts)

- Migrate Gemini API logic from frontend to backend
- Use `@google/generative-ai` package
- Implement retry logic and error handling
- Standardize on `gemini-2.0-flash-exp` model (latest, fastest)

#### [NEW] [worker/src/db/schema.ts](file:///Users/creole/Projects/Jesus_Chatbot/worker/src/db/schema.ts)

Database schema for conversation persistence:

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  last_activity INTEGER NOT NULL
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL, -- 'user' or 'model'
  content TEXT NOT NULL,
  intent TEXT, -- 'biblical' or 'emotional_support'
  timestamp INTEGER NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id)
);

CREATE INDEX idx_messages_session ON messages(session_id, timestamp);
```

#### [NEW] [worker/wrangler.toml](file:///Users/creole/Projects/Jesus_Chatbot/worker/wrangler.toml)

Cloudflare Workers configuration:
- Environment variables binding
- D1 database binding
- KV namespace for rate limiting
- Custom domain routing

---

### Frontend (Cloudflare Pages)

#### [MODIFY] [justaskhim/services/gemini.ts](file:///Users/creole/Projects/Jesus_Chatbot/justaskhim/services/gemini.ts)

- **Remove**: Direct Gemini API client initialization
- **Add**: HTTP client to call Cloudflare Workers API
- **Change**: Replace `sendMessageToJesus()` to use `fetch()` to backend endpoint
- **Add**: Session ID management for conversation persistence

#### [MODIFY] [justaskhim/App.tsx](file:///Users/creole/Projects/Jesus_Chatbot/justaskhim/App.tsx)

- **Add**: Session ID initialization (UUID v4)
- **Add**: Error boundary for API failures
- **Add**: Retry logic for failed requests
- **Update**: Loading states to reflect backend processing

#### [NEW] [justaskhim/public/_headers](file:///Users/creole/Projects/Jesus_Chatbot/justaskhim/public/_headers)

Cloudflare Pages security headers:
- CSP (Content Security Policy)
- X-Frame-Options
- X-Content-Type-Options

#### [NEW] [justaskhim/public/_redirects](file:///Users/creole/Projects/Jesus_Chatbot/justaskhim/public/_redirects)

SPA routing configuration for Cloudflare Pages.

---

### Configuration & Deployment

#### [NEW] [worker/package.json](file:///Users/creole/Projects/Jesus_Chatbot/worker/package.json)

Dependencies:
- `hono` - Web framework
- `@google/generative-ai` - Gemini API client
- `@cloudflare/workers-types` - TypeScript types
- `wrangler` - Cloudflare CLI

#### [NEW] [.github/workflows/deploy.yml](file:///Users/creole/Projects/Jesus_Chatbot/.github/workflows/deploy.yml)

CI/CD pipeline:
1. Build frontend (Vite)
2. Deploy frontend to Cloudflare Pages
3. Build backend (esbuild via Wrangler)
4. Deploy backend to Cloudflare Workers
5. Run database migrations

#### [MODIFY] [justaskhim/vite.config.ts](file:///Users/creole/Projects/Jesus_Chatbot/justaskhim/vite.config.ts)

- Remove `API_KEY` from environment variables
- Add `VITE_API_URL` for backend endpoint
- Configure build output for Cloudflare Pages

---

## Architecture Diagram

```mermaid
graph TB
    User[User Browser]
    CFPages[Cloudflare Pages<br/>React Frontend]
    CFWorker[Cloudflare Workers<br/>Hono API]
    D1[(Cloudflare D1<br/>SQLite Database)]
    Gemini[Google Gemini API]
    
    User -->|HTTPS| CFPages
    CFPages -->|POST /api/chat| CFWorker
    CFWorker -->|Query/Insert| D1
    CFWorker -->|AI Request| Gemini
    Gemini -->|AI Response| CFWorker
    CFWorker -->|JSON Response| CFPages
    CFPages -->|Render| User
    
    style CFPages fill:#f9a825
    style CFWorker fill:#f9a825
    style D1 fill:#4285f4
    style Gemini fill:#34a853
```

---

## Security Enhancements

### 1. API Key Management
- **Before**: `process.env.API_KEY` exposed in frontend bundle
- **After**: Stored in Cloudflare Workers secrets (`wrangler secret put GEMINI_API_KEY`)

### 2. Rate Limiting
```typescript
// Cloudflare Workers KV-based rate limiting
const rateLimiter = {
  limit: 20, // requests per window
  window: 60 * 1000, // 1 minute
};
```

### 3. CORS Protection
```typescript
// Only allow requests from production domain
const allowedOrigins = [
  'https://justaskhim.pages.dev',
  'https://yourdomain.com'
];
```

### 4. Input Validation
- Maximum message length: 1000 characters
- Sanitize HTML/script tags
- Validate session ID format (UUID v4)

---

## Migration Steps

### Phase 1: Backend Setup (Cloudflare Workers)
1. Initialize Wrangler project: `npm create cloudflare@latest worker`
2. Install Hono: `npm install hono`
3. Create D1 database: `wrangler d1 create jesus-chatbot-db`
4. Implement API endpoints with Gemini integration
5. Set up environment secrets: `wrangler secret put GEMINI_API_KEY`
6. Deploy to staging: `wrangler deploy --env staging`

### Phase 2: Database Setup
1. Run schema migrations: `wrangler d1 execute jesus-chatbot-db --file=./schema.sql`
2. Test CRUD operations locally: `wrangler dev`
3. Verify data persistence

### Phase 3: Frontend Migration
1. Update `gemini.ts` to use backend API
2. Add session management
3. Remove Gemini API client code
4. Update environment variables
5. Test locally against deployed backend

### Phase 4: Deployment
1. Build frontend: `npm run build`
2. Deploy to Cloudflare Pages: `wrangler pages deploy dist`
3. Configure custom domain (optional)
4. Set up GitHub Actions for CI/CD

### Phase 5: Verification
1. Test chat functionality end-to-end
2. Verify conversation history persistence
3. Test rate limiting and error handling
4. Monitor Cloudflare Analytics for errors

---

## Verification Plan

### Automated Tests

**Backend API Tests** (using Vitest + Miniflare):
```bash
# Test suite for Cloudflare Workers
npm run test:worker

# Tests to implement:
- POST /api/chat returns valid response
- Intent classification works correctly
- Rate limiting blocks excessive requests
- Database operations succeed
- Error handling returns proper status codes
```

**Frontend Integration Tests** (using Playwright):
```bash
# End-to-end tests
npm run test:e2e

# Tests to implement:
- User can send message and receive response
- Conversation history persists across page reloads
- Error states display correctly
- Loading states work properly
```

### Manual Verification

1. **Functional Testing**:
   - Send biblical question → Verify biblical response with scripture citations
   - Send emotional support request → Verify compassionate response
   - Test conversation continuity (follow-up questions)
   - Clear chat history → Verify new session created

2. **Performance Testing**:
   - Measure API response time (target: <2 seconds)
   - Test with 10 concurrent users
   - Verify edge caching works (static assets)

3. **Security Testing**:
   - Verify API key not exposed in browser DevTools
   - Test rate limiting (send 25 requests in 1 minute)
   - Verify CORS blocks unauthorized origins
   - Check CSP headers in browser

4. **Database Testing**:
   - Create 100 messages → Verify all stored correctly
   - Retrieve conversation history → Verify correct order
   - Test session cleanup (optional: delete old sessions)

---

## Cost Analysis (Free Tier Limits)

| Service | Free Tier | Expected Usage | Status |
|---------|-----------|----------------|--------|
| **Cloudflare Pages** | Unlimited requests, 500 builds/month | ~10 builds/month | ✅ Well within limits |
| **Cloudflare Workers** | 100k requests/day | ~1k requests/day | ✅ Well within limits |
| **Cloudflare D1** | 5M reads/day, 100k writes/day | ~2k reads/day, ~1k writes/day | ✅ Well within limits |
| **Gemini API** | 15 RPM, 1M TPM, 1500 RPD (free tier) | ~100 requests/day | ✅ Well within limits |

**Total Monthly Cost**: **$0** (all services remain within free tiers)

---

## Rollback Plan

If issues arise during migration:

1. **Frontend**: Revert to direct Gemini API calls by restoring `justaskhim/services/gemini.ts`
2. **Backend**: Roll back Worker deployment: `wrangler rollback`
3. **Database**: D1 data is persistent; no action needed
4. **DNS**: Update Cloudflare Pages custom domain back to old hosting

---

## Post-Migration Enhancements (Optional)

1. **Analytics**: Integrate Cloudflare Web Analytics
2. **Monitoring**: Set up Sentry for error tracking
3. **Caching**: Implement response caching for common questions
4. **Multi-language**: Add i18n support
5. **Voice Input**: Integrate Web Speech API
6. **Admin Dashboard**: View conversation analytics and moderate content

---

## Timeline Estimate

- **Phase 1 (Backend)**: 4-6 hours
- **Phase 2 (Database)**: 2-3 hours
- **Phase 3 (Frontend)**: 3-4 hours
- **Phase 4 (Deployment)**: 1-2 hours
- **Phase 5 (Verification)**: 2-3 hours

**Total**: 12-18 hours of development time
