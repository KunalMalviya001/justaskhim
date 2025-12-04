# Versioning Guide

## Overview

This project maintains two versions of the Worker:

- **Default (Current)**: Latest version with OUTPUT_ANALYSIS.md improvements
- **V1**: Version before OUTPUT_ANALYSIS.md changes (original prompts)

## Version Differences

### Default Version (Current)
- ✅ Context-dependent conversational turn (no forced questions)
- ✅ Emotional state detection (doesn't assume guilt/shame)
- ✅ Direct guidance in crisis situations (no "how to get started" questions)
- ✅ Acknowledges user's actual emotional state

### V1 Version (Before OUTPUT_ANALYSIS.md)
- ⚠️ Mandatory questions at end of responses
- ⚠️ Assumes guilt/shame
- ⚠️ Asks "how to get started" questions in crisis situations
- ⚠️ No emotional state detection

## Files

### Default Version
- **Entry Point**: `src/index.ts`
- **Service**: `src/services/gemini.ts`
- **Config**: `wrangler.toml`
- **Worker Name**: `justaskhim`

### V1 Version
- **Entry Point**: `src/index-v1.ts`
- **Service**: `src/services/gemini-v1.ts`
- **Config**: `wrangler-v1.toml`
- **Worker Name**: `justaskhim-v1`

## Deployment

### Deploy Default Version (Current)
```bash
cd worker
npm run deploy
```

This deploys to: `https://justaskhim.harmanjotsingh-creole.workers.dev`

### Deploy V1 Version
```bash
cd worker
npm run deploy:v1
```

This deploys to: `https://justaskhim-v1.harmanjotsingh-creole.workers.dev`

## Building

### Build Default Version
```bash
cd worker
npm run build
```

### Build V1 Version
```bash
cd worker
npm run build:v1
```

## Shared Resources

Both versions share:
- ✅ Same D1 database (`justaskhim`)
- ✅ Same API key secret (`GEMINI_API_KEY`)
- ✅ Same environment variables
- ✅ Same middleware and security features

## Switching Between Versions

### For Testing
You can test both versions side-by-side:
1. Deploy default version: `npm run deploy`
2. Deploy v1 version: `npm run deploy:v1`
3. Test both endpoints to compare behavior

### For Rollback
If you need to rollback to v1:
1. Deploy v1: `npm run deploy:v1`
2. Update your frontend to point to `justaskhim-v1` worker URL
3. Or keep both running and switch via environment variable

## API Endpoints

Both versions have the same API structure:
- `POST /api/chat` - Main chat endpoint
- `GET /api/history/:sessionId` - Get conversation history
- `DELETE /api/history/:sessionId` - Clear history
- `GET /api/health` - Health check (includes version info)

## Health Check Response

### Default Version
```json
{
  "status": "ok",
  "timestamp": 1234567890,
  "environment": "production"
}
```

### V1 Version
```json
{
  "status": "ok",
  "version": "v1",
  "timestamp": 1234567890,
  "environment": "production"
}
```

## Notes

- Both versions use the same database, so conversation history is shared
- Both versions use the same API key, so no additional secrets needed
- V1 is maintained for comparison and rollback purposes
- Default version is the recommended version for production


