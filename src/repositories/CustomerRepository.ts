import type { Customer, CustomerFields } from "../model/Customer.js";
import { CatalogRepository } from "./CatalogRepository.js";

export class CustomerRepository extends CatalogRepository<Customer, CustomerFields> {
    constructor() {
        super("customers", "name");
    }
}
