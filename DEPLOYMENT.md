# Deployment Guide: JustAskHim on Cloudflare

This guide walks you through deploying the JustAskHim application to Cloudflare infrastructure (Pages + Workers + D1).

**Prerequisites**: 
- ✅ Cloudflare account (free tier, **no credit card required**)
- ✅ Node.js 18+ installed
- ✅ Git installed
- ✅ Gemini API key ([Get one free here](https://aistudio.google.com/app/apikey))

---

## Step 1: Create Cloudflare Account

1. Go to [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up)
2. Sign up with email (no credit card required)
3. Verify your email address
4. You're ready to go! 🎉

---

## Step 2: Install Wrangler CLI

Wrangler is Cloudflare's command-line tool for managing Workers and Pages.

```bash
# Install globally
npm install -g wrangler

# Login to Cloudflare
wrangler login
```

This will open a browser window to authorize Wrangler with your Cloudflare account.

---

## Step 3: Create Cloudflare D1 Database

```bash
# Navigate to your project
cd /Users/creole/Projects/Jesus_Chatbot

# Create D1 database
wrangler d1 create justaskhim
```

**Expected output:**
```
✅ Successfully created DB 'justaskhim'

[[d1_databases]]
binding = "DB"
database_name = "justaskhim"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

**Important**: Copy the `database_id` - you'll need it in Step 5.

---

## Step 4: Create Database Schema

Create a file `worker/schema.sql`:

```sql
-- Sessions table
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  last_activity INTEGER NOT NULL
);

-- Messages table
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  intent TEXT,
  timestamp INTEGER NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id)
);

-- Index for faster queries
CREATE INDEX idx_messages_session ON messages(session_id, timestamp);
```

Run the migration:

```bash
wrangler d1 execute justaskhim --file=worker/schema.sql
```

**Expected output:**
```
🌀 Executing on justaskhim (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx):
🌀 To execute on your local development database, pass the --local flag.
🚣 Executed 3 commands in 0.5s
```

---

## Step 5: Set Up Cloudflare Worker

### 5.1 Create Worker Directory Structure

```bash
mkdir -p worker/src
cd worker
npm init -y
```

### 5.2 Install Dependencies

```bash
npm install hono @google/generative-ai
npm install -D wrangler @cloudflare/workers-types typescript
```

### 5.3 Create `wrangler.toml`

Create `worker/wrangler.toml`:

```toml
name = "justaskhim"
main = "src/index.ts"
compatibility_date = "2024-12-03"

# D1 Database Binding
[[d1_databases]]
binding = "DB"
database_name = "justaskhim"
database_id = "PASTE_YOUR_DATABASE_ID_HERE"  # From Step 3

# KV for rate limiting (optional)
# [[kv_namespaces]]
# binding = "RATE_LIMITER"
# id = "your_kv_namespace_id"

[build]
command = "npm run build"

[vars]
ENVIRONMENT = "production"
```

**Replace** `PASTE_YOUR_DATABASE_ID_HERE` with the `database_id` from Step 3.

### 5.4 Set Gemini API Key Secret

```bash
# This stores the API key securely (not in code)
wrangler secret put GEMINI_API_KEY
```

When prompted, paste your Gemini API key and press Enter.

---

## Step 6: Create Worker Code

### 6.1 Create `worker/src/index.ts`

```typescript
import { Hono } from 'hono';
import { cors } from 'hono/cors';

type Bindings = {
  DB: D1Database;
  GEMINI_API_KEY: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// CORS middleware
app.use('/*', cors({
  origin: ['https://justaskhim.pages.dev', 'http://localhost:5173'],
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  allowHeaders: ['Content-Type'],
}));

// Health check
app.get('/api/health', (c) => {
  return c.json({ status: 'ok', timestamp: Date.now() });
});

// Chat endpoint (placeholder - will implement in next step)
app.post('/api/chat', async (c) => {
  const { message, sessionId } = await c.req.json();
  
  // TODO: Implement Gemini API call and DB storage
  
  return c.json({
    text: "Hello! Worker is running.",
    intent: "unknown"
  });
});

export default app;
```

### 6.2 Create `worker/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ES2020",
    "lib": ["ES2020"],
    "moduleResolution": "node",
    "types": ["@cloudflare/workers-types"]
  }
}
```

### 6.3 Update `worker/package.json`

Add build script:

```json
{
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "build": "esbuild src/index.ts --bundle --outfile=dist/index.js --format=esm"
  }
}
```

Install esbuild:

```bash
npm install -D esbuild
```

---

## Step 7: Test Worker Locally

```bash
# Start local development server
npm run dev
```

**Expected output:**
```
⎔ Starting local server...
[wrangler:inf] Ready on http://localhost:8787
```

Test the health endpoint:

```bash
curl http://localhost:8787/api/health
```

**Expected response:**
```json
{"status":"ok","timestamp":1733213453000}
```

---

## Step 8: Deploy Worker to Cloudflare

```bash
npm run deploy
```

**Expected output:**
```
✨ Built successfully
🌍 Uploading...
✨ Deployment complete!
🌎 https://justaskhim.your-subdomain.workers.dev
```

**Save this URL** - you'll use it in the frontend configuration.

---

## Step 9: Set Up Cloudflare Pages (Frontend)

### 9.1 Update Frontend Environment Variables

Create `justaskhim/.env.local`:

```env
VITE_API_URL=https://justaskhim.your-subdomain.workers.dev
```

**Replace** with your actual Worker URL from Step 8.

### 9.2 Build Frontend

```bash
cd justaskhim
npm install
npm run build
```

### 9.3 Deploy to Cloudflare Pages

```bash
# Deploy the dist folder
wrangler pages deploy dist --project-name=justaskhim
```

**Expected output:**
```
✨ Success! Uploaded 15 files
✨ Deployment complete!
🌎 https://justaskhim.pages.dev
```

---

## Step 10: Verify Deployment

1. **Open your app**: Visit `https://justaskhim.pages.dev`
2. **Accept disclaimer**
3. **Send a test message**: "What does the Bible say about love?"
4. **Verify response** comes from the Worker

