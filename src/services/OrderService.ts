import { Order } from "../model/Order.js";
import type { OrderRepository } from "../repositories/OrderRepository.js";
import type { CustomerRepository } from "../repositories/CustomerRepository.js";
import { HttpError } from "../utils/httpError.js";
import { uuid } from "../utils/validation.js";

type Storage = Pick<OrderRepository, "findAll" | "findById" | "create" | "update" | "remove">;

export class OrderService {
    constructor(private readonly orders: Storage, private readonly customers: Pick<CustomerRepository, "findById">) {}

    list() {
        return this.orders.findAll();
    }

    async get(id: string) {
        const order = await this.orders.findById(uuid(id));
        if (!order) throw new HttpError(404, "Pedido não encontrado.");
        return order;
    }

    async create(input: unknown) {
        const fields = Order.createInput(input);
        const customer = await this.customers.findById(fields.customer_id);
        if (!customer?.active) throw new HttpError(422, "Informe um cliente ativo para o pedido.");
        return this.orders.create(fields);
    }

    async update(id: string, input: unknown) {
        const current = await this.get(id);
        return this.orders.update(current.id, new Order(current).updateInput(input));
    }

    async remove(id: string) {
        const current = await this.get(id);
        new Order(current).assertRemovable();
        await this.orders.remove(current.id);
    }
}
