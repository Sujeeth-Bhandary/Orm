# Before & After Comparison

This document shows concrete examples of how the ORM queries changed with the refactor.

---

## Example 1: SELECT Query

### Before (String-based query)
```typescript
// BaseEntity.findAll()
const query = DB.driver.getSelectQuery('users', ['*'], { status: 'active' });
// Returns: "SELECT * FROM users WHERE status = 'active'"

const result = await DB.driver.execute(query);
// No way to see the actual values separately from the query

// Problem: String interpolation, hard to debug, vulnerable to injection
```

### After (Parameterized query)
```typescript
// BaseEntity.findAll()
const { query, params } = DB.driver.getSelectQuery('users', ['*'], { status: 'active' });
// Returns: {
//   query: "SELECT * FROM users WHERE status = ?",
//   params: ["active"]
// }

const result = await DB.driver.execute(query, params);
// Logs (if debug enabled):
// [MySQL Query] SELECT * FROM users WHERE status = ?
// [MySQL Params] ["active"]
// [MySQL Full SQL] SELECT * FROM users WHERE status = 'active'

// Benefit: Safe, values separated, easy to inspect, automatically logged
```

---

## Example 2: UPDATE Query

### Before (Complex param handling)
```typescript
// Old method signature
getUpdateQuery(tableName: string, columns: string[], conditions: Record<string, unknown>): string

// BaseEntity.updateAll()
const dbUpdates = { status: 'inactive', updated_at: new Date() };
const dbConditions = { role: 'guest' };

const query = DB.driver.getUpdateQuery('users', Object.keys(dbUpdates), dbConditions);
// Returns: "UPDATE users SET status = 'inactive', updated_at = '2024-01-15 10:30:00' WHERE role = 'guest'"

const params = [...Object.values(dbUpdates), ...Object.values(dbConditions)]; // Manually assembled!
const result = await DB.driver.execute(query, params);

// Problem: Params must be manually assembled, query already has interpolated values, error-prone
```

### After (Returned from query method)
```typescript
// New method signature
getUpdateQuery(tableName: string, columns: string[], values: unknown[], conditions: Record<string, unknown>): QueryWithParams

// BaseEntity.updateAll()
const dbUpdates = { status: 'inactive', updated_at: new Date() };
const dbConditions = { role: 'guest' };

const { query, params } = DB.driver.getUpdateQuery(
    'users',
    Object.keys(dbUpdates),
    Object.values(dbUpdates),
    dbConditions
);
// Returns: {
//   query: "UPDATE users SET status = ?, updated_at = ? WHERE role = ?",
//   params: ["inactive", Date, "guest"]
// }

const result = await DB.driver.execute(query, params);

// Benefit: Driver returns query and params together, consistent order, no manual assembly
```

---

## Example 3: DELETE Query

### Before (Unsafe string building)
```typescript
// Driver builds WHERE clause by serializing values
private getWhereClause(conditions?: Record<string, unknown>): string {
    const predicates = entries.map(([column, value]) => 
        `${column} = ${this.serializeValue(value)}`  // ⚠️ String interpolation!
    );
    return ` WHERE ${predicates.join(" AND ")}`;
}

const query = DB.driver.getDeleteQuery('users', { status: 'deleted' }, 50);
// Returns: "DELETE FROM users WHERE status = 'deleted' LIMIT 50"
// Value is already in the string!

const result = await DB.driver.execute(query);
```

### After (Safe parameterization)
```typescript
// Driver builds WHERE clause with placeholders
private buildWhereClause(conditions?: Record<string, unknown>): { query: string; params: unknown[] } {
    const params: unknown[] = [];
    const predicates = entries.map(([column, value]) => {
        params.push(value);
        return `${column} = ?`;  // ✅ Placeholder
    });
    return { query: ` WHERE ${predicates.join(" AND ")}`, params };
}

const { query, params } = DB.driver.getDeleteQuery('users', { status: 'deleted' }, 50);
// Returns: {
//   query: "DELETE FROM users WHERE status = ? LIMIT 50",
//   params: ["deleted"]
// }

const result = await DB.driver.execute(query, params);
```

---

## Example 4: PostgreSQL Numbered Placeholders

### Before (Manual placeholder tracking)
```typescript
// Driver had to manually track indices
getUpdateQuery(tableName: string, columns: string[], conditions: Record<string, unknown>): string {
    const setClause = columns
        .map((column, index) => `${column} = ${this.getNumberedPlaceholder(index + 1)}`)
        .join(", ");
    
    const whereClause = conditionKeys.length > 0
        ? ` WHERE ${conditionKeys
            .map((column, index) => 
                `${column} = ${this.getNumberedPlaceholder(columns.length + index + 1)}`
            )
            .join(" AND ")}`
        : "";
    
    return `UPDATE users SET ${setClause}${whereClause}`;
    // Query string returned, but params weren't included!
}

// In BaseEntity, params had to be manually assembled in correct order
const params = [...Object.values(updates), ...Object.values(conditions)];
await DB.driver.execute(query, params);
```

