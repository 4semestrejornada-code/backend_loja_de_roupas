import getSupabase from "../config/supabase.js";
import type { Category, CategoryFields } from "../model/Category.js";
import { CatalogRepository } from "./CatalogRepository.js";

export class CategoryRepository extends CatalogRepository<Category, CategoryFields> {
    constructor() {
        super("categories", "display_order");
    }

    async searchByKeyword(keyword: string): Promise<Category[]> {
        const term = keyword.replace(/[,()%*"\\]/g, " ").trim();
        if (!term) return [];
        const { data, error } = await getSupabase().from("categories").select("*")
            .or(`name.ilike."%${term}%",description.ilike."%${term}%"`)
            .order("display_order");
        if (error) throw error;
        return data as Category[];
    }
}
