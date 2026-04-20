import type { ConnectionOptions } from "mysql2";
import type { DatabaseDriverResult, IDatabaseDriver, QueryWithParams } from "../core/db.js";
import { DB } from "../core/db.js";
import { createConnection, Connection } from "mysql2/promise";

/**
 * Utility to pretty-print SQL with interpolated parameters for debugging.
 * WARNING: Only for debugging. Never use with untrusted user input.
 */
function prettifySql(query: string, params: unknown[]): string {
    let paramIndex = 0;
    return query.replace(/\?/g, () => {
        const value = params[paramIndex++];
        if (value === null) return "NULL";
        if (typeof value === "string") return `'${value.replace(/'/g, "''")}'`;
        if (value instanceof Date) return `'${value.toISOString().replace("T", " ").replace("Z", "")}'`;
        if (typeof value === "boolean") return value ? "1" : "0";
        return String(value);
    });
}

export class MySqlDriver implements IDatabaseDriver {
    private connection: Connection | null = null;
    private connectionConfig: string | ConnectionOptions;

    constructor(connectionConfig: string | ConnectionOptions) {
        this.connectionConfig = connectionConfig;
    }

    async connect(): Promise<void> {
        if (this.connection) {
            return;
        }
        this.connection = await (typeof this.connectionConfig === "string"
            ? createConnection(this.connectionConfig)
            : createConnection(this.connectionConfig));
        await this.connection.query("SELECT 1");
    }

    async disconnect(): Promise<void> {
        if (!this.connection) {
            return;
        }
        await this.connection.end();
        this.connection = null;
    }

    async execute(query: string, params?: unknown[]): Promise<DatabaseDriverResult> {
        if (!this.connection) {
            throw new Error("Not connected to the database");
        }

        // Log query and params if debug is enabled
        if (DB.debug.enabled) {
            console.log("[MySQL Query]", query);
            if (params && params.length > 0) {
                console.log("[MySQL Params]", params);
            }
            if (DB.debug.prettifyFull) {
                console.log("[MySQL Full SQL]", prettifySql(query, params ?? []));
            }
        }

        const [results] = await this.connection.execute(query, params as any);
        if (Array.isArray(results)) {
            return {
                rows: results as Record<string, unknown>[],
                affectedRows: 0,
            };
        }

        if (results && typeof results === "object" && "affectedRows" in results) {
            const maybeInsertId = "insertId" in results ? results.insertId : undefined;
            const insertedId = typeof maybeInsertId === "number" && Number.isFinite(maybeInsertId)
                ? maybeInsertId
                : undefined;
            return {
                rows: [],
                affectedRows: Number(results.affectedRows ?? 0),
                ...(insertedId !== undefined ? { insertedId } : {}),
            };
        }

        return {
            rows: [],
            affectedRows: 0,
        };
    }

    getPlaceholderPrefix(): string {
        return "?";
    }

    getInsertQuery(tableName: string, columns: string[], values: unknown[]): QueryWithParams {
        const placeholders = columns.map(() => "?").join(", ");
        return {
            query: `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${placeholders})`,
            params: values,
        };
    }

    getUpsertQuery(tableName: string, columns: string[], _conflictColumns: string[], values: unknown[]): QueryWithParams {
        const placeholders = columns.map(() => "?").join(", ");
        const updateColumns = columns.filter((column) => column !== "id");
        const updateAssignments = updateColumns.map((column) => `${column} = VALUES(${column})`);
        updateAssignments.push("id = LAST_INSERT_ID(id)");
        const updateClause = updateAssignments.join(", ");
        return {
            query: `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updateClause}`,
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

        // Build SET clause with placeholders
        const setClause = columns
            .map((column) => {
                allParams.push(values[columns.indexOf(column)]);
                return `${column} = ?`;
            })
            .join(", ");

        // Build WHERE clause with placeholders
        const conditionKeys = Object.keys(conditions);
        let whereClause = "";

        if (conditionKeys.length > 0) {
            const predicates = conditionKeys.map((column) => {
                allParams.push(conditions[column]);
                return `${column} = ?`;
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
        const queryParts = [`DELETE FROM ${tableName}${whereClause}`];

        if (limit !== undefined && offset !== undefined) {
            queryParts.push(`LIMIT ${offset}, ${limit}`);
        } else if (limit !== undefined) {
            queryParts.push(`LIMIT ${limit}`);
        }

        return {
            query: queryParts.join(" "),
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
        const queryParts = [`SELECT ${columns.join(", ")} FROM ${tableName}${whereClause}`];

        if (limit !== undefined) {
            queryParts.push(`LIMIT ${limit}`);
        } else if (offset !== undefined) {
            queryParts.push("LIMIT 18446744073709551615");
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
            query: `SELECT COUNT(*) AS count FROM ${tableName}${whereClause}`,
            params,
        };
    }

    /**
     * Build a WHERE clause with parameterized placeholders.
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
            return `${column} = ?`;
        });

        return {
            query: ` WHERE ${predicates.join(" AND ")}`,
            params,
        };
    }
}