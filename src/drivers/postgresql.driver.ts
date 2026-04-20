import type { DatabaseDriverResult, IDatabaseDriver, QueryWithParams } from "../core/db.js";
import { DB } from "../core/db.js";
import type { ClientConfig } from "pg";
import { Client } from "pg";

/**
 * Convert camelCase to snake_case for PostgreSQL
 */
function toSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/**
 * Utility to pretty-print SQL with interpolated parameters for debugging.
 * WARNING: Only for debugging. Never use with untrusted user input.
 */
function prettifySql(query: string, params: unknown[]): string {
    let paramIndex = 0;
    return query.replace(/\$(\d+)/g, (match, num) => {
        const value = params[Number(num) - 1];
        if (value === null) return "NULL";
        if (typeof value === "string") return `'${value.replace(/'/g, "''")}'`;
        if (value instanceof Date) return `'${value.toISOString()}'`;
        if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
        return String(value);
    });
}

export class PostgreSqlDriver implements IDatabaseDriver {
    private client: Client | null = null;
    private connectionConfig: string | ClientConfig;

    constructor(connectionConfig: string | ClientConfig) {
        this.connectionConfig = connectionConfig;
    }

    async connect(): Promise<void> {
        if (this.client) {
            return;
        }

        this.client = typeof this.connectionConfig === "string"
            ? new Client({ connectionString: this.connectionConfig })
            : new Client(this.connectionConfig);

        await this.client.connect();
        await this.client.query("SELECT 1");
    }

    async disconnect(): Promise<void> {
        if (!this.client) {
            return;
        }

        await this.client.end();
        this.client = null;
    }

    async execute(query: string, params?: unknown[]): Promise<DatabaseDriverResult> {
        if (!this.client) {
            throw new Error("Not connected to the database");
        }

        // Log query and params if debug is enabled
        if (DB.debug.enabled) {
            console.log("[PostgreSQL Query]", query);
            if (params && params.length > 0) {
                console.log("[PostgreSQL Params]", params);
            }
            if (DB.debug.prettifyFull) {
                console.log("[PostgreSQL Full SQL]", prettifySql(query, params ?? []));
            }
        }

        const result = await this.client.query(query, params);
        const rowId = result.rows[0]?.id;
        const insertedId = typeof rowId === "number"
            ? rowId
            : typeof rowId === "string" && rowId.trim() !== "" && !Number.isNaN(Number(rowId))
                ? Number(rowId)
                : undefined;
        return {
            rows: result.rows as Record<string, unknown>[],
            affectedRows: result.rowCount ?? 0,
            ...(insertedId !== undefined ? { insertedId } : {}),
        };
    }

    getPlaceholderPrefix(): string {
        return "$";
    }

    /**
     * Get a numbered placeholder for PostgreSQL ($1, $2, etc.)
     * @param index 1-based parameter index
     */
    private getNumberedPlaceholder(index: number): string {
        return `$${index}`;
    }

    getInsertQuery(tableName: string, columns: string[], values: unknown[]): QueryWithParams {
        const snakeCaseColumns = columns.map(toSnakeCase);
        const placeholders = snakeCaseColumns.map((_, i) => this.getNumberedPlaceholder(i + 1)).join(", ");
        return {
            query: `INSERT INTO ${tableName} (${snakeCaseColumns.join(", ")}) VALUES (${placeholders}) RETURNING *`,
            params: values,
        };
    }

    getUpsertQuery(tableName: string, columns: string[], conflictColumns: string[], values: unknown[]): QueryWithParams {
        const snakeCaseColumns = columns.map(toSnakeCase);
        const snakeCaseConflictColumns = conflictColumns.map(toSnakeCase);
        const placeholders = snakeCaseColumns.map((_, index) => this.getNumberedPlaceholder(index + 1)).join(", ");
        const updateColumns = snakeCaseColumns.filter((column) => !snakeCaseConflictColumns.includes(column));
        const conflictClause = snakeCaseConflictColumns.join(", ");
        const updateClause = updateColumns.length > 0
            ? `DO UPDATE SET ${updateColumns.map((column) => `${column} = EXCLUDED.${column}`).join(", ")}`
            : "DO NOTHING";
        return {
            query: `INSERT INTO ${tableName} (${snakeCaseColumns.join(", ")}) VALUES (${placeholders}) ON CONFLICT (${conflictClause}) ${updateClause} RETURNING *`,
            params: values,
        };
    }

