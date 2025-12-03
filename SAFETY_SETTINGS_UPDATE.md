# Safety Settings Update Based on Official Documentation

## Key Findings from [Official Gemini API Docs](https://ai.google.dev/gemini-api/docs/safety-settings#javascript)

### 1. Built-in Protections Cannot Be Disabled

> "In addition to the adjustable safety filters, the Gemini API has built-in protections against core harms, such as content that endangers child safety. These types of harm are always blocked and cannot be adjusted."

**This explains why we still get PROHIBITED_CONTENT sometimes** - even with `BLOCK_NONE` or `OFF`, there are built-in protections that will always block certain content.

### 2. Threshold Options

According to the documentation:

| Threshold | Description |
|-----------|-------------|
| `OFF` | **Turn off the safety filter** |
| `BLOCK_NONE` | Always show regardless of probability of unsafe content |
| `BLOCK_ONLY_HIGH` | Block when high probability of unsafe content |
| `BLOCK_MEDIUM_AND_ABOVE` | Block when medium or high probability |
| `BLOCK_LOW_AND_ABOVE` | Block when low, medium or high probability |

**Key Difference:**
- `OFF` = Turn off the filter completely
- `BLOCK_NONE` = Filter is on, but shows everything regardless of probability

### 3. SDK Version Difference

**Documentation shows:** `@google/genai` (newer SDK)
**We're using:** `@google/generative-ai` v0.21.0 (older SDK)

We also have `@google/genai` v1.30.0 installed but not using it.

### 4. Default Behavior

> "If the threshold is not set, the default block threshold is **Block none** (for all newer stable GA models) or **Block some** (in all other models)"

For newer models like `gemini-flash-latest`, the default is already `BLOCK_NONE`, but we're explicitly setting it anyway.

## Changes Made

### Updated to Use `OFF` Instead of `BLOCK_NONE`

Changed all safety settings from:
```typescript
threshold: 'BLOCK_NONE'
```

To:
```typescript
threshold: 'OFF' as const
```

**Why:**
- `OFF` explicitly turns off the filter (more definitive)
- `BLOCK_NONE` still has the filter active, just shows everything
- `OFF` might be more effective at preventing PROHIBITED_CONTENT errors

## Important Notes

### Built-in Protections Still Apply

Even with `OFF`, some content will still be blocked due to built-in protections:
- Child safety content
- Other core harms that cannot be adjusted

This means **some PROHIBITED_CONTENT errors are expected and cannot be avoided**.

### Classification vs Response Generation

The fact that classification gets blocked but response generation doesn't suggests:
1. **Different safety thresholds** - Classification might use stricter defaults
2. **Context matters** - System instructions in response generation might make content "safer"
3. **Built-in protections** - Classification prompt format might trigger different filters

## Testing

After deployment, test with content that was previously blocked:
- Classification should work better with `OFF`
- Response generation should continue working
- Some PROHIBITED_CONTENT errors may still occur (built-in protections)

## Next Steps (Optional)

1. **Consider migrating to newer SDK** (`@google/genai`) if it has better safety settings support
2. **Monitor PROHIBITED_CONTENT errors** - If they persist, they're likely due to built-in protections
3. **Optimize classification** - If classification still fails, we could skip it and default to `emotional_support` for faster responses

## References

- [Official Gemini API Safety Settings Documentation](https://ai.google.dev/gemini-api/docs/safety-settings#javascript)
- [HarmBlockThreshold API Reference](https://ai.google.dev/gemini-api/docs/safety-settings#harmblockthreshold)

