import getSupabase from "../config/supabase.js";
import type { OrderChanges, OrderData, OrderInput } from "../model/Order.js";

const selection = "*,items:order_items(id,product_id,quantity,unit_price)";

export class OrderRepository {
    async findAll(): Promise<OrderData[]> {
        const { data, error } = await getSupabase().from("orders").select(selection)
            .order("created_at", { ascending: false }).order("product_id", { referencedTable: "items" });
        if (error) throw error;
        return data as OrderData[];
    }

    async findById(id: string): Promise<OrderData | null> {
        const { data, error } = await getSupabase().from("orders").select(selection)
            .eq("id", id).order("product_id", { referencedTable: "items" }).maybeSingle();
        if (error) throw error;
        return data as OrderData | null;
    }

    create(data: OrderInput) {
        return this.change<OrderData>("create", null, data);
    }

    update(id: string, data: OrderChanges) {
        return this.change<OrderData>("update", id, data);
    }

    async remove(id: string): Promise<void> {
        await this.change<{ id: string }>("delete", id, {});
    }

    private async change<T>(action: string, id: string | null, data: OrderInput | OrderChanges): Promise<T> {
        const { data: result, error } = await getSupabase().rpc("change_clothing_order", {
            p_action: action,
            p_id: id,
            p_data: data,
        });
        if (error) throw error;
        return result as T;
    }
}
