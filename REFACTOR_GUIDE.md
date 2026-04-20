# ORM Refactor Guide: Parameterized Queries & Debug Logging

## Overview

This ORM has been refactored to use **parameterized queries** for SQL injection protection and **separated query/params** for better debugging.

### Key Changes

✅ All query builder methods return `QueryWithParams` interface  
✅ Database-specific placeholders: MySQL (`?`), PostgreSQL (`$1, $2...`)  
✅ WHERE clauses use parameterized placeholders (no string interpolation)  
✅ Debug logging with optional full SQL pretty-printing  
✅ No `any` types - full TypeScript type safety  
✅ Driver-specific logic isolated in drivers  

---

## New Interfaces

### `QueryWithParams`
```typescript
interface QueryWithParams {
    query: string;      // SQL with placeholders ($1 or ?)
    params: unknown[];  // Separated parameter array
}
```

### `QueryLogConfig`
```typescript
interface QueryLogConfig {
    enabled: boolean;           // Enable/disable logging
    prettifyFull: boolean;      // Pretty-print full SQL with values
}
```

---

## Usage Examples

### Basic Setup

```typescript
import { DB } from './core/db.js';
import { MySqlDriver } from './drivers/mysql.driver.js';
import { PostgreSqlDriver } from './drivers/postgresql.driver.js';

// Setup MySQL
const mysqlDriver = new MySqlDriver({
    host: 'localhost',
    user: 'root',
    password: 'password',
    database: 'mydb',
});
DB.setDriver(mysqlDriver);
await DB.driver.connect();

// Enable debug logging
DB.setDebug(true, true); // second param: prettify full SQL
```

### Finding Records

```typescript
// SELECT with parameterized WHERE clause
const users = await User.findAll({ status: 'active' });

// Logs (MySQL):
// [MySQL Query] SELECT * FROM users WHERE status = ?
// [MySQL Params] ['active']
// [MySQL Full SQL] SELECT * FROM users WHERE status = 'active'
```

### Creating/Updating

```typescript
const user = new User({
    id: 1,
    name: 'John Doe',
    email: 'john@example.com',
    createdAt: new Date(),
    createdBy: 1,
    updatedAt: new Date(),
    updatedBy: 1,
});
await user.save();

// Logs (MySQL):
// [MySQL Query] INSERT INTO users (...columns...) VALUES (?, ?, ?, ...)
// [MySQL Params] [1, 'John Doe', 'john@example.com', ...]
// [MySQL Full SQL] INSERT INTO users (...columns...) VALUES (1, 'John Doe', 'john@example.com', ...)
```

### Counting with Conditions

```typescript
const activeCount = await User.count({ status: 'active', role: 'admin' });

// Logs (PostgreSQL):
// [PostgreSQL Query] SELECT COUNT(*)::int AS count FROM users WHERE status = $1 AND role = $2
// [PostgreSQL Params] ['active', 'admin']
// [PostgreSQL Full SQL] SELECT COUNT(*)::int AS count FROM users WHERE status = 'active' AND role = 'admin'
```

### Updating with Multiple Conditions

```typescript
await User.updateAll(
    { status: 'inactive', updatedAt: new Date() },
    { role: 'guest', lastLogin: null }
);

// Logs (MySQL):
// [MySQL Query] UPDATE users SET status = ?, updated_at = ? WHERE role = ? AND last_login = ?
// [MySQL Params] ['inactive', 2024-01-15T10:30:00Z, 'guest', null]
// [MySQL Full SQL] UPDATE users SET status = 'inactive', updated_at = '2024-01-15T10:30:00Z' WHERE role = 'guest' AND last_login = NULL
```

### Deleting Records

```typescript
await User.deleteAll({ status: 'deleted' }, 100);

// Logs (PostgreSQL):
// [PostgreSQL Query] DELETE FROM users WHERE status = $1 LIMIT 100
// [PostgreSQL Params] ['deleted']
```

---

## Debug Output Examples

### PostgreSQL with Parameterized Query

```
[PostgreSQL Query] SELECT * FROM users WHERE id = $1 AND status = $2 LIMIT 1
[PostgreSQL Params] [42, 'active']
[PostgreSQL Full SQL] SELECT * FROM users WHERE id = 42 AND status = 'active' LIMIT 1
```

### MySQL with Parameterized Query