### After (Driver handles placeholder indices)
```typescript
// Driver returns query and params together with proper indices
getUpdateQuery(tableName: string, columns: string[], values: unknown[], conditions: Record<string, unknown>): QueryWithParams {
    const allParams: unknown[] = [];

    const setClause = columns
        .map((column, index) => {
            allParams.push(values[index]);
            return `${column} = ${this.getNumberedPlaceholder(allParams.length)}`;
        })
        .join(", ");

    const predicates = conditionKeys.map((column) => {
        allParams.push(conditions[column]);
        return `${column} = ${this.getNumberedPlaceholder(allParams.length)}`;
    });
    
    const whereClause = conditionKeys.length > 0 ? ` WHERE ${predicates.join(" AND ")}` : "";

    return {
        query: `UPDATE users SET ${setClause}${whereClause}`,
        params: allParams
    };
}

// Driver ensures indices are correct: $1, $2, $3, etc. and params array matches
const { query, params } = DB.driver.getUpdateQuery('users', ['status', 'updated_at'], ['inactive', now], { role: 'guest' });
// Returns: {
//   query: "UPDATE users SET status = $1, updated_at = $2 WHERE role = $3",
//   params: ['inactive', now, 'guest']
// }
```

---

## Example 5: Debug Logging

### Before (No logging)
```typescript
// No debug information available
const query = DB.driver.getSelectQuery('users', ['*'], { status: 'active', role: 'admin' });
const result = await DB.driver.execute(query);

// User is left guessing what SQL was generated
// If something goes wrong, they have to manually rebuild the query string
```

### After (Comprehensive logging)
```typescript
// Enable debug mode
DB.setDebug(true, true);

const { query, params } = DB.driver.getSelectQuery('users', ['*'], { status: 'active', role: 'admin' });
const result = await DB.driver.execute(query, params);

// Console output (MySQL):
// [MySQL Query] SELECT * FROM users WHERE status = ? AND role = ?
// [MySQL Params] ["active", "admin"]
// [MySQL Full SQL] SELECT * FROM users WHERE status = 'active' AND role = 'admin'

// All three forms visible:
// 1. Query with placeholders (safe, what's sent to database)
// 2. Separate params array (what values are being used)
// 3. Full SQL with interpolated values (for debugging only, not sent to database)
```

---

## Example 6: Type Safety

### Before (Generic object returns)
```typescript
// Method returns just a string, no type info about params
const query: string = DB.driver.getSelectQuery('users', ['*'], { id: 1 });

// How do you know what params to pass?
// The execute method doesn't enforce the relationship between query and params
await DB.driver.execute(query);  // Missing params?
```

### After (Strongly typed returns)
```typescript
// Method returns QueryWithParams interface
const result: QueryWithParams = DB.driver.getSelectQuery('users', ['*'], { id: 1 });
// TypeScript knows: result.query is a string, result.params is unknown[]

// IDE autocomplete shows the structure
// if (result.p... // autocomplete shows 'params'
// if (result.q... // autocomplete shows 'query'

// execute() signature enforces params are provided when query has placeholders
await DB.driver.execute(result.query, result.params); // ✅ Correct
await DB.driver.execute(result.query); // ✅ Also ok if no params in query
```

---

## Example 7: Real-World Scenario - User Login

### Before (Vulnerable approach)
```typescript
// Find user by email (BAD: concatenation in driver)
const user = await User.findOne({ email: userProvidedEmail });

// Driver code (DON'T DO THIS):
private getWhereClause(conditions: Record<string, unknown>): string {
    return Object.entries(conditions)
        .map(([col, val]) => {
            // This is DANGEROUS with serializeValue!
            return `${col} = ${this.serializeValue(val)}`;
        })
        .join(" AND ");
}

// If serializeValue only does string.replace(/'/g, "''"), 
// and doesn't properly escape, SQL injection is possible!
// SELECT * FROM users WHERE email = 'attacker@test.com' OR '1'='1'
```

### After (Safe parameterized approach)
```typescript
// Find user by email (SAFE: parameterized)
const user = await User.findOne({ email: userProvidedEmail });

// Driver code (NOW SAFE):
private buildWhereClause(conditions: Record<string, unknown>): { query: string; params: unknown[] } {
    const params: unknown[] = [];
    return {
        query: Object.entries(conditions)
            .map(([col, val]) => {
                params.push(val);  // Add to params array
                return `${col} = ?`;  // Add placeholder to query
            })
            .join(" AND "),
        params
    };
}

// Generated:
// Query: "SELECT * FROM users WHERE email = ?"
// Params: [userProvidedEmail]

// Database driver handles ALL escaping:
// If userProvidedEmail = "attacker@test.com' OR '1'='1"
// The database will treat the entire string as a single email value
// It will never be interpreted as SQL code
// Result: Safe, injection attempt fails
```

---

## Summary of Changes

| Aspect | Before | After |
|--------|--------|-------|
| **Query Return** | `string` (interpolated) | `QueryWithParams` (separated) |
| **Parameter Handling** | Manual assembly in BaseEntity | Passed with query object |
| **Placeholder Generation** | Via `serializeValue()` | Via placeholders + params |
| **Debug Information** | None | Full logging with `DB.debug` |
| **Security** | Vulnerable to injection | SQL injection protected |
| **Type Safety** | Weak (string return) | Strong (interface return) |
| **Driver Logic** | Values embedded in query | Values in params array |
| **PostgreSQL Placeholders** | Manual index tracking | Automatic index management |
| **MySQL Placeholders** | Fixed `?` with value embedding | `?` with params array |
| **BaseEntity Calls** | `execute(query)` | `execute(query, params)` |
| **Debugging** | Manual query reconstruction | Automatic full SQL logging |

---

## Key Takeaway

**Before**: String-based query building was convenient but:
- ❌ Vulnerable to SQL injection
- ❌ Hard to debug (values embedded in query)
- ❌ Error-prone (manual param assembly)
- ❌ Type-unsafe

**After**: Parameterized query building is:
- ✅ SQL injection proof
- ✅ Easy to debug (values visible in params array)
- ✅ Error-proof (driver handles param order)
- ✅ Type-safe (QueryWithParams interface)
- ✅ Production-ready (configurable logging)
