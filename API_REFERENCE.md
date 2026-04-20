# ORM API Reference

Complete API reference for the refactored parameterized query system.

---

## Core Types

### `QueryWithParams`
```typescript
interface QueryWithParams {
    query: string;      // SQL with database-specific placeholders
    params: unknown[];  // Separated parameter array
}
```

### `DatabaseDriverResult`
```typescript
interface DatabaseDriverResult {
    rows: Record<string, unknown>[];
    affectedRows: number;
    insertedId?: number;
}
```

### `QueryLogConfig`
```typescript
interface QueryLogConfig {
    enabled: boolean;       // Enable/disable all logging
    prettifyFull: boolean;  // Include pretty-printed full SQL
}
```

---

## DB Class - Query Logging Control

### Methods

#### `DB.setDebug(enabled: boolean, prettifyFull?: boolean): void`
Configure debug logging globally.

```typescript
// Disable logging (production)
DB.setDebug(false);

// Enable logging with basic output
DB.setDebug(true);

// Enable logging with full SQL pretty-printing
DB.setDebug(true, true);
```

#### `DB.get debug(): QueryLogConfig`
Read current debug configuration.

```typescript
if (DB.debug.enabled) {
    console.log('Logging is active');
}
```

#### `DB.setDriver(driver: IDatabaseDriver): void`
Set the database driver (MySQL or PostgreSQL).

```typescript
const driver = new MySqlDriver(config);
DB.setDriver(driver);
```

#### `DB.get driver(): IDatabaseDriver`
Access the current database driver.

```typescript
const result = await DB.driver.execute(query, params);
```

---

## DatabaseDriver Interface

### Query Builder Methods

All return `QueryWithParams` with separated query and params.

#### `getSelectQuery(tableName: string, columns: string[], conditions?: Record<string, unknown>, limit?: number, offset?: number): QueryWithParams`
Build a SELECT query.

```typescript
const qp = DB.driver.getSelectQuery(
    'users',
    ['id', 'name', 'email'],
    { status: 'active' },
    10,      // limit
    0        // offset
);

// Returns:
// {
//   query: "SELECT id, name, email FROM users WHERE status = ? LIMIT 10",
//   params: ["active"]
// }
```

#### `getInsertQuery(tableName: string, columns: string[], values: unknown[]): QueryWithParams`
Build an INSERT query.

```typescript
const qp = DB.driver.getInsertQuery(
    'users',
    ['name', 'email', 'status'],
    ['John', 'john@test.com', 'active']
);

// MySQL: { query: "INSERT INTO users (name, email, status) VALUES (?, ?, ?)", params: [...] }
// PostgreSQL: { query: "INSERT INTO users (name, email, status) VALUES ($1, $2, $3) RETURNING *", params: [...] }
```

#### `getUpsertQuery(tableName: string, columns: string[], conflictColumns: string[], values: unknown[]): QueryWithParams`
Build an UPSERT query (INSERT ... ON DUPLICATE KEY UPDATE / ON CONFLICT).

```typescript
const qp = DB.driver.getUpsertQuery(
    'users',
    ['id', 'name', 'email'],
    ['id'],  // conflict columns
    [1, 'John', 'john@test.com']
);

// MySQL: INSERT ... ON DUPLICATE KEY UPDATE
// PostgreSQL: INSERT ... ON CONFLICT (...) ... RETURNING *
```

#### `getUpdateQuery(tableName: string, columns: string[], values: unknown[], conditions: Record<string, unknown>): QueryWithParams`
Build an UPDATE query.

```typescript
const qp = DB.driver.getUpdateQuery(
    'users',
    ['status', 'updated_at'],           // columns to update
    ['inactive', new Date()],            // values
    { role: 'guest', last_login: null } // WHERE conditions
);

// MySQL: { query: "UPDATE users SET status = ?, updated_at = ? WHERE role = ? AND last_login = ?", params: [...] }
// PostgreSQL: { query: "UPDATE users SET status = $1, updated_at = $2 WHERE role = $3 AND last_login = $4", params: [...] }
```

#### `getDeleteQuery(tableName: string, conditions: Record<string, unknown>, limit?: number, offset?: number): QueryWithParams`
Build a DELETE query.

```typescript
const qp = DB.driver.getDeleteQuery(
    'users',
    { status: 'deleted' },
    50  // limit
);

// Returns: { query: "DELETE FROM users WHERE status = ? LIMIT 50", params: ["deleted"] }
```

#### `getCountQuery(tableName: string, conditions?: Record<string, unknown>): QueryWithParams`
Build a COUNT query.