```
[MySQL Query] UPDATE users SET name = ?, email = ?, updated_at = ? WHERE id = ?
[MySQL Params] ['Alice Smith', 'alice@example.com', 2024-01-15T10:30:00.000Z, 5]
[MySQL Full SQL] UPDATE users SET name = 'Alice Smith', email = 'alice@example.com', updated_at = '2024-01-15 10:30:00' WHERE id = 5
```

---

## Driver Implementation Details

### MySQL Driver

- **Placeholder**: `?`
- **Insert**: Multiple rows uses single `?` per value
- **Upsert**: `ON DUPLICATE KEY UPDATE` with `VALUES()` and `LAST_INSERT_ID()`
- **Delete/Select/Count**: Standard placeholders in WHERE clause

Example generated query:
```sql
UPDATE users SET name = ?, email = ? WHERE id = ?
-- With params: ['Alice', 'alice@example.com', 5]
```

### PostgreSQL Driver

- **Placeholder**: `$1, $2, $3...` (numbered)
- **Insert/Upsert**: Uses `RETURNING *` to fetch inserted rows
- **Delete with LIMIT**: Uses subquery with `ctid` (PostgreSQL-specific)
- **Count**: Uses `COUNT(*)::int` type cast

Example generated query:
```sql
UPDATE users SET name = $1, email = $2 WHERE id = $3
-- With params: ['Alice', 'alice@example.com', 5]
```

---

## Configuration & Control

### Enable Debug Mode

```typescript
// Disable logging
DB.setDebug(false);

// Enable with pretty-print
DB.setDebug(true, true);

// Check current config
if (DB.debug.enabled) {
    console.log('Logging is enabled');
}
```

### Debug Flag Behavior

- **`enabled: false`**: No logging output (default for production)
- **`enabled: true, prettifyFull: false`**: Log query + params separately
- **`enabled: true, prettifyFull: true`**: Also logs the full interpolated SQL

---

## Type Safety

All methods maintain strict TypeScript types:

```typescript
// Driver methods explicitly return QueryWithParams
const result: QueryWithParams = DB.driver.getSelectQuery(
    'users',
    ['*'],
    { id: 1 }
);

// execute() accepts query and params separately
const dbResult = await DB.driver.execute(result.query, result.params);
```

**No `any` types** in the implementation - everything is properly typed for IDE autocomplete and compile-time safety.

---

## Performance & Security

### SQL Injection Prevention

All user input is **always parameterized**:

```typescript
// ✅ Safe - value is parameterized
const users = await User.findAll({ name: userInput });
// Query: SELECT * FROM users WHERE name = ?
// Params: [userInput]

// ❌ Never do this (old string interpolation)
const query = `SELECT * FROM users WHERE name = '${userInput}'`; // VULNERABLE!
```

### Query Optimization

- Parameters are kept separate for database drivers to optimize
- PostgreSQL and MySQL can cache prepared statements by driver
- Logging doesn't interpolate unless explicitly enabled (`prettifyFull: true`)

---

## Migration from Old Code

### Before
```typescript
const query = DB.driver.getSelectQuery(tableName, ['*'], conditions);
await DB.driver.execute(query);
```

### After
```typescript
const { query, params } = DB.driver.getSelectQuery(tableName, ['*'], conditions);
await DB.driver.execute(query, params);
```

---

## Debugging Tips

1. **Enable logging during development**:
   ```typescript
   if (process.env.NODE_ENV === 'development') {
       DB.setDebug(true, true);
   }
   ```

2. **Check generated SQL**:
   - Log the `prettifyFull` output to see final SQL with values
   - Useful for debugging filtering/WHERE clauses

3. **Monitor params array**:
   - Verify params match your conditions
   - Check for null/undefined values

4. **Test both drivers**:
   - PostgreSQL and MySQL have different placeholder styles
   - Both are production-ready in this refactor

---

## Next Steps (Optional Enhancements)

- [ ] Add query logging to file (structured logging)
- [ ] Add execution time tracking
- [ ] Add slow query thresholds
- [ ] Support for query result caching
- [ ] Connection pool monitoring

---

## Summary

The ORM now provides:
- **Parameterized queries** for all databases
- **Separated query/params** for cleaner code
- **Debug logging** with optional pretty-printing
- **Full TypeScript types** (no `any`)
- **Database-agnostic BaseEntity** (driver logic isolated)
- **Production-ready** with SQL injection protection