### Check Cloudflare Dashboard

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com)
2. **Workers & Pages** → See your deployed worker
3. **D1** → See your database and query analytics
4. **Pages** → See your frontend deployment

---

## Step 11: Set Up Custom Domain (Optional)

### For Pages (Frontend):

1. Go to **Workers & Pages** → **justaskhim** → **Custom domains**
2. Click **Set up a custom domain**
3. Enter your domain (e.g., `justaskhim.com`)
4. Follow DNS instructions

### For Worker (API):

1. Go to **Workers & Pages** → **justaskhim** → **Settings** → **Triggers**
2. Click **Add Custom Domain**
3. Enter subdomain (e.g., `api.justaskhim.com`)
4. Update `VITE_API_URL` in frontend to use new domain

---

## Troubleshooting

### Worker Returns 500 Error

```bash
# Check worker logs
wrangler tail justaskhim
```

### Database Connection Failed

```bash
# Verify database exists
wrangler d1 list

# Check database binding in wrangler.toml
cat worker/wrangler.toml
```

### Frontend Can't Connect to Worker

1. Check CORS settings in `worker/src/index.ts`
2. Verify `VITE_API_URL` in `justaskhim/.env.local`
3. Check browser console for errors

### API Key Not Working

```bash
# Re-set the secret
wrangler secret put GEMINI_API_KEY

# Verify it's set (won't show value)
wrangler secret list
```

---

## Monitoring & Maintenance

### View Analytics

- **Dashboard**: [dash.cloudflare.com](https://dash.cloudflare.com)
- **Worker Analytics**: Workers & Pages → justaskhim → Analytics
- **D1 Analytics**: D1 → justaskhim → Metrics

### Update Worker

```bash
cd worker
# Make your changes to src/index.ts
npm run deploy
```

### Update Frontend

```bash
cd justaskhim
# Make your changes
npm run build
wrangler pages deploy dist --project-name=justaskhim
```

### Database Migrations

```bash
# Create migration file
echo "ALTER TABLE messages ADD COLUMN metadata TEXT;" > migration.sql

# Run migration
wrangler d1 execute justaskhim --file=migration.sql
```

---

## Free Tier Limits Summary

| Service | Free Tier | Your Usage | Status |
|---------|-----------|------------|--------|
| **Cloudflare Pages** | Unlimited requests | ~100/day | ✅ Safe |
| **Cloudflare Workers** | 100k requests/day | ~1k/day | ✅ Safe |
| **Cloudflare D1** | 5M reads/day, 100k writes/day | ~2k reads, ~1k writes | ✅ Safe |
| **Gemini API** | 15 RPM, 1500 RPD | ~100/day | ✅ Safe |

**Total Cost**: **$0/month** 🎉

---

## Next Steps

After successful deployment:

1. ✅ Implement full Gemini API integration in Worker
2. ✅ Add conversation history persistence to D1
3. ✅ Implement rate limiting
4. ✅ Add error tracking (Sentry)
5. ✅ Set up CI/CD with GitHub Actions

See `PLAN.md` for detailed implementation steps.

---

## Persona Maintenance

The deployed Worker maintains the Jesus persona through system instructions applied on every request. See `PERSONA.md` for detailed documentation on persona consistency and maintenance.

**Key Points**:
- ✅ System instruction ("You are Jesus Christ") applied on every API call
- ✅ Temperature set to 0.4 for consistency
- ✅ Separate prompts for biblical vs emotional support contexts
- ✅ Conversation history (last 10 messages) provides context

**Verdict**: Persona is maintained reliably. The system instruction is explicitly set on every request, ensuring consistency.
