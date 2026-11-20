import { newProduct, productChanges, type Product, type ProductFields } from "../model/Product.js";
import type { CategoryRepository } from "../repositories/CategoryRepository.js";
import type { ProductRepository } from "../repositories/ProductRepository.js";
import { HttpError } from "../utils/httpError.js";
import { CatalogService } from "./CatalogService.js";

type Storage = Pick<ProductRepository, "findAll" | "findById" | "create" | "update" | "remove">;

export class ProductService extends CatalogService<Product, ProductFields> {
    constructor(products: Storage, private readonly categories: Pick<CategoryRepository, "findById">) {
        super(products, newProduct, productChanges, "Produto não encontrado.");
    }

    protected override async checkRelations(fields: Partial<ProductFields>) {
        if (!fields.category_id) return;
        const category = await this.categories.findById(fields.category_id);
        if (!category) throw new HttpError(400, "A categoria informada em 'category_id' não existe.");
        if (!category.active) throw new HttpError(422, "A categoria informada está inativa.");
    }
}
