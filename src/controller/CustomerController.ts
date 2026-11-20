import type { CustomerService } from "../services/CustomerService.js";
import { CrudController } from "./CrudController.js";

export class CustomerController extends CrudController {
    constructor(service: CustomerService) {
        super(service, "Cliente removido com sucesso.");
    }
}
