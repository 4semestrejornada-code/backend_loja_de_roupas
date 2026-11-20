import type { ProductService } from "../services/ProductService.js";
import { CrudController } from "./CrudController.js";

export class ProductController extends CrudController {
    constructor(service: ProductService) {
        super(service, "Produto removido com sucesso.");
    }
}
