import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";

type Row = Record<string, unknown> & { id: string };
const rows = { categories: new Map<string, Row>(), products: new Map<string, Row>(),
    customers: new Map<string, Row>(), orders: new Map<string, Row>() };
const secret = "senha de teste á";
const authorization = { "X-Catalog-Password": encodeURIComponent(secret) };
const api = request(app);

const gateway = vi.fn(async (resource: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(resource instanceof Request ? resource.url : resource);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (url.pathname === "/rest/v1/rpc/change_clothing_order") {
        if (body.p_action === "create") {
            const id = randomUUID();
            const items = body.p_data.items.map((item: { product_id: string; quantity: number }) => ({
                ...item, id: randomUUID(), unit_price: rows.products.get(item.product_id)?.price,
            }));
            const total = items.reduce((sum: number, item: { quantity: number; unit_price: number }) =>
                sum + item.quantity * item.unit_price, 0);
            const row = { id, payment_method: null, shipping_address: null, ...body.p_data, status: "pending", items, total };
            rows.orders.set(id, row);
            return Response.json(row);
        }
        const id = body.p_id;
        if (body.p_action === "delete") {
            rows.orders.delete(id);
            return Response.json({ id });
        }
        const row = { ...rows.orders.get(id), ...body.p_data, id };
        rows.orders.set(id, row);
        return Response.json(row);
    }

    const table = url.pathname.split("/").at(-1) as keyof typeof rows;
    const records = rows[table];
    if (!records) return Response.json({ code: "PGRST205" }, { status: 404 });
    const id = url.searchParams.get("id")?.slice(3);
    const existing = id ? records.get(id) : undefined;
    if (method === "POST") {
        const newId = randomUUID();
        const row = { id: newId, active: true, ...body };
        records.set(newId, row);
        return Response.json(row, { status: 201 });
    }
    if (method === "PATCH" && existing) {
        Object.assign(existing, body);
    }
    if (method === "DELETE" && existing) {
        if (table === "categories" && [...rows.products.values()].some((row) => row.category_id === id)) {
            return Response.json({ code: "23503" }, { status: 409 });
        }
        records.delete(existing.id);
    }
    return Response.json(id ? (existing ? [existing] : []) : [...records.values()]);
});

beforeAll(() => {
    vi.stubEnv("SUPABASE_URL", "https://clothing-test.example");
    vi.stubEnv("SUPABASE_SECRET_KEY", "chave-ficticia");
    vi.stubEnv("CATALOG_WRITE_PASSWORD", secret);
    vi.stubGlobal("fetch", gateway);
});

afterAll(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

async function checkCrud(path: string, input: object, changes: object, afterCreate?: (id: string) => Promise<void>) {
    const { body } = await api.post(path).set(authorization).send(input).expect(201);
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect((await api.get(path).set(authorization).expect(200)).body).toContainEqual(body);
    expect((await api.get(`${path}/${body.id}`).set(authorization).expect(200)).body).toEqual(body);
    expect((await api.put(`${path}/${body.id}`).set(authorization).send(changes).expect(200)).body)
        .toMatchObject({ ...changes, id: body.id });
    if (afterCreate) await afterCreate(body.id);
    await api.delete(`${path}/${body.id}`).set(authorization).expect(200);
    await api.get(`${path}/${body.id}`).set(authorization).expect(404);
    await api.put(`${path}/${body.id}`).set(authorization).send(changes).expect(404);
    await api.delete(`${path}/${body.id}`).set(authorization).expect(404);
    return body;
}

describe("Integração HTTP com o cliente Supabase e respostas PostgREST simuladas", () => {
    it("entrega o catálogo, o OpenAPI e os erros de rota e de JSON", async () => {
        await api.get("/").set("Accept", "text/html").expect(302).expect("Location", "/catalogo.html");
        await api.get("/?format=json").set("Accept", "text/html").expect(200).expect(({ body }) => {
            expect(body.message).toBe("Clothing Store System - API");
        });
        await api.get("/catalogo.html").expect(200);
        await api.get("/api-docs").expect(200).expect(/SwaggerUIBundle/);
        const { body } = await api.get("/api-docs.json").expect(200);
        for (const route of ["/categories", "/products", "/customers", "/orders"]) {
            expect(body.paths[route]).toMatchObject({ get: {}, post: {} });
            expect(body.paths[`${route}/{id}`]).toMatchObject({ get: {}, put: {}, delete: {} });
        }
        await api.get("/inexistente").expect(404);
        await api.post("/categories").set("Content-Type", "application/json").send("{").expect(400);
    });

    it("preserva as consultas públicas e exige senha para dados de clientes e pedidos", async () => {
        await api.get("/products").expect(200);
        await api.head("/categories").expect(200);
        const calls = gateway.mock.calls.length;
        await api.get("/customers").expect(401).expect("Cache-Control", "no-store");
        await api.get("/orders").set("X-Catalog-Password", "incorreta").expect(401);
        await api.post("/categories").send({ name: "Teste" }).expect(401);
        expect(gateway).toHaveBeenCalledTimes(calls);

        vi.stubEnv("CATALOG_WRITE_PASSWORD", "");
        try {
            await api.get("/orders").expect(503);
            vi.stubEnv("VERCEL", "1");
            await api.post("/products").send({}).expect(503);
            vi.stubEnv("VERCEL", "0");
            await api.post("/categories").send({}).expect(400);
        } finally {
            vi.stubEnv("CATALOG_WRITE_PASSWORD", secret);
        }
        vi.stubEnv("SUPABASE_URL", "");
        try {
            await api.get("/products").expect(503);
        } finally {
            vi.stubEnv("SUPABASE_URL", "https://clothing-test.example");
        }
    });

    it("executa o CRUD das quatro entidades e respeita os vínculos", async () => {
        await checkCrud("/categories", { name: " Camisetas ", description: "Algodão", active: true },
            { display_order: 2 }, async (categoryId) => {
                await api.get("/categories/search/Camisetas").expect(200).expect(({ body }) => {
                    expect(body[0].id).toBe(categoryId);
                    expect(body[0].name).toBe("Camisetas");
                });
                await api.get("/categories/search/%20").expect(400);
                await api.get("/categories/search/%25").expect(200, []);
                await checkCrud("/products", { name: "Camiseta básica", category_id: categoryId, price: 50, stock: 20 },
                    { name: "Camiseta regular" }, async (productId) => {
                        expect((await api.get(`/products/${productId}`).expect(200)).body.title).toBe("Camiseta regular");
                        await api.delete(`/categories/${categoryId}`).set(authorization).expect(409);
                        await checkCrud("/customers", { name: "Cliente Teste", email: "teste@example.com", cpf: "00000000001" },
                            { phone: "41900000000" }, async (customerId) => {
                                const order = await checkCrud("/orders", {
                                    customer_id: customerId, items: [{ product_id: productId, quantity: 2 }],
                                }, { status: "cancelled" });
                                expect(order).toMatchObject({ status: "pending", total: 100,
                                    items: [{ product_id: productId, quantity: 2, unit_price: 50 }] });
                            });
                    });
            });
        await api.get("/categories/invalido").expect(400);
        await api.post("/products").set(authorization).send({ name: "Sem categoria", price: 50 }).expect(400);
        await api.post("/orders").set(authorization).send({ customer_id: randomUUID(), items: [] }).expect(400);
        await api.post("/orders").set(authorization)
            .send({ customer_id: randomUUID(), items: [{ product_id: randomUUID(), quantity: 2 }] }).expect(422);
    });
});