```typescript
const qp = DB.driver.getCountQuery(
    'users',
    { status: 'active' }
);

// MySQL: { query: "SELECT COUNT(*) AS count FROM users WHERE status = ?", params: ["active"] }
// PostgreSQL: { query: "SELECT COUNT(*)::int AS count FROM users WHERE status = $1", params: ["active"] }
```

### Execution Methods

#### `async execute(query: string, params?: unknown[]): Promise<DatabaseDriverResult>`
Execute a SQL query with optional parameters.

```typescript
const result = await DB.driver.execute(
    "SELECT * FROM users WHERE status = ?",
    ["active"]
);

// Returns: { rows: [...], affectedRows: 0, insertedId: undefined }
```

When debug is enabled, automatically logs:
```
[MySQL Query] SELECT * FROM users WHERE status = ?
[MySQL Params] ["active"]
[MySQL Full SQL] SELECT * FROM users WHERE status = 'active'  // if prettifyFull: true
```

#### `getPlaceholderPrefix(): string`
Get the placeholder character for the current database.

```typescript
if (DB.driver.getPlaceholderPrefix() === '$') {
    console.log('Using PostgreSQL');
} else {
    console.log('Using MySQL');
}
```

---

## Utility Functions

Located in `src/utils.ts`

### `generatePlaceholders(count: number, type: 'mysql' | 'postgresql'): string[]`
Generate an array of placeholders.

```typescript
generatePlaceholders(3, 'mysql');      // ['?', '?', '?']
generatePlaceholders(3, 'postgresql'); // ['$1', '$2', '$3']
```

### `detectDatabaseType(): 'mysql' | 'postgresql'`
Determine which database is currently in use.

```typescript
const dbType = detectDatabaseType();
if (dbType === 'postgresql') {
    // PostgreSQL-specific logic
}
```

### `prettyPrintQuery(qp: QueryWithParams): string`
Format a QueryWithParams for console output.

```typescript
const qp = DB.driver.getSelectQuery('users', ['*'], { id: 1 });
console.log(prettyPrintQuery(qp));

// Output:
// Query: SELECT * FROM users WHERE id = ?
// Params: [1]
```

### `interpolateQuery(qp: QueryWithParams): string`
Build the full SQL with interpolated values (for debugging only).

```typescript
const qp = DB.driver.getSelectQuery('users', ['*'], { id: 1 });
console.log(interpolateQuery(qp));
// Output: SELECT * FROM users WHERE id = 1
```

### `logQuery(label: string, qp: QueryWithParams): void`
Log a QueryWithParams when debug is enabled.

```typescript
logQuery('Find Premium Users', qp);

// If debug enabled:
// [Find Premium Users] Query: SELECT * FROM users WHERE status = ?
// [Find Premium Users] Params: ["premium"]
// [Find Premium Users] Full SQL: SELECT * FROM users WHERE status = 'premium'
```

---

## QueryBuilder Class

Fluent API for building SELECT queries.

### Methods

#### `select(...columns: string[]): this`
Set columns to select.

```typescript
builder.select('id', 'name', 'email');
```

#### `where(conditions: Record<string, unknown>): this`
Add WHERE conditions.

```typescript
builder.where({ status: 'active', role: 'admin' });
```

#### `limit(n: number): this`
Set LIMIT.

```typescript
builder.limit(20);
```

#### `offset(n: number): this`
Set OFFSET.

```typescript
builder.offset(10);
```

#### `build(): QueryWithParams`
Build and return the final query.

```typescript
const qp = builder.build();
const result = await DB.driver.execute(qp.query, qp.params);
```

### Example
```typescript
const qp = new QueryBuilder('users')
    .select('id', 'name', 'email')
    .where({ status: 'active' })
    .limit(10)
    .offset(0)
    .build();

// Returns: {
//   query: "SELECT id, name, email FROM users WHERE status = ? LIMIT 10 OFFSET 0",
//   params: ["active"]
// }
```

---

## QueryTimer Class

Track query execution time.

### Methods

#### `constructor(label: string)`
Create a timer with a label.

```typescript
const timer = new QueryTimer('Find active users');
```

#### `end(): void`
Log the elapsed time.

```typescript
timer.end();
// Output: [Query Timer] Find active users: 45.23ms
```

### Example
```typescript
const timer = new QueryTimer('Complex query');
const users = await User.findAll({ status: 'active' });
timer.end();
```

---

## BaseEntity Methods

All methods automatically handle query/params unpacking.

