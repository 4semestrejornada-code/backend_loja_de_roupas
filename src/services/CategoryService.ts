import { categoryChanges, newCategory, type Category, type CategoryFields } from "../model/Category.js";
import type { CategoryRepository } from "../repositories/CategoryRepository.js";
import { HttpError } from "../utils/httpError.js";
import { CatalogService } from "./CatalogService.js";

type Storage = Pick<CategoryRepository, "findAll" | "findById" | "create" | "update" | "remove" | "searchByKeyword">;

export class CategoryService extends CatalogService<Category, CategoryFields> {
    constructor(private readonly categories: Storage) {
        super(categories, newCategory, categoryChanges, "Categoria não encontrada.");
    }

    search(keyword: string) {
        if (!keyword.trim()) throw new HttpError(400, "Palavra-chave não fornecida.");
        return this.categories.searchByKeyword(keyword);
    }
}
