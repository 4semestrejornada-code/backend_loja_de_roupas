import type { OrderService } from "../services/OrderService.js";
import { CrudController } from "./CrudController.js";

export class OrderController extends CrudController {
    constructor(service: OrderService) {
        super(service, "Pedido removido com sucesso.");
    }
}
