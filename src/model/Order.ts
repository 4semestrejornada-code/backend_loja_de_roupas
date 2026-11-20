import { HttpError } from "../utils/httpError.js";
import { integer, isPlainObject, option, optionalText, parseFields, uuid } from "../utils/validation.js";

export const orderStatuses = ["pending", "paid", "shipped", "delivered", "cancelled"] as const;
export const paymentMethods = ["pix", "credit_card", "debit_card", "boleto"] as const;
type Status = typeof orderStatuses[number];
type PaymentMethod = typeof paymentMethods[number];

interface ItemInput {
    product_id: string;
    quantity: number;
}

interface OrderItem extends ItemInput {
    id: string;
    unit_price: number;
}

interface OrderFields {
    items: ItemInput[];
    payment_method: PaymentMethod | null;
    shipping_address: string | null;
}

export type OrderInput = Pick<OrderFields, "items"> & Partial<OrderFields> & { customer_id: string };
export type OrderChanges = Partial<OrderFields & { status: Status }>;

export interface OrderData extends Omit<OrderFields, "items"> {
    id: string;
    customer_id: string;
    status: Status;
    total: number;
    items: OrderItem[];
    created_at: string;
    updated_at: string;
}

function items(value: unknown): ItemInput[] {
    if (!Array.isArray(value) || value.length < 1 || value.length > 100) {
        throw new HttpError(400, "Informe entre 1 e 100 itens no pedido.");
    }
    const ids = new Set<string>();
    return value.map((entry: unknown) => {
        if (!isPlainObject(entry)) throw new HttpError(400, "Cada item deve ser um objeto.");
        const id = uuid(entry.product_id, "product_id");
        const quantity = integer(1, 10)(entry.quantity, "quantity");
        if (ids.has(id)) throw new HttpError(400, "O mesmo produto só pode aparecer uma vez no pedido.");
        ids.add(id);
        return { product_id: id, quantity };
    });
}

const orderFields = {
    items,
    payment_method: (value: unknown, field: string) => value === null ? null : option(paymentMethods)(value, field),
    shipping_address: optionalText(255),
};

const transitions: Record<Status, readonly Status[]> = {
    pending: ["paid", "cancelled"],
    paid: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
};

export class Order {
    constructor(private readonly data: OrderData) {}

    static createInput(input: unknown): OrderInput {
        return parseFields<OrderFields & { customer_id: string }, "customer_id" | "items">(
            input, { ...orderFields, customer_id: uuid }, ["customer_id", "items"],
        );
    }

    updateInput(input: unknown): OrderChanges {
        const data = parseFields<OrderFields & { status: Status }>(input, { ...orderFields, status: option(orderStatuses) });
        const current = this.data.status;
        if (transitions[current].length === 0) throw new HttpError(422, "O pedido já está finalizado.");
        if (data.status && data.status !== current && !transitions[current].includes(data.status)) {
            throw new HttpError(422, "Transição de status inválida.");
        }
        if (data.items && (current !== "pending" || data.status === "cancelled")) {
            throw new HttpError(422, "Só é possível alterar itens de um pedido pendente sem cancelá-lo.");
        }
        return data;
    }

    assertRemovable() {
        if (this.data.status !== "pending" && this.data.status !== "cancelled") {
            throw new HttpError(422, "Só é possível excluir pedidos pendentes ou cancelados.");
        }
    }
}
