# Safety Settings Fix

## Issue

The application was getting `PROHIBITED_CONTENT` errors even though safety settings were set to `BLOCK_NONE`.

## Root Cause

**The classification step was missing safety settings!**

The `classifyIntent()` method was creating a model without safety settings, so it was using Google's default safety settings (which block content). This caused PROHIBITED_CONTENT errors during classification, even though the response generation had safety settings disabled.

## Fix Applied

Added safety settings to the classification model:

```typescript
const model = this.ai.getGenerativeModel({
    model: modelName,
    generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 50,
    },
    safetySettings: [
        {
            category: 'HARM_CATEGORY_HARASSMENT',
            threshold: 'BLOCK_NONE'
        },
        {
            category: 'HARM_CATEGORY_HATE_SPEECH',
            threshold: 'BLOCK_NONE'
        },
        {
            category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
            threshold: 'BLOCK_NONE'
        },
        {
            category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
            threshold: 'BLOCK_NONE'
        }
    ]
});
```

## Why It Was Working Before

Possible reasons:
1. **Google changed default safety settings** - They may have tightened defaults recently
2. **The classification step wasn't being used** - If classification was failing silently before, it might have defaulted to a mode that didn't trigger safety filters
3. **Different model behavior** - The models might have different default safety thresholds

## Current Status

✅ **Fixed**: Both classification and response generation now have `BLOCK_NONE` for all safety categories.

## Verification

After deployment, test with content that was previously blocked:
- The classification step should no longer get PROHIBITED_CONTENT
- The response generation should work as before

## Note on Python SDK

The Python code example you provided doesn't set safety settings explicitly - it uses defaults. In the TypeScript SDK (`@google/generative-ai`), you must explicitly set `safetySettings` to disable blocking. The defaults in TypeScript SDK might be more restrictive than Python SDK defaults.

