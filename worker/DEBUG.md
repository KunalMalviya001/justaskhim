# Debugging 500 Error on Worker

## Quick Debugging Steps

### Step 1: Check Worker Logs

```bash
cd worker
wrangler tail justaskhim
```

Then make a request from your frontend and watch the logs for the actual error message.

### Step 2: Verify GEMINI_API_KEY is Set

```bash
cd worker
wrangler secret list
```

You should see `GEMINI_API_KEY` in the list. If not, set it:

```bash
wrangler secret put GEMINI_API_KEY
```

### Step 3: Verify Database is Initialized

```bash
# Check if database exists
wrangler d1 list

# Check if schema is applied (this will show errors if tables don't exist)
wrangler d1 execute justaskhim --command="SELECT name FROM sqlite_master WHERE type='table';"
```

If tables don't exist, run the migration:

```bash
wrangler d1 execute justaskhim --file=schema.sql
```

### Step 4: Test Health Endpoint

```bash
curl https://justaskhim.harmanjotsingh-creole.workers.dev/api/health
```

Should return: `{"status":"ok","timestamp":...,"environment":"production"}`

### Step 5: Test Chat Endpoint Directly

```bash
curl -X POST https://justaskhim.harmanjotsingh-creole.workers.dev/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"Hello","sessionId":"550e8400-e29b-41d4-a716-446655440000"}'
```

## Common Issues

### Issue 1: Missing GEMINI_API_KEY
**Error**: "API key is not configured"
**Fix**: Run `wrangler secret put GEMINI_API_KEY`

### Issue 2: Database Not Initialized
**Error**: SQL errors about missing tables
**Fix**: Run `wrangler d1 execute justaskhim --file=schema.sql`

### Issue 3: Database Binding Wrong
**Error**: "Cannot read property 'prepare' of undefined"
**Fix**: Check `wrangler.toml` - database_id should match your actual database

### Issue 4: CORS Error (from frontend)
**Error**: CORS policy blocked
**Fix**: Add your frontend domain to `ALLOWED_ORIGINS` in `worker/src/index.ts`

## View Logs in Cloudflare Dashboard

1. Go to https://dash.cloudflare.com
2. Workers & Pages → justaskhim
3. Click on "Logs" tab
4. Filter by "Error" to see 500 errors

## Enable More Detailed Logging

The code already has detailed error logging. Check the Worker logs to see:
- Error message
- Error stack trace
- Which line failed


