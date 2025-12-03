# How to Query D1 Database

## List All Databases

```bash
cd worker
wrangler d1 list
```

## Query Sessions Table

### View All Sessions

```bash
wrangler d1 execute justaskhim --command="SELECT * FROM sessions ORDER BY last_activity DESC LIMIT 10;"
```

### Count Total Sessions

```bash
wrangler d1 execute justaskhim --command="SELECT COUNT(*) as total_sessions FROM sessions;"
```

### View Recent Sessions

```bash
wrangler d1 execute justaskhim --command="SELECT id, created_at, last_activity FROM sessions ORDER BY last_activity DESC LIMIT 5;"
```

## Query Messages Table

### View All Messages (Last 20)

```bash
wrangler d1 execute justaskhim --command="SELECT id, session_id, role, content, intent, timestamp FROM messages ORDER BY timestamp DESC LIMIT 20;"
```

### Count Total Messages

```bash
wrangler d1 execute justaskhim --command="SELECT COUNT(*) as total_messages FROM messages;"
```

### View Messages by Session ID

Replace `YOUR_SESSION_ID` with an actual session ID:

```bash
wrangler d1 execute justaskhim --command="SELECT role, content, intent, timestamp FROM messages WHERE session_id = 'YOUR_SESSION_ID' ORDER BY timestamp ASC;"
```

### View Messages by Intent

```bash
# Biblical messages
wrangler d1 execute justaskhim --command="SELECT COUNT(*) as biblical_count FROM messages WHERE intent = 'biblical';"

# Emotional support messages
wrangler d1 execute justaskhim --command="SELECT COUNT(*) as support_count FROM messages WHERE intent = 'emotional_support';"
```

## View Conversation History for a Session

### Get Full Conversation (User + Model messages)

```bash
wrangler d1 execute justaskhim --command="SELECT role, content, timestamp FROM messages WHERE session_id = 'YOUR_SESSION_ID' ORDER BY timestamp ASC;"
```

### Get Only User Messages

```bash
wrangler d1 execute justaskhim --command="SELECT content, timestamp FROM messages WHERE session_id = 'YOUR_SESSION_ID' AND role = 'user' ORDER BY timestamp ASC;"
```

### Get Only AI Responses

```bash
wrangler d1 execute justaskhim --command="SELECT content, intent, timestamp FROM messages WHERE session_id = 'YOUR_SESSION_ID' AND role = 'model' ORDER BY timestamp ASC;"
```

## Database Statistics

### Get Database Stats

```bash
# Total sessions and messages
wrangler d1 execute justaskhim --command="SELECT 
  (SELECT COUNT(*) FROM sessions) as total_sessions,
  (SELECT COUNT(*) FROM messages) as total_messages,
  (SELECT COUNT(DISTINCT session_id) FROM messages) as active_sessions;"
```

### Messages Per Session

```bash
wrangler d1 execute justaskhim --command="SELECT session_id, COUNT(*) as message_count FROM messages GROUP BY session_id ORDER BY message_count DESC LIMIT 10;"
```

### Recent Activity

```bash
wrangler d1 execute justaskhim --command="SELECT 
  s.id as session_id,
  s.last_activity,
  COUNT(m.id) as message_count
FROM sessions s
LEFT JOIN messages m ON s.id = m.session_id
GROUP BY s.id
ORDER BY s.last_activity DESC
LIMIT 10;"
```

## Using SQL File

You can also create a SQL file and execute it:

```bash
# Create a query file
echo "SELECT * FROM messages WHERE session_id = 'YOUR_SESSION_ID' ORDER BY timestamp;" > query.sql

# Execute it
wrangler d1 execute justaskhim --file=query.sql
```

## Local Development Database

To query the local development database:

```bash
wrangler d1 execute justaskhim --local --command="SELECT * FROM messages LIMIT 10;"
```

## View in Cloudflare Dashboard

1. Go to https://dash.cloudflare.com
2. Navigate to **D1** → **justaskhim**
3. Click on **Console** tab
4. Run SQL queries directly in the web interface

## Example: Find a Specific Conversation

```bash
# Step 1: Find recent sessions
wrangler d1 execute justaskhim --command="SELECT id, last_activity FROM sessions ORDER BY last_activity DESC LIMIT 5;"

# Step 2: Use one of the session IDs to view messages
wrangler d1 execute justaskhim --command="SELECT role, content, timestamp FROM messages WHERE session_id = 'SESSION_ID_HERE' ORDER BY timestamp;"
```

## Clean Up (Optional)

### Delete Old Sessions (older than 30 days)

```bash
wrangler d1 execute justaskhim --command="DELETE FROM sessions WHERE last_activity < (strftime('%s', 'now') - 2592000) * 1000;"
```

### Delete Messages for a Specific Session

```bash
wrangler d1 execute justaskhim --command="DELETE FROM messages WHERE session_id = 'SESSION_ID_HERE';"
```


