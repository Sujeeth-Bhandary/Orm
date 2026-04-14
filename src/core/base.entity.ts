import { DB } from "./db.js";
import { Column, getColumnSqlName } from "./column.decorator.js";
import { TABLE_METADATA_KEY } from "./table.decorator.js";


export interface IBaseEntity {
    id?: number | undefined;

    createdAt: Date;
    createdBy: number;
    updatedAt: Date;
    updatedBy: number;
}

export abstract class BaseEntity implements IBaseEntity {

    @Column()
    id?: number | undefined;

    @Column()
    createdAt: Date;
    @Column()
    createdBy: number;
    @Column()
    updatedAt: Date;
    @Column()
    updatedBy: number;

    constructor(entity: IBaseEntity) {
        this.id = entity.id;
        this.createdAt = entity.createdAt;
        this.createdBy = entity.createdBy;
        this.updatedAt = entity.updatedAt;
        this.updatedBy = entity.updatedBy;
    }

    async save(): Promise<void> {
        const ctor = this.constructor;
        const proto = Object.getPrototypeOf(this) as object;
        const propertyValues = Object.keys(this).reduce<Record<string, unknown>>((acc, key) => {
            acc[key] = (this as any)[key];
            return acc;
        }, {});
        const mappedValues = BaseEntity.mapPropertyKeysToDbColumns(proto, propertyValues);
        const columns = Object.keys(mappedValues);
        const values = Object.values(mappedValues);
        const query = DB.driver.getInsertQuery(Reflect.getMetadata(TABLE_METADATA_KEY, ctor), columns);
        await DB.driver.execute(query, values);
    }
    static async findAll<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, conditions?: Record<string, unknown>, limit?: number, offset?: number): Promise<T[]> {
        const dbConditions = conditions ? BaseEntity.mapPropertyKeysToDbColumns(this.prototype, conditions) : undefined;
        const query = DB.driver.getSelectQuery(Reflect.getMetadata(TABLE_METADATA_KEY, this), ['*'], dbConditions, limit, offset);
        const result = await DB.driver.execute(query);
        return result.map((row: any) => new this(row));
    }
    static async findOne<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, conditions: Record<string, unknown>): Promise<T | null> {
        const results = await (this as any).findAll(conditions);
        return results.length > 0 ? results[0] : null;
    }
    static async findById<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, id: number): Promise<T | null> {
        return await (this as any).findOne({ id });
    }
    static async deleteAll<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, conditions: Record<string, unknown>, limit?: number, offset?: number): Promise<number> {
        const dbConditions = BaseEntity.mapPropertyKeysToDbColumns(this.prototype, conditions);
        const query = DB.driver.getDeleteQuery(Reflect.getMetadata(TABLE_METADATA_KEY, this), dbConditions, limit, offset);
        const result = await DB.driver.execute(query);
        return result.affectedRows;
    }
    static async deleteOne<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, conditions: Record<string, unknown>): Promise<boolean> {
        const affectedRows = await (this as any).deleteAll(conditions, 1);
        return affectedRows > 0;
    }
    static async deleteById<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, id: number): Promise<boolean> {
        return await (this as any).deleteOne({ id });
    }
    static async count<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, conditions?: Record<string, unknown>): Promise<number> {
        const dbConditions = conditions ? BaseEntity.mapPropertyKeysToDbColumns(this.prototype, conditions) : undefined;
        const query = DB.driver.getCountQuery(Reflect.getMetadata(TABLE_METADATA_KEY, this), dbConditions);
        const result = await DB.driver.execute(query);
        return result[0].count;
    }
    static async updateAll<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, updates: Record<string, unknown>, conditions: Record<string, unknown>): Promise<number> {
        const dbUpdates = BaseEntity.mapPropertyKeysToDbColumns(this.prototype, updates);
        const dbConditions = BaseEntity.mapPropertyKeysToDbColumns(this.prototype, conditions);
        const query = DB.driver.getUpdateQuery(Reflect.getMetadata(TABLE_METADATA_KEY, this), Object.keys(dbUpdates), dbConditions);
        const params = [...Object.values(updates), ...Object.values(conditions)];
        const result = await DB.driver.execute(query, params);
        return result.affectedRows;
    }
    static async updateById<T extends BaseEntity, I extends IBaseEntity>(this: new (entity: I) => T, id: number, updates: Record<string, unknown>): Promise<boolean> {
        const affectedRows = await (this as any).updateAll(updates, { id });
        return affectedRows > 0;
    }

    private static mapPropertyKeysToDbColumns(
        prototype: object,
        values: Record<string, unknown>
    ): Record<string, unknown> {
        const mapped: Record<string, unknown> = {};
        for (const [propertyName, value] of Object.entries(values)) {
            const metadata = getColumnSqlName(prototype, propertyName);
            const dbColumnName = metadata.dbColumnName;
            if (!dbColumnName) {
                continue;
            }
            mapped[dbColumnName] = value;
        }

        return mapped;
    }
}