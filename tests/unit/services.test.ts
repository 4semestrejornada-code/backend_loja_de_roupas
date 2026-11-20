import { describe, expect, it, vi } from "vitest";
import { CategoryService } from "../../src/services/CategoryService.js";
import { CustomerService } from "../../src/services/CustomerService.js";
import { OrderService } from "../../src/services/OrderService.js";
import { ProductService } from "../../src/services/ProductService.js";
import type { OrderData } from "../../src/model/Order.js";
import { translateError } from "../../src/utils/httpError.js";

const id = "e0110000-0000-4000-8000-000000000001";
const productId = "e0120000-0000-4000-8000-000000000001";

function repository() {
    return { findAll: vi.fn(), findById: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() };
}

describe("Categorias", () => {
    it("normaliza o nome e valida dados antes de gravar", async () => {
        const store = { ...repository(), searchByKeyword: vi.fn() };
        const service = new CategoryService(store);
        await service.create({ name: " Camisetas ", display_order: 2, icon: null });
        expect(store.create).toHaveBeenCalledWith({ name: "Camisetas", display_order: 2, icon: null });
        await expect(service.create({ name: " ", active: "true", display_order: -1, description: 1 }))
            .rejects.toMatchObject({ status: 400, errors: expect.arrayContaining([
                expect.stringContaining("name"), expect.stringContaining("display_order"),
                expect.stringContaining("active"), expect.stringContaining("description"),
            ]) });
        await expect(service.get("invalido")).rejects.toMatchObject({ status: 400 });
        await expect(service.create(null)).rejects.toMatchObject({ status: 400 });
        expect(() => service.search(" ")).toThrow("Palavra-chave");
        expect(store.create).toHaveBeenCalledTimes(1);
    });

    it("retorna 404 ao alterar ou remover um ID inexistente", async () => {
        const store = { ...repository(), searchByKeyword: vi.fn() };
        const service = new CategoryService(store);
        await expect(service.update(id, { name: "Calças" })).rejects.toMatchObject({ status: 404 });
        await expect(service.remove(id)).rejects.toMatchObject({ status: 404 });
        await expect(service.update(id, { id })).rejects.toMatchObject({ status: 400 });
    });
});

describe("Produtos", () => {
    const valid = { name: "Camiseta", category_id: id, price: 59.9, stock: 3 };

    it("valida categorias e normaliza SKU e tamanho", async () => {
        const store = repository();
        const categories = { findById: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ active: false })
            .mockResolvedValue({ active: true }) };
        const service = new ProductService(store, categories);
        await expect(service.create(valid)).rejects.toMatchObject({ status: 400 });
        await expect(service.create(valid)).rejects.toMatchObject({ status: 422 });
        await service.create({ ...valid, sku: " cam-m ", size: "m", image_url: " " });
        expect(store.create).toHaveBeenCalledOnce();
        expect(store.create).toHaveBeenCalledWith({ ...valid, sku: "CAM-M", size: "M", image_url: null });
    });

    it.each([{ price: 0 }, { price: 1.234 }, { price: -1 }, { price: "59.90" }, { stock: -1 }, { stock: 1.5 },
        { stock: 2_147_483_648 }, { size: "XXXL" }, { brand: 9 }, { color: "x".repeat(31) }, { sku: "" }])(
        "rejeita o produto com %j", async (changes) => {
            const store = repository();
            const categories = { findById: vi.fn() };
            const service = new ProductService(store, categories);
            await expect(service.create({ ...valid, ...changes })).rejects.toMatchObject({ status: 400 });
            expect(store.create).not.toHaveBeenCalled();
        },
    );
});

describe("Clientes", () => {
    it("grava CPF como texto e e-mail em minúsculas", async () => {
        const store = repository();
        const service = new CustomerService(store);
        await service.create({ name: "Cliente Teste", email: " Teste@Example.com ", cpf: "00000000008" });
        expect(store.create).toHaveBeenCalledWith({ name: "Cliente Teste", email: "teste@example.com", cpf: "00000000008" });
        await expect(service.update(id, { cpf: 8, email: "inválido" })).rejects.toMatchObject({
            status: 400, errors: [expect.stringContaining("email"), expect.stringContaining("cpf")],
        });
    });
});

describe("Pedidos", () => {
    const order: OrderData = {
        id, customer_id: id, status: "pending", items: [], total: 0, payment_method: null, shipping_address: null,
        created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
    };
    const item = { product_id: productId, quantity: 2 };
    const input = { customer_id: id, items: [item] };

    it("exige cliente ativo e ignora preço e status enviados pelo cliente", async () => {
        const store = repository();
        const customers = { findById: vi.fn().mockResolvedValueOnce({ active: false }).mockResolvedValue({ active: true }) };
        const service = new OrderService(store, customers);
        await expect(service.create(input)).rejects.toMatchObject({ status: 422 });
        await service.create({ ...input, items: [{ ...item, unit_price: 0 }], total: 0, status: "paid" });
        expect(store.create).toHaveBeenCalledOnce();
        expect(store.create).toHaveBeenCalledWith(input);
    });

    it.each([
        { entries: [] }, { entries: [null] }, { entries: [{ ...item, quantity: 11 }] },
        { entries: [item, { ...item, product_id: productId.toUpperCase() }] },
    ])(
        "valida a lista de itens %j", async ({ entries }) => {
            const service = new OrderService(repository(), { findById: vi.fn() });
            await expect(service.create({ ...input, items: entries })).rejects.toMatchObject({ status: 400 });
        },
    );

    it("permite avançar pelo fluxo e bloqueia saltos, itens e pedidos finalizados", async () => {
        const store = repository();
        const service = new OrderService(store, { findById: vi.fn() });
        store.findById.mockResolvedValue(order);
        await service.update(id, { status: "paid", items: [item] });
        await expect(service.update(id, { status: "delivered" })).rejects.toMatchObject({ status: 422 });
        await expect(service.update(id, { status: "cancelled", items: [item] })).rejects.toMatchObject({ status: 422 });
        await expect(service.update(id, { status: "desconhecido" })).rejects.toMatchObject({ status: 400 });
        store.findById.mockResolvedValue({ ...order, status: "paid" });
        await expect(service.update(id, { items: [item] })).rejects.toMatchObject({ status: 422 });
        await expect(service.remove(id)).rejects.toMatchObject({ status: 422 });
        await service.update(id, { status: "shipped" });
        store.findById.mockResolvedValue({ ...order, status: "delivered" });
        await expect(service.update(id, { shipping_address: null })).rejects.toMatchObject({ status: 422 });
        store.findById.mockResolvedValue({ ...order, status: "cancelled" });
        await service.remove(id);
        expect(store.update).toHaveBeenCalledTimes(2);
        expect(store.remove).toHaveBeenCalledOnce();
    });

    it("converte regras, duplicação e restrições de FK enviadas pelo banco", () => {
        expect(translateError({ code: "PT422", message: "Estoque insuficiente." })?.toJSON())
            .toEqual({ message: "Estoque insuficiente." });
        expect(translateError({ code: "23503" })?.status).toBe(409);
        expect(translateError({ code: "23505" })?.status).toBe(409);
        expect(translateError({ code: "22003" })?.status).toBe(400);
        expect(translateError({ code: "PGRST116" })?.status).toBe(404);
        expect(translateError({ code: "desconhecido" })).toBeUndefined();
    });
});