### Static Methods

#### `static async findAll<T>(conditions?: Record<string, unknown>, limit?: number, offset?: number): Promise<T[]>`
Find multiple records matching conditions.

```typescript
const users = await User.findAll({ status: 'active' }, 10);
```

#### `static async findOne<T>(conditions: Record<string, unknown>): Promise<T | null>`
Find a single record matching conditions.

```typescript
const user = await User.findOne({ email: 'john@test.com' });
```

#### `static async findById<T>(id: number): Promise<T | null>`
Find a single record by ID.

```typescript
const user = await User.findById(42);
```

#### `static async deleteAll<T>(conditions: Record<string, unknown>, limit?: number, offset?: number): Promise<number>`
Delete multiple records. Returns count of deleted records.

```typescript
const deleted = await User.deleteAll({ status: 'deleted' }, 100);
```

#### `static async deleteOne<T>(conditions: Record<string, unknown>): Promise<boolean>`
Delete a single record. Returns true if deleted.

```typescript
const deleted = await User.deleteOne({ id: 42 });
```

#### `static async deleteById<T>(id: number): Promise<boolean>`
Delete a record by ID.

```typescript
const deleted = await User.deleteById(42);
```

#### `static async count<T>(conditions?: Record<string, unknown>): Promise<number>`
Count records matching conditions.

```typescript
const count = await User.count({ status: 'active' });
```

#### `static async updateAll<T>(updates: Record<string, unknown>, conditions: Record<string, unknown>): Promise<number>`
Update multiple records. Returns count of updated records.

```typescript
const updated = await User.updateAll(
    { status: 'inactive' },
    { role: 'guest' }
);
```

#### `static async updateById<T>(id: number, updates: Record<string, unknown>): Promise<boolean>`
Update a record by ID.

```typescript
const updated = await User.updateById(42, { status: 'inactive' });
```

### Instance Methods

#### `async save(): Promise<void>`
Save the entity (INSERT or UPDATE).

```typescript
const user = new User({ ... });
await user.save();
```

---

## Debug Output Examples

### MySQL
```
[MySQL Query] SELECT * FROM users WHERE status = ? AND role = ?
[MySQL Params] ["active", "admin"]
[MySQL Full SQL] SELECT * FROM users WHERE status = 'active' AND role = 'admin'
```

### PostgreSQL
```
[PostgreSQL Query] SELECT * FROM users WHERE status = $1 AND role = $2
[PostgreSQL Params] ["active", "admin"]
[PostgreSQL Full SQL] SELECT * FROM users WHERE status = 'active' AND role = 'admin'
```

---

## Complete Example

```typescript
import { DB } from './core/db.js';
import { MySqlDriver } from './drivers/mysql.driver.js';
import { User } from './entities/user.entity.js';
import { QueryBuilder, QueryTimer, logQuery } from './utils.js';

// Setup
const driver = new MySqlDriver(config);
DB.setDriver(driver);
await DB.driver.connect();
DB.setDebug(true, true); // Enable logging

// Direct query execution
const selectQp = DB.driver.getSelectQuery('users', ['*'], { status: 'active' });
logQuery('User Search', selectQp);
const result = await DB.driver.execute(selectQp.query, selectQp.params);

// ORM usage
const users = await User.findAll({ status: 'active' });
const count = await User.count({ status: 'active' });
await User.updateAll({ status: 'inactive' }, { role: 'guest' });

// Query builder
const qp = new QueryBuilder('users')
    .select('id', 'name')
    .where({ status: 'active' })
    .limit(20)
    .build();

// Timing
const timer = new QueryTimer('Full report');
// ... do work ...
timer.end();

await DB.driver.disconnect();
```

---

## Error Handling

All query methods throw errors for invalid:
- Database connections (not connected)
- Invalid numeric values
- Missing required parameters

```typescript
try {
    const result = await DB.driver.execute(query, params);
} catch (error) {
    console.error('Query failed:', error.message);
}
```

---

## Performance Notes

- Queries are sent with placeholders (allows prepared statement caching by database)
- Parameters are kept separate (no unnecessary string interpolation)
- Debug logging only active when explicitly enabled
- Full SQL pretty-printing only when `prettifyFull: true`
- `QueryTimer` uses `performance.now()` for accurate millisecond tracking

---

## Security

- ✅ All user input is parameterized (never in query string)
- ✅ Database driver handles all escaping
- ✅ SQL injection impossible through WHERE clause values
- ✅ Pretty-printing is for debugging only (never send to untrusted sources)
