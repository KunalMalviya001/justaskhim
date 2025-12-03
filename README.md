# Jesus Chatbot - Cloud Migration Complete ✅

This project has been migrated to a secure, production-ready cloud architecture using Cloudflare infrastructure.

## 🏗️ Architecture

```
User Browser
    ↓
Cloudflare Pages (Frontend - React SPA)
    ↓
Cloudflare Workers (Backend API - Hono)
    ↓
├─→ Cloudflare D1 (SQLite Database)
└─→ Google Gemini API (AI Responses)
```

## 📁 Project Structure

```
Jesus_Chatbot/
├── worker/                 # Cloudflare Worker backend
│   ├── src/
│   │   ├── index.ts       # Main API entry point
│   │   ├── types.ts       # TypeScript definitions
│   │   ├── services/
│   │   │   └── gemini.ts  # Gemini API integration
│   │   ├── db/
│   │   │   └── database.ts # D1 database operations
│   │   └── middleware/
│   │       └── security.ts # Security middleware
│   ├── schema.sql         # Database schema
│   ├── wrangler.toml      # Worker configuration
│   └── package.json
│
├── justaskhim/            # Frontend React app
│   ├── App.tsx            # Main app component
│   ├── services/
│   │   └── gemini.ts      # API client (calls Worker)
│   ├── public/
│   │   ├── _headers       # Cloudflare Pages headers
│   │   └── _redirects     # SPA routing config
│   └── package.json
│
├── DEPLOYMENT.md          # Step-by-step deployment guide
├── PLAN.md               # Migration plan and architecture
└── README.md             # This file
```

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- Cloudflare account (free tier, no credit card required)
- Gemini API key ([Get one free](https://aistudio.google.com/app/apikey))

### 1. Deploy Backend (Worker)

```bash
cd worker

# Install dependencies
npm install

# Login to Cloudflare
wrangler login

# Create D1 database
wrangler d1 create jesus-chatbot-db
# Copy the database_id and update wrangler.toml

# Run database migration
wrangler d1 execute jesus-chatbot-db --file=schema.sql

# Set Gemini API key
wrangler secret put GEMINI_API_KEY

# Deploy
npm run deploy
```

### 2. Deploy Frontend (Pages)

```bash
cd justaskhim

# Install dependencies
npm install

# Create .env.local with your Worker URL
echo "VITE_API_URL=https://jesus-chatbot-api.YOUR-SUBDOMAIN.workers.dev" > .env.local

# Build
npm run build

# Deploy to Cloudflare Pages
wrangler pages deploy dist --project-name=justaskhim
```

### 3. Update CORS

After deployment, update `worker/src/index.ts` to add your Pages URL to `ALLOWED_ORIGINS`, then redeploy the worker.

## 🔒 Security Features

### ✅ Implemented

- **API Key Protection**: Gemini API key stored server-side only
- **Rate Limiting**: 20 requests per minute per IP
- **Input Validation**: Message length limits, sanitization, UUID validation
- **CORS Protection**: Whitelist-based origin checking
- **Security Headers**: XSS, clickjacking, MIME-sniffing protection
- **Privacy**: IP addresses hashed (SHA-256) before storage
- **Session Management**: Secure UUID v4 session IDs
- **Error Handling**: No internal error exposure in production

### 🛡️ Security Middleware

1. **Rate Limiter**: Prevents abuse with per-IP limits
2. **Input Sanitizer**: Removes control characters, validates length
3. **CORS Middleware**: Only allows whitelisted origins
4. **Security Headers**: Comprehensive HTTP security headers
5. **Error Handler**: Graceful error handling without leaking internals

## 📊 Database Schema

```sql
sessions (
  id TEXT PRIMARY KEY,
  created_at INTEGER,
  last_activity INTEGER,
  user_agent TEXT,
  ip_hash TEXT
)

messages (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  role TEXT,
  content TEXT,
  intent TEXT,
  timestamp INTEGER
)
```

## 🌐 API Endpoints

### POST /api/chat
Send a message to the chatbot.

**Request:**
```json
{
  "message": "What does the Bible say about love?",
  "sessionId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response:**
```json
{
  "text": "I am love itself...",
  "intent": "biblical",
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp": 1733213453000
}
```

### GET /api/history/:sessionId
Retrieve conversation history.

### DELETE /api/history/:sessionId
Clear conversation history.

### GET /api/health
Health check endpoint.

## 💰 Cost Analysis

All services remain within free tiers:

| Service | Free Tier | Expected Usage | Cost |
|---------|-----------|----------------|------|
| Cloudflare Pages | Unlimited | ~100 requests/day | $0 |
| Cloudflare Workers | 100k requests/day | ~1k requests/day | $0 |
| Cloudflare D1 | 5M reads/day, 100k writes/day | ~2k reads, ~1k writes | $0 |
| Gemini API | 1500 requests/day | ~100 requests/day | $0 |

**Total: $0/month** 🎉

## 🧪 Local Development

### Run Worker Locally

```bash
cd worker
npm run dev
# Available at http://localhost:8787
```

### Run Frontend Locally

```bash
cd justaskhim
npm run dev
# Available at http://localhost:5173
```

Make sure to set `VITE_API_URL=http://localhost:8787` in `.env.local` for local development.

## 📝 Environment Variables

### Worker (Cloudflare Secrets)
- `GEMINI_API_KEY` - Your Google Gemini API key

### Frontend (.env.local)
- `VITE_API_URL` - Worker API URL

## 🔍 Monitoring

### View Logs
```bash
wrangler tail jesus-chatbot-api
```

### Analytics
- **Worker**: Cloudflare Dashboard → Workers & Pages → jesus-chatbot-api → Analytics
- **D1**: Cloudflare Dashboard → D1 → jesus-chatbot-db → Metrics
- **Pages**: Cloudflare Dashboard → Workers & Pages → justaskhim → Analytics

## 🐛 Troubleshooting

### Worker Returns 500
```bash
wrangler tail jesus-chatbot-api
```

### Frontend Can't Connect
1. Check CORS settings in `worker/src/index.ts`
2. Verify `VITE_API_URL` in `.env.local`
3. Check browser console for errors

### Rate Limited
Wait 60 seconds or adjust limits in `wrangler.toml`

## 📚 Documentation

- [DEPLOYMENT.md](./DEPLOYMENT.md) - Detailed deployment guide
- [PLAN.md](./PLAN.md) - Architecture and migration plan
- [worker/README.md](./worker/README.md) - Worker API documentation

## 🎯 Next Steps

- [ ] Set up custom domain
- [ ] Configure CI/CD with GitHub Actions
- [ ] Add error tracking (Sentry)
- [ ] Implement analytics
- [ ] Add multi-language support

## 📄 License

MIT

---

**Built with ❤️ using Cloudflare's edge infrastructure**
