/**
 * Example usage of the refactored ORM with parameterized queries and debug logging.
 *
 * This file demonstrates:
 * - Setting up drivers (MySQL & PostgreSQL)
 * - Enabling debug logging
 * - Using the ORM with parameterized queries
 * - Viewing generated SQL with separated params
 * - Using utility helpers for debugging
 */

import { DB } from './core/db.js';
import { MySqlDriver } from './drivers/mysql.driver.js';
import { PostgreSqlDriver } from './drivers/postgresql.driver.js';
import { User } from './entities/user.entity.js';
import {
    prettyPrintQuery,
    interpolateQuery,
    logQuery,
    QueryBuilder,
    QueryTimer,
    detectDatabaseType,
    generatePlaceholders,
} from './utils.js';

/**
 * Example 1: Basic Setup with MySQL
 */
async function setupMySQL(): Promise<void> {
    const driver = new MySqlDriver({
        host: 'localhost',
        user: 'root',
        password: 'password',
        database: 'orm_db',
    });

    DB.setDriver(driver);
    await DB.driver.connect();

    // Enable debug logging
    DB.setDebug(true, false); // Enable, but don't prettify yet
    console.log('✓ MySQL driver connected with debug logging enabled');
}

/**
 * Example 2: Basic Setup with PostgreSQL
 */
async function setupPostgreSQL(): Promise<void> {
    const driver = new PostgreSqlDriver({
        host: 'localhost',
        user: 'postgres',
        password: 'password',
        database: 'orm_db',
    });

    DB.setDriver(driver);
    await DB.driver.connect();

    // Enable debug logging with pretty-printing
    DB.setDebug(true, true); // Enable and prettify full SQL
    console.log('✓ PostgreSQL driver connected with full debug logging');
}

/**
 * Example 3: Demonstrating Parameterized SELECT
 */
async function exampleSelect(): Promise<void> {
    console.log('\n=== Example: Parameterized SELECT ===\n');

    // Get the query directly from driver
    const qp = DB.driver.getSelectQuery('users', ['*'], { status: 'active', role: 'admin' }, 10);

    console.log('Query object returned by driver:');
    console.log(prettyPrintQuery(qp));

    console.log('\nInterpolated SQL (for visualization):');
    console.log(interpolateQuery(qp));

    // Execute
    console.log('\nExecuting query...');
    const users = await User.findAll({ status: 'active', role: 'admin' }, 10);
    console.log(`✓ Found ${users.length} users`);
}

/**
 * Example 4: Demonstrating Parameterized INSERT
 */
async function exampleInsert(): Promise<void> {
    console.log('\n=== Example: Parameterized INSERT ===\n');

    const user = new User({
        id: 100,
        name: 'John Doe',
        email: 'john@example.com',
        address: '123 Main St',
        dob: new Date('1990-01-15'),
        createdAt: new Date(),
        createdBy: 1,
        updatedAt: new Date(),
        updatedBy: 1,
    });

    // Debug: Check what query would be built
    DB.setDebug(true, true);
    await user.save();
    console.log('✓ User saved with parameterized INSERT');

    // Logs would show:
    // [MySQL Query] INSERT INTO users (id, name, email, address, dob, ...) VALUES (?, ?, ?, ?, ?, ...)
    // [MySQL Params] [100, 'John Doe', 'john@example.com', '123 Main St', Date, ...]
    // [MySQL Full SQL] INSERT INTO users (...) VALUES (100, 'John Doe', 'john@example.com', '123 Main St', '1990-01-15', ...)
}

/**
 * Example 5: Demonstrating Parameterized UPDATE
 */
async function exampleUpdate(): Promise<void> {
    console.log('\n=== Example: Parameterized UPDATE ===\n');

    const updates = { address: '456 Oak Ave', updatedAt: new Date() };
    const conditions = { name: 'John Doe' };

    // Show the query before execution
    const qp = DB.driver.getUpdateQuery('users', Object.keys(updates), Object.values(updates), conditions);

    console.log('Generated UPDATE query:');
    console.log(prettyPrintQuery(qp));

    console.log('\nFull SQL with interpolated values:');
    console.log(interpolateQuery(qp));

    // Execute
    const affected = await User.updateAll(updates, conditions);
    console.log(`✓ Updated ${affected} user(s)`);
}

/**
 * Example 6: Demonstrating Parameterized DELETE
 */
