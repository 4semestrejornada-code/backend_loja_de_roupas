import { randomInt, randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, expect, it } from "vitest";
import app from "../../src/app.js";

const api = request(app);
const prefix = `Teste ${randomUUID()}`;
const password = randomUUID();
const auth = { "X-Catalog-Password": password };
const resources: Record<string, string[]> = { orders: [], products: [], customers: [], categories: [] };

beforeAll(() => {
    if (!process.env.TEST_SUPABASE_URL || !process.env.TEST_SUPABASE_SECRET_KEY) {
        throw new Error("Preencha TEST_SUPABASE_URL e TEST_SUPABASE_SECRET_KEY no .env.test de um projeto de testes.");
    }
    process.env.SUPABASE_URL = process.env.TEST_SUPABASE_URL;
    process.env.SUPABASE_SECRET_KEY = process.env.TEST_SUPABASE_SECRET_KEY;
    process.env.CATALOG_WRITE_PASSWORD = password;
});

afterAll(async () => {
    const errors: string[] = [];
    for (const [resource, ids] of Object.entries(resources)) {
        for (const id of ids) {
            const path = `/${resource}/${id}`;
            try {
                if (resource === "orders") {
                    const order = await api.get(path).set(auth);
                    if (order.body.status === "paid") {
                        await api.put(path).set(auth).send({ status: "cancelled" }).expect(200);
                    }
                }
                const result = await api.delete(path).set(auth);
                if (result.status !== 200 && result.status !== 404) errors.push(`${path} (${result.status})`);
            } catch {
                errors.push(path);
            }
        }
    }
    expect(errors, "Falha ao limpar registros criados pelo teste").toEqual([]);
});

async function create(resource: string, body: object) {
    const result = await api.post(`/${resource}`).set(auth).send(body);
    if (result.status === 201 && typeof result.body.id === "string") resources[resource]!.push(result.body.id);
    expect(result.status, JSON.stringify(result.body)).toBe(201);
    return result.body;
}

async function read(resource: string, id: string) {
    const response = await api.get(`/${resource}/${id}`).set(auth).expect(200);
    return response.body;
}

async function deleteRecord(resource: string, id: string) {
    await api.delete(`/${resource}/${id}`).set(auth).expect(200);
    await api.get(`/${resource}/${id}`).set(auth).expect(404);
}

it("persiste o CRUD e mantém pedido, preço e estoque consistentes em operações concorrentes", async () => {
    const category = await create("categories", { name: `${prefix} Roupas`, display_order: 9 });
    const first = await create("products", { category_id: category.id, name: `${prefix} Camiseta`, price: 59.9, stock: 8 });
    const second = await create("products", { category_id: category.id, name: `${prefix} Meia`, price: 9.5, stock: 1 });
    const customer = await create("customers", {
        name: `${prefix} Cliente`, email: `${randomUUID()}@example.com`,
        cpf: String(randomInt(0, 100_000_000_000)).padStart(11, "0"),
    });
    for (const [resource, record] of [["categories", category], ["products", first], ["customers", customer]] as const) {
        expect(await read(resource, record.id)).toEqual(record);
        expect((await api.get(`/${resource}`).set(auth).expect(200)).body).toContainEqual(record);
    }

    await api.put(`/categories/${category.id}`).set(auth).send({ display_order: 12 }).expect(200)
        .expect(({ body }) => expect(body.display_order).toBe(12));
    await api.put(`/customers/${customer.id}`).set(auth).send({ phone: "41000000000" }).expect(200)
        .expect(({ body }) => expect(body.phone).toBe("41000000000"));
    await api.post("/categories").set(auth).send({ name: category.name.toUpperCase() }).expect(409);
    await api.post("/products").set(auth)
        .send({ category_id: category.id, name: prefix, price: 10, sku: first.sku }).expect(409);
    await api.post("/customers").set(auth)
        .send({ name: prefix, email: customer.email.toUpperCase(), cpf: customer.cpf }).expect(409);

    const orderBody = (firstQuantity: number, secondQuantity: number) => ({
        customer_id: customer.id,
        items: [{ product_id: first.id, quantity: firstQuantity }, { product_id: second.id, quantity: secondQuantity }],
    });

    await api.post("/orders").set(auth).send(orderBody(2, 2)).expect(422);
    expect((await read("products", first.id)).stock).toBe(8);
    expect((await read("products", second.id)).stock).toBe(1);

    const order = await create("orders", { ...orderBody(2, 1), payment_method: "pix", total: 1 });
    expect(order).toMatchObject({ status: "pending", total: 129.3, payment_method: "pix" });
    expect(await read("orders", order.id)).toEqual(order);
    expect((await api.get("/orders").set(auth).expect(200)).body).toContainEqual(order);
    expect((await read("products", first.id)).stock).toBe(6);
    expect((await read("products", second.id)).stock).toBe(0);
    await api.delete(`/customers/${customer.id}`).set(auth).expect(409);
    await api.delete(`/categories/${category.id}`).set(auth).expect(409);
    await api.delete(`/products/${first.id}`).set(auth).expect(409);

    await api.put(`/products/${first.id}`).set(auth).send({ price: 69.9 }).expect(200);
    await api.put(`/orders/${order.id}`).set(auth).send({ items: orderBody(3, 1).items }).expect(200)
        .expect(({ body }) => expect(body.total).toBe(189.2));
    expect((await read("products", first.id)).stock).toBe(5);
    await api.put(`/orders/${order.id}`).set(auth).send({ status: "paid" }).expect(200);
    await api.put(`/orders/${order.id}`).set(auth).send({ status: "cancelled" }).expect(200);
    await api.put(`/orders/${order.id}`).set(auth).send({ status: "cancelled" }).expect(422);
    await deleteRecord("orders", order.id);
    expect((await read("products", first.id)).stock).toBe(8);
    expect((await read("products", second.id)).stock).toBe(1);

    const concurrentOrder = { customer_id: customer.id, items: [{ product_id: first.id, quantity: 7 }] };
    const attempts = await Promise.all([
        api.post("/orders").set(auth).send(concurrentOrder),
        api.post("/orders").set(auth).send(concurrentOrder),
    ]);
    const created = attempts.filter((result) => result.status === 201);
    for (const result of created) resources.orders!.push(result.body.id);
    expect(attempts.map((result) => result.status).sort()).toEqual([201, 422]);
    expect((await read("products", first.id)).stock).toBe(1);
    await deleteRecord("orders", created[0]!.body.id);
    expect((await read("products", first.id)).stock).toBe(8);

    await deleteRecord("products", first.id);
    await deleteRecord("products", second.id);
    await deleteRecord("customers", customer.id);
    await deleteRecord("categories", category.id);
});
