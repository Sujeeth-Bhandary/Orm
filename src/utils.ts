/**
 * Query utility functions and helpers for the ORM.
 * Includes debugging tools and placeholder generators.
 */

import type { QueryWithParams } from './core/db.js';
import { DB } from './core/db.js';

/**
 * Generate placeholders for a given count and database type.
 * Useful for building dynamic queries.
 *
 * @param count Number of placeholders needed
 * @param type 'mysql' for ? or 'postgresql' for $1, $2, etc.
 * @returns Array of placeholder strings
 *
 * @example
 * generatePlaceholders(3, 'mysql') // ['?', '?', '?']
 * generatePlaceholders(3, 'postgresql') // ['$1', '$2', '$3']
 */
export function generatePlaceholders(count: number, type: 'mysql' | 'postgresql'): string[] {
    const placeholders: string[] = [];
    for (let i = 0; i < count; i++) {
        if (type === 'postgresql') {
            placeholders.push(`$${i + 1}`);
        } else {
            placeholders.push('?');
        }
    }
    return placeholders;
}

/**
 * Detect the database type from the current driver.
 * @returns 'mysql' or 'postgresql'
 */
export function detectDatabaseType(): 'mysql' | 'postgresql' {
    const prefix = DB.driver.getPlaceholderPrefix();
    return prefix === '$' ? 'postgresql' : 'mysql';
}

/**
 * Pretty-print a QueryWithParams for logging.
 * Shows both the query with placeholders and the interpolated values.
 *
 * @param qp QueryWithParams object
 * @returns Formatted string with query and params
 *
 * @example
 * const qp = DB.driver.getSelectQuery('users', ['*'], { id: 1 });
 * console.log(prettyPrintQuery(qp));
 * // Output:
 * // Query: SELECT * FROM users WHERE id = ?
 * // Params: [1]
 */
export function prettyPrintQuery(qp: QueryWithParams): string {
    const lines = [];
    lines.push(`Query:  ${qp.query}`);
    if (qp.params.length > 0) {
        lines.push(`Params: ${JSON.stringify(qp.params)}`);
    } else {
        lines.push('Params: (none)');
    }
    return lines.join('\n');
}

/**
 * Interpolate a QueryWithParams with actual values.
 * WARNING: Only for debugging! Never use with untrusted input.
 *
 * @param qp QueryWithParams object
 * @returns SQL string with interpolated values
 *
 * @example
 * const qp = DB.driver.getSelectQuery('users', ['*'], { id: 1 });
 * console.log(interpolateQuery(qp));
 * // Output: SELECT * FROM users WHERE id = 1
 */
export function interpolateQuery(qp: QueryWithParams): string {
    const dbType = detectDatabaseType();
    let paramIndex = 0;

    if (dbType === 'postgresql') {
        // Replace $1, $2, etc.
        return qp.query.replace(/\$(\d+)/g, (match, num) => {
            const value = qp.params[Number(num) - 1];
            return formatValueForSql(value);
        });
    } else {
        // Replace ? placeholders
        return qp.query.replace(/\?/g, () => {
            const value = qp.params[paramIndex++];
            return formatValueForSql(value);
        });
    }
}

/**
 * Internal helper to format a value for SQL interpolation.
 * @private
 */
function formatValueForSql(value: unknown): string {
    if (value === null || value === undefined) {
        return 'NULL';
    }
    if (typeof value === 'string') {
        return `'${value.replace(/'/g, "''")}'`;
    }
    if (typeof value === 'boolean') {
        return value ? '1' : '0';
    }
    if (value instanceof Date) {
        return `'${value.toISOString()}'`;
    }
    if (typeof value === 'number' || typeof value === 'bigint') {
        return String(value);
    }
    // For objects/arrays, use JSON representation
    return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
}

/**
 * Log a QueryWithParams for debugging.
 * Uses DB.debug configuration to determine what to log.
 *
 * @param label Optional label for the log output
 * @param qp QueryWithParams to log
 *
 * @example
 * const qp = await DB.driver.getSelectQuery('users', ['*'], { id: 1 });
 * logQuery('Find User', qp);
 * // Output (if debug enabled):
 * // [Find User] Query: SELECT * FROM users WHERE id = ?
 * // [Find User] Params: [1]
 */
export function logQuery(label: string, qp: QueryWithParams): void {
    if (!DB.debug.enabled) {
        return;
    }

    const prefix = `[${label}]`;
    console.log(`${prefix} Query:  ${qp.query}`);

    if (qp.params.length > 0) {
        console.log(`${prefix} Params: ${JSON.stringify(qp.params)}`);
    }

    if (DB.debug.prettifyFull) {
        console.log(`${prefix} Full SQL: ${interpolateQuery(qp)}`);
    }
}

/**
 * Create a query builder helper for constructing complex queries.
 * This is a simple example - can be extended for more complex cases.
 *
 * @example
 * const builder = new QueryBuilder('users');
 * builder.select('*').where('status', 'active').limit(10);
 * const qp = builder.build();
 */
export class QueryBuilder {
    private tableName: string;
    private selectedColumns: string[] = ['*'];
    private whereConditions: Record<string, unknown> = {};
    private limitValue?: number;
    private offsetValue?: number;

    constructor(tableName: string) {
        this.tableName = tableName;
    }

    select(...columns: string[]): this {
        this.selectedColumns = columns;
        return this;
    }

    where(conditions: Record<string, unknown>): this {
        this.whereConditions = { ...this.whereConditions, ...conditions };
        return this;
    }

    limit(n: number): this {
        this.limitValue = n;
        return this;
    }

    offset(n: number): this {
        this.offsetValue = n;
        return this;
    }

    build(): QueryWithParams {
        return DB.driver.getSelectQuery(
            this.tableName,
            this.selectedColumns,
            Object.keys(this.whereConditions).length > 0 ? this.whereConditions : undefined,
            this.limitValue,
            this.offsetValue
        );
    }
}

/**
 * Utility to measure query execution time.
 *
 * @example
 * const timer = new QueryTimer('Find active users');
 * const users = await User.findAll({ status: 'active' });
 * timer.end();
 * // Output: [Query Timer] Find active users: 45.23ms
 */
export class QueryTimer {
    private label: string;
    private startTime: number;

    constructor(label: string) {
        this.label = label;
        this.startTime = performance.now();
    }

    end(): void {
        const duration = performance.now() - this.startTime;
        console.log(`[Query Timer] ${this.label}: ${duration.toFixed(2)}ms`);
    }
}
