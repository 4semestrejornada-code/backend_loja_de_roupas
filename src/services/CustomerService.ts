import { customerChanges, newCustomer, type Customer, type CustomerFields } from "../model/Customer.js";
import type { CustomerRepository } from "../repositories/CustomerRepository.js";
import { CatalogService } from "./CatalogService.js";

type Storage = Pick<CustomerRepository, "findAll" | "findById" | "create" | "update" | "remove">;

export class CustomerService extends CatalogService<Customer, CustomerFields> {
    constructor(customers: Storage) {
        super(customers, newCustomer, customerChanges, "Cliente não encontrado.");
    }
}
