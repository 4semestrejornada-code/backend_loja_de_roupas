import getSupabase from "../config/supabase.js";

export class CatalogRepository<Row, Fields extends object> {
    constructor(private readonly table: string, private readonly sort: string) {}

    async findAll(): Promise<Row[]> {
        const { data, error } = await getSupabase().from(this.table).select("*").order(this.sort);
        if (error) throw error;
        return data as Row[];
    }

    async findById(id: string): Promise<Row | null> {
        const { data, error } = await getSupabase().from(this.table).select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        return data as Row | null;
    }

    async create(fields: Partial<Fields>): Promise<Row> {
        const { data, error } = await getSupabase().from(this.table).insert(this.writeData(fields)).select().single();
        if (error) throw error;
        return data as Row;
    }

    async update(id: string, fields: Partial<Fields>): Promise<Row | null> {
        const { data, error } = await getSupabase().from(this.table).update(this.writeData(fields))
            .eq("id", id).select().maybeSingle();
        if (error) throw error;
        return data as Row | null;
    }

    async remove(id: string): Promise<boolean> {
        const { data, error } = await getSupabase().from(this.table).delete().eq("id", id).select("id").maybeSingle();
        if (error) throw error;
        return data !== null;
    }

    protected writeData(fields: Partial<Fields>): object {
        return fields;
    }
}