async function exampleDelete(): Promise<void> {
    console.log('\n=== Example: Parameterized DELETE ===\n');

    const qp = DB.driver.getDeleteQuery('users', { name: 'Test User' }, 50);

    console.log('DELETE query with LIMIT:');
    console.log(prettyPrintQuery(qp));

    console.log('\nInterpolated:');
    console.log(interpolateQuery(qp));

    // Execute
    const deleted = await User.deleteAll({ name: 'Test User' }, 50);
    console.log(`✓ Deleted ${deleted} user(s)`);
}

/**
 * Example 7: Demonstrating Parameterized COUNT
 */
async function exampleCount(): Promise<void> {
    console.log('\n=== Example: Parameterized COUNT ===\n');

    const qp = DB.driver.getCountQuery('users', { email: 'john@example.com' });

    console.log('COUNT query:');
    console.log(prettyPrintQuery(qp));

    console.log('\nFull SQL:');
    console.log(interpolateQuery(qp));

    const count = await User.count({ email: 'john@example.com' });
    console.log(`✓ Users with this email: ${count}`);
}

/**
 * Example 8: Using the QueryBuilder helper
 */
async function exampleQueryBuilder(): Promise<void> {
    console.log('\n=== Example: QueryBuilder Helper ===\n');

    // Build a complex query with helpers
    const builder = new QueryBuilder('users');
    const qp = builder
        .select('id', 'name', 'email', 'address')
        .where({ name: 'John Doe', email: 'john@example.com' })
        .limit(20)
        .offset(0)
        .build();

    console.log('Query built with QueryBuilder:');
    console.log(prettyPrintQuery(qp));

    console.log('\nFull interpolated SQL:');
    console.log(interpolateQuery(qp));
}

/**
 * Example 9: Using the QueryTimer helper
 */
async function exampleQueryTimer(): Promise<void> {
    console.log('\n=== Example: QueryTimer Helper ===\n');

    const timer = new QueryTimer('Find all users by email');
    const users = await User.findAll({ email: 'john@example.com' });
    timer.end();

    console.log(`✓ Retrieved ${users.length} users`);
}

/**
 * Example 10: Database detection and placeholder generation
 */
function examplePlaceholders(): void {
    console.log('\n=== Example: Placeholder Generation ===\n');

    const dbType = detectDatabaseType();
    console.log(`Current database type: ${dbType}`);

    const placeholders = generatePlaceholders(5, dbType);
    console.log(`Placeholders for 5 params: ${placeholders.join(', ')}`);
    // MySQL: ?, ?, ?, ?, ?
    // PostgreSQL: $1, $2, $3, $4, $5
}

/**
 * Example 11: Manual debug logging with logQuery helper
 */
async function exampleLogQuery(): Promise<void> {
    console.log('\n=== Example: Manual Query Logging ===\n');

    const qp = DB.driver.getSelectQuery(
        'users',
        ['id', 'name', 'email', 'address'],
        { name: 'John Doe', email: 'john@example.com' },
        100
    );

    console.log('Using logQuery() helper:');
    logQuery('Premium Users Report', qp);

    // Output (if debug enabled):

    // [User Report] Query: SELECT id, name, email, address FROM users WHERE name = ? AND email = ? LIMIT 100
    // [User Report] Params: ['John Doe', 'john@example.com']
    // [User Report] Full SQL: SELECT id, name, email, address FROM users WHERE name = 'John Doe' AND email = 'john@example.com' LIMIT 100
}

/**
 * Main execution
 */
async function main(): Promise<void> {
    try {
        console.log('╔════════════════════════════════════════════════════════════════╗');
        console.log('║  ORM Refactor Examples: Parameterized Queries & Debug Logging  ║');
        console.log('╚════════════════════════════════════════════════════════════════╝');

        // Setup - choose MySQL or PostgreSQL
        // await setupMySQL();
        // await setupPostgreSQL();

        // Run examples
        // examplePlaceholders();
        // await exampleSelect();
        // await exampleInsert();
        // await exampleUpdate();
        // await exampleDelete();
        // await exampleCount();
        // await exampleQueryBuilder();
        // await exampleQueryTimer();
        // await exampleLogQuery();

        // Cleanup
        await DB.driver.disconnect();
        console.log('\n✓ All examples completed and database disconnected');
    } catch (error) {
        console.error('Error in examples:', error);
        process.exit(1);
    }
}

// Uncomment to run examples
// main().catch(console.error);
