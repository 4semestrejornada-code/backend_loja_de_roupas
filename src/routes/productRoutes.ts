import type { ProductController } from "../controller/Productcontroller.js";
import { crudRoutes } from "./crudRoutes.js";

export function productRoutes(controller: ProductController) {
    return crudRoutes(controller);
}
