# Version Switching Guide

## Overview

The Worker now supports **version switching** in a single deployment. You can switch between:
- **`default`**: Latest version with OUTPUT_ANALYSIS.md improvements
- **`v1`**: Version before OUTPUT_ANALYSIS.md changes (original prompts)

## How It Works

### Single Worker, Multiple Versions

Instead of deploying two separate workers, we now have:
- ✅ **One worker** (`justaskhim`)
- ✅ **Two service implementations** (`GeminiService` and `GeminiServiceV1`)
- ✅ **Version selection** via query parameter, header, or environment variable

## Usage Methods

### Method 1: Query Parameter (Recommended)

Add `?version=v1` or `?version=default` to your API calls:

```bash
# Use default version (current)
POST /api/chat

# Use v1 version
POST /api/chat?version=v1
```

**Frontend Example:**
```typescript
const response = await fetch(`${API_URL}/api/chat?version=v1`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ message, sessionId })
});
```

### Method 2: Request Header

Send `X-API-Version` header:

```bash
POST /api/chat
Headers:
  X-API-Version: v1
```

**Frontend Example:**
```typescript
const response = await fetch(`${API_URL}/api/chat`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Version': 'v1'
  },
  body: JSON.stringify({ message, sessionId })
});
```

### Method 3: Environment Variable (Default)

Set `DEFAULT_VERSION` in `wrangler.toml`:

```toml
[vars]
DEFAULT_VERSION = "v1"  # or "default"
```

If no query parameter or header is provided, the worker uses this default.

## Priority Order

Version selection follows this priority:
1. **Query parameter** (`?version=v1`)
2. **Header** (`X-API-Version: v1`)
3. **Environment variable** (`DEFAULT_VERSION`)
4. **Fallback** (`default`)

## API Endpoints

### Get Available Versions
```bash
GET /api/version
```

**Response:**
```json
{
  "current": "default",
  "available": ["default", "v1"],
  "description": {
    "default": "Latest version with OUTPUT_ANALYSIS.md improvements",
    "v1": "Version before OUTPUT_ANALYSIS.md changes (original prompts)"
  }
}
```

### Health Check (Shows Version)
```bash
GET /api/health
```

**Response:**
```json
{
  "status": "ok",
  "version": "default",
  "availableVersions": ["default", "v1"],
  "timestamp": 1234567890,
  "environment": "production"
}
```

## Frontend Integration

### Option 1: Add Version Selector UI

Add a dropdown/toggle in your frontend to let users switch versions:

```typescript
// In App.tsx or settings component
const [apiVersion, setApiVersion] = useState<string>('default');

// When sending message
const response = await sendMessageToJesus(message, sessionId, history, apiVersion);
```

### Option 2: Store in LocalStorage

Persist version preference:

```typescript
// Get version from localStorage or default
const apiVersion = localStorage.getItem('api-version') || 'default';

// Save when user changes it
localStorage.setItem('api-version', selectedVersion);
```

### Option 3: URL Parameter

Allow version switching via URL:

```
https://justaskhim.pages.dev?version=v1
```

Then read it in your frontend and pass to API calls.

## Version Differences

### Default Version (Current)
- ✅ Context-dependent conversational turn
- ✅ Emotional state detection
- ✅ Direct guidance (no "how to get started" questions)
- ✅ Acknowledges actual emotional state

### V1 Version (Before OUTPUT_ANALYSIS.md)
- ⚠️ Mandatory questions at end
- ⚠️ Assumes guilt/shame
- ⚠️ Asks "how to get started" questions
- ⚠️ No emotional state detection

## Response Format

Both versions return the same response format, but include a `version` field:

```json
{
  "text": "Response text...",
  "intent": "biblical",
  "sessionId": "uuid",
  "timestamp": 1234567890,
  "version": "v1"  // or "default"
}
```

## Configuration

### Set Default Version

Edit `wrangler.toml`:

```toml
[vars]
DEFAULT_VERSION = "default"  # Change to "v1" to use old prompts by default
```

Then redeploy:
```bash
npm run deploy
```

### No Redeployment Needed for Switching

You can switch versions **without redeploying** by:
- Using query parameters
- Using headers
- Updating frontend code

Only the default version requires redeployment (if you change `DEFAULT_VERSION`).

## Testing

### Test Both Versions

```bash
# Test default version
curl -X POST https://justaskhim.workers.dev/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "test", "sessionId": "test-id"}'

# Test v1 version
curl -X POST https://justaskhim.workers.dev/api/chat?version=v1 \
  -H "Content-Type: application/json" \
  -d '{"message": "test", "sessionId": "test-id"}'
```

## Benefits

✅ **Single deployment** - No need for separate workers  
✅ **Easy switching** - Change version via query param or header  
✅ **No redeployment** - Switch versions without deploying  
✅ **Shared resources** - Same database, same secrets  
✅ **A/B testing** - Easy to compare versions  
✅ **Rollback ready** - Quick switch if issues arise  

## Migration from Separate Workers

If you previously deployed `justaskhim-v1` separately:

1. **Delete the v1 worker** (optional):
   ```bash
   wrangler delete justaskhim-v1
   ```

2. **Use query parameter instead**:
   - Old: `https://justaskhim-v1.workers.dev/api/chat`
   - New: `https://justaskhim.workers.dev/api/chat?version=v1`

3. **Update frontend** to use query parameter instead of different URLs

## Files

- `worker/src/index.ts` - Main entry point with version routing
- `worker/src/services/gemini.ts` - Default version service
- `worker/src/services/gemini-v1.ts` - V1 version service
- `worker/wrangler.toml` - Configuration with `DEFAULT_VERSION`


