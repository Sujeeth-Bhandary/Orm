export interface DatabaseDriverResult {
    rows: Record<string, unknown>[];
    affectedRows: number;
    insertedId?: number;
}

/**
 * Represents a SQL query with separated parameters for safe parameterized execution.
 * Supports database-specific placeholder styles (MySQL: ?, PostgreSQL: $1, $2...).
 */
export interface QueryWithParams {
    query: string;
    params: unknown[];
}

export interface IDatabaseDriver {
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    /**
     * Executes a parameterized SQL query with debug logging support.
     * @param query SQL query string with database-specific placeholders
     * @param params Optional parameter values for the query
     */
    execute(query: string, params?: unknown[]): Promise<DatabaseDriverResult>;

    getPlaceholderPrefix(): string;
    
    /**
     * Returns a QueryWithParams with separated query and params arrays.
     * All WHERE clauses use parameterized placeholders for SQL injection protection.
     */
    getInsertQuery(tableName: string, columns: string[], values: unknown[]): QueryWithParams;
    getUpsertQuery(tableName: string, columns: string[], conflictColumns: string[], values: unknown[]): QueryWithParams;
    getUpdateQuery(tableName: string, columns: string[], values: unknown[], conditions: Record<string, unknown>): QueryWithParams;
    getDeleteQuery(tableName: string, conditions: Record<string, unknown>, limit?: number, offset?: number): QueryWithParams;
    getSelectQuery(tableName: string, columns: string[], conditions?: Record<string, unknown>, limit?: number, offset?: number): QueryWithParams;
    getCountQuery(tableName: string, conditions?: Record<string, unknown>): QueryWithParams;
}

/**
 * Configuration for query logging behavior.
 */
export interface QueryLogConfig {
    enabled: boolean;
    /** Pretty-print the full SQL with interpolated values (for debugging only) */
    prettifyFull: boolean;
}

export class DB {
    private static instance: IDatabaseDriver;
    private static debugConfig: QueryLogConfig = {
        enabled: false,
        prettifyFull: false,
    };

    static setDriver(driver: IDatabaseDriver): void {
        this.instance = driver;
    }

    static get driver(): IDatabaseDriver {
        if (!this.instance) {
            throw new Error("Database driver not set");
        }
        return this.instance;
    }

    /**
     * Enable or configure query logging.
     * @param enabled Enable/disable logging
     * @param prettifyFull If true, also logs the full SQL with interpolated values (for debugging only)
     */
    static setDebug(enabled: boolean, prettifyFull: boolean = false): void {
        DB.debugConfig.enabled = enabled;
        DB.debugConfig.prettifyFull = prettifyFull;
    }

    static get debug(): QueryLogConfig {
        return DB.debugConfig;
    }
}
