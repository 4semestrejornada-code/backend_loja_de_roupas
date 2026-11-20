import type { Product, ProductFields } from "../model/Product.js";
import { CatalogRepository } from "./CatalogRepository.js";

export class ProductRepository extends CatalogRepository<Product, ProductFields> {
    constructor() {
        super("products", "name");
    }

    protected override writeData(fields: Partial<ProductFields>) {
        return fields.name === undefined ? fields : { ...fields, title: fields.name };
    }
}
