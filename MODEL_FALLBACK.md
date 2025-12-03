# Model Fallback Implementation

## Overview

Implemented automatic model fallback to handle 503 Service Unavailable errors and other retryable errors from the Gemini API. The system now tries multiple models in sequence before returning a production-friendly error message.

---

## Model Fallback Sequence

The system tries models in this order (best to least preferred):

1. **gemini-flash-latest** (primary)
2. **gemini-flash-lite-latest** (fallback 1)
3. **gemini-2.0-flash** (fallback 2)
4. **gemini-2.0-flash-lite** (fallback 3)

---

## How It Works

### 1. Retryable Errors

The system automatically retries with the next model if it encounters:
- **503 Service Unavailable** ("The model is overloaded")
- **429 Rate Limit** errors
- **PROHIBITED_CONTENT** (different models may handle the same content differently)
- Network errors
- Timeout errors
- Empty responses (might be due to blocking)
- Safety filter blocks (retryable - other models might not block)

### 2. Non-Retryable Errors

The system does NOT retry for:
- Invalid API key
- Malformed requests
- Other non-retryable errors (very rare)

### 3. Production Error Messages

If all models fail:
- **Production**: Returns user-friendly message: "I can't answer this at the moment. Please try again in a moment."
- **Development**: Returns detailed error with stack trace

---

## Implementation Details

### Classification (Intent Detection)

**Location**: `worker/src/services/gemini.ts:classifyIntent()`

- Tries each model in fallback sequence
- If all fail, defaults to `emotional_support` (safer default)
- Logs which model succeeded or failed

### Response Generation

**Location**: `worker/src/services/gemini.ts:generateResponse()`

- Tries each model in fallback sequence
- Uses same system instruction and conversation history for all attempts
- Returns first successful response
- If all fail, throws production-friendly error

### Error Handling

**Location**: `worker/src/index.ts:POST /api/chat`

- Catches errors from Gemini service
- Checks if error message is already production-friendly
- Returns appropriate message based on environment (production vs development)

---

## Example Flow

### Scenario: Primary Model Overloaded (503)

1. **Request comes in** → `POST /api/chat`
2. **Classify intent** → Tries `gemini-flash-latest` → **503 Error**
3. **Retry classification** → Tries `gemini-flash-lite-latest` → **Success**
4. **Generate response** → Tries `gemini-flash-latest` → **503 Error**
5. **Retry response** → Tries `gemini-flash-lite-latest` → **Success**
6. **Return response** → User gets answer from fallback model

### Scenario: All Models Fail

1. **Request comes in** → `POST /api/chat`
2. **Classify intent** → Tries all 4 models → **All fail**
3. **Default to** → `emotional_support` intent
4. **Generate response** → Tries all 4 models → **All fail**
5. **Return error** → "I can't answer this at the moment. Please try again in a moment."

---

## Logging

The system logs:
- Which model is being attempted
- Success/failure for each model
- Final model used (if successful)
- Error details (in development mode)

**Example logs**:
```
Attempting to generate response with model: gemini-flash-latest
Model gemini-flash-latest failed: [503 Service Unavailable] The model is overloaded
Retrying with next model in fallback sequence...
Attempting to generate response with model: gemini-flash-lite-latest
Successfully generated response with model: gemini-flash-lite-latest
```

---

## Configuration

### Environment Variables

- `ENVIRONMENT`: Set to `development` for detailed errors, or `production` (default) for user-friendly messages

### Model Sequence

To change the fallback sequence, update `MODEL_FALLBACK_SEQUENCE` in `worker/src/services/gemini.ts`:

```typescript
const MODEL_FALLBACK_SEQUENCE = [
    'gemini-flash-latest',        // Primary
    'gemini-flash-lite-latest',   // Fallback 1
    'gemini-2.0-flash',           // Fallback 2
    'gemini-2.0-flash-lite'       // Fallback 3
];
```

### Production Error Message

To change the production error message, update `PRODUCTION_ERROR_MESSAGE`:

```typescript
const PRODUCTION_ERROR_MESSAGE = "I can't answer this at the moment. Please try again in a moment.";
```

---

## Benefits

1. **Resilience**: Automatically handles temporary model overloads
2. **User Experience**: Production-friendly error messages instead of technical errors
3. **Reliability**: Multiple fallback options increase success rate
4. **Transparency**: Logs show which model was used (helpful for debugging)

---

## Testing

### Test 503 Error Handling

1. Simulate 503 error (or wait for actual overload)
2. Verify system tries next model automatically
3. Check logs for fallback attempts
4. Verify user gets response (if any model succeeds) or friendly error (if all fail)

### Test Production Error Message

1. Set `ENVIRONMENT=production` in `wrangler.toml`
2. Cause all models to fail (or temporarily disable API key)
3. Verify user sees: "I can't answer this at the moment. Please try again in a moment."
4. Verify no technical error details are exposed

---

## Files Modified

- `worker/src/services/gemini.ts`:
  - Added `MODEL_FALLBACK_SEQUENCE` constant
  - Added `PRODUCTION_ERROR_MESSAGE` constant
  - Added `isRetryableError()` method
  - Added `generateWithModel()` private method
  - Updated `classifyIntent()` to use fallback
  - Updated `generateResponse()` to use fallback
  - Updated `chat()` to accept `isProduction` parameter

- `worker/src/index.ts`:
  - Updated `/api/chat` endpoint to pass `isProduction` flag
  - Updated error handling to use production-friendly messages
  - Improved error message detection

---

## Status

✅ **Implemented and Ready for Deployment**

The model fallback system is now active and will automatically handle 503 errors and other retryable issues by trying alternative models before returning a user-friendly error message.

