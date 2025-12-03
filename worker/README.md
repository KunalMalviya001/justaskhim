# JustAskHim Worker API

Secure Cloudflare Worker backend for the JustAskHim application.

## Features

- ✅ **Secure API**: All Gemini API calls server-side
- ✅ **Rate Limiting**: 20 requests per minute per IP
- ✅ **Input Validation**: Message length limits and sanitization
- ✅ **CORS Protection**: Whitelist-based origin checking
- ✅ **D1 Database**: **Persistent conversation history** - All messages stored in Cloudflare D1, survives restarts and deployments
- ✅ **Privacy**: IP addresses hashed before storage
- ✅ **Security Headers**: XSS, clickjacking, and MIME-sniffing protection
- ✅ **Persona Consistency**: System instructions ensure Jesus persona is maintained on every request

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Create D1 Database

```bash
wrangler d1 create justaskhim
```

Copy the `database_id` from the output and update `wrangler.toml`.

### 3. Run Database Migration

```bash
wrangler d1 execute justaskhim --file=schema.sql
```

### 4. Set Gemini API Key

```bash
wrangler secret put GEMINI_API_KEY
```

Paste your Gemini API key when prompted.

### 5. Update Allowed Origins

Edit `src/index.ts` and add your production domain to `ALLOWED_ORIGINS`.

## Development

```bash
npm run dev
```

The worker will be available at `http://localhost:8787`.

## Deployment

```bash
npm run deploy
```

## API Endpoints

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
  "text": "I am love itself (1 John 4:8)...",
  "intent": "biblical",
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp": 1733213453000
}
```

### GET /api/history/:sessionId

Retrieve conversation history for a session.

**Response:**
```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "messages": [...],
  "count": 10
}
```

### DELETE /api/history/:sessionId

Clear conversation history for a session.

### GET /api/health

Health check endpoint.

## Security Features

### Rate Limiting
- 20 requests per minute per IP address
- Returns 429 with `Retry-After` header when exceeded

### Input Validation
- Maximum message length: 1000 characters (configurable)
- Session ID must be valid UUID v4
- Sanitizes control characters from input

### CORS
- Whitelist-based origin checking
- Only allows specified domains

### Privacy
- IP addresses are SHA-256 hashed before storage
- No PII stored in database

### Security Headers
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`

## Environment Variables

Set in `wrangler.toml`:

- `MAX_MESSAGE_LENGTH`: Maximum message length (default: 1000)
- `RATE_LIMIT_REQUESTS`: Requests per window (default: 20)
- `RATE_LIMIT_WINDOW_MS`: Rate limit window in ms (default: 60000)

## Secrets

Set with `wrangler secret put`:

- `GEMINI_API_KEY`: Your Google Gemini API key

## Database Schema

See `schema.sql` for the complete schema.

**Tables:**
- `sessions`: User sessions with hashed IP and user agent
- `messages`: Conversation messages with intent classification

**History Persistence:**
- All messages are automatically saved to the database
- Last 10 messages are retrieved per request for context
- History persists across browser sessions, deployments, and restarts
- To view history: `wrangler d1 execute justaskhim --command="SELECT * FROM messages WHERE session_id = 'SESSION_ID' ORDER BY timestamp;"`

## Testing

```bash
# Run tests
npm test

# Type check
npm run type-check
```

## Persona Maintenance

The Worker maintains the Jesus persona through:

1. **System Instructions**: Applied on every request
   - Biblical mode: `BIBLICAL_SYSTEM_INSTRUCTION` (scripture-focused, divine authority)
   - Emotional support mode: `SUPPORT_SYSTEM_INSTRUCTION` (compassionate, gentle)
   - Both start with "You are Jesus Christ"

2. **Temperature**: Set to 0.4 for consistency (balanced creativity)

3. **Model**: `gemini-flash-latest` (latest stable flash model)

4. **History Context**: Last 10 messages retrieved from D1 for conversational flow

**Reliability**: ✅ Persona is maintained reliably through system instructions on every request. Low temperature ensures consistency.

## Monitoring

View logs in real-time:

```bash
wrangler tail justaskhim
```

View analytics in the Cloudflare dashboard:
- Workers & Pages → justaskhim → Analytics