    getUpdateQuery(
        tableName: string,
        columns: string[],
        values: unknown[],
        conditions: Record<string, unknown>
    ): QueryWithParams {
        const allParams: unknown[] = [];

        // Build SET clause with numbered placeholders
        const snakeCaseColumns = columns.map(toSnakeCase);
        const setClause = snakeCaseColumns
            .map((column, index) => {
                allParams.push(values[index]);
                return `${column} = ${this.getNumberedPlaceholder(allParams.length)}`;
            })
            .join(", ");

        // Build WHERE clause with numbered placeholders
        const conditionKeys = Object.keys(conditions);
        let whereClause = "";

        if (conditionKeys.length > 0) {
            const predicates = conditionKeys.map((column) => {
                allParams.push(conditions[column]);
                const snakeColumn = toSnakeCase(column);
                return `${snakeColumn} = ${this.getNumberedPlaceholder(allParams.length)}`;
            });
            whereClause = ` WHERE ${predicates.join(" AND ")}`;
        }

        return {
            query: `UPDATE ${tableName} SET ${setClause}${whereClause}`,
            params: allParams,
        };
    }

    getDeleteQuery(
        tableName: string,
        conditions: Record<string, unknown>,
        limit?: number,
        offset?: number
    ): QueryWithParams {
        const { query: whereClause, params } = this.buildWhereClause(conditions);

        if (limit === undefined && offset === undefined) {
            return {
                query: `DELETE FROM ${tableName}${whereClause}`,
                params,
            };
        }

        // Use subquery for LIMIT/OFFSET in DELETE
        const selectParts = [`SELECT ctid FROM ${tableName}${whereClause}`];
        if (limit !== undefined) {
            selectParts.push(`LIMIT ${limit}`);
        }
        if (offset !== undefined) {
            selectParts.push(`OFFSET ${offset}`);
        }

        return {
            query: `DELETE FROM ${tableName} WHERE ctid IN (${selectParts.join(" ")})`,
            params,
        };
    }

    getSelectQuery(
        tableName: string,
        columns: string[],
        conditions?: Record<string, unknown>,
        limit?: number,
        offset?: number
    ): QueryWithParams {
        const { query: whereClause, params } = this.buildWhereClause(conditions);
        const snakeCaseColumns = columns.map(toSnakeCase);
        const queryParts = [`SELECT ${snakeCaseColumns.join(", ")} FROM ${tableName}${whereClause}`];

        if (limit !== undefined) {
            queryParts.push(`LIMIT ${limit}`);
        }
        if (offset !== undefined) {
            queryParts.push(`OFFSET ${offset}`);
        }

        return {
            query: queryParts.join(" "),
            params,
        };
    }

    getCountQuery(tableName: string, conditions?: Record<string, unknown>): QueryWithParams {
        const { query: whereClause, params } = this.buildWhereClause(conditions);
        return {
            query: `SELECT COUNT(*)::int AS count FROM ${tableName}${whereClause}`,
            params,
        };
    }

    /**
     * Build a WHERE clause with numbered parameterized placeholders ($1, $2, etc.)
     * Returns both the clause string and extracted parameters.
     */
    private buildWhereClause(conditions?: Record<string, unknown>): { query: string; params: unknown[] } {
        if (!conditions || Object.keys(conditions).length === 0) {
            return { query: "", params: [] };
        }

        const params: unknown[] = [];
        const entries = Object.entries(conditions);
        const predicates = entries.map(([column, value]) => {
            params.push(value);
            const snakeColumn = toSnakeCase(column);
            return `${snakeColumn} = ${this.getNumberedPlaceholder(params.length)}`;
        });

        return {
            query: ` WHERE ${predicates.join(" AND ")}`,
            params,
        };
    }
}