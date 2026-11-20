import { sizes } from "../model/Product.js";
import { orderStatuses, paymentMethods } from "../model/Order.js";
import { MAX_INTEGER, MAX_PRICE } from "../utils/validation.js";

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ "application/json": { schema } });
const response = (description: string, schema: object) => ({ description, content: json(schema) });
const uuid = { type: "string", format: "uuid" };
const timestamp = { type: "string", format: "date-time" };
const message = { type: "object", properties: { message: { type: "string" } } };
const id = { name: "id", in: "path", required: true, schema: uuid };
const password = [{ CatalogPassword: [] }];
const problem = (description: string) => response(description, ref("Error"));
const validation = problem("Entrada inválida.");
const missing = problem("Registro não encontrado.");
const conflict = problem("Registro duplicado ou vinculado.");
const denied = problem("Operação bloqueada por uma regra de negócio.");
const unavailable = problem("Supabase ou senha de acesso indisponível.");
const unauthorized = problem("Senha de acesso ausente ou incorreta.");
const serverError = problem("Erro no servidor.");

function crud(tag: string, schema: string, isPrivate: boolean, example: object) {
    const base = { tags: [tag] };
    const read = { ...base, ...(isPrivate ? { security: password } : {}) };
    const write = { ...base, security: password };
    const readErrors = { ...(isPrivate ? { 401: unauthorized } : {}), 500: serverError, 503: unavailable };
    const writeErrors = { 400: validation, 401: unauthorized, 409: conflict, 422: denied, 500: serverError, 503: unavailable };

    return {
        collection: {
            get: { ...read, summary: `Listar ${tag.toLowerCase()}`, responses: {
                200: response("Registros encontrados.", { type: "array", items: ref(schema) }), ...readErrors,
            } },
            post: { ...write, summary: "Cadastrar um registro", requestBody: {
                required: true, content: { "application/json": { schema: ref(`${schema}Input`), example } },
            }, responses: { 201: response("Criado.", ref(schema)), ...writeErrors } },
        },
        record: {
            parameters: [id],
            get: { ...read, summary: "Consultar por UUID", responses: {
                200: response("Registro encontrado.", ref(schema)), 400: validation, 404: missing, ...readErrors,
            } },
            put: { ...write, summary: "Atualizar os campos enviados", requestBody: {
                required: true, content: json(ref(`${schema}Changes`)),
            }, responses: { 200: response("Atualizado.", ref(schema)), 404: missing, ...writeErrors } },
            delete: { ...write, summary: "Excluir um registro", responses: {
                200: response("Excluído.", message), 404: missing, ...writeErrors,
            } },
        },
    };
}

const category = crud("Categorias", "Category", false, { name: "Camisetas", display_order: 1 });
const product = crud("Produtos", "Product", false, {
    category_id: "e0110000-0000-4000-8000-000000000001",
    name: "Camiseta Básica", sku: "CAM-BAS-PRT-M", price: 59.9, size: "M", color: "Preto", stock: 20,
});
const customer = crud("Clientes", "Customer", true, { name: "Cliente Exemplo", email: "cliente@example.com", cpf: "00000000000" });
const order = crud("Pedidos", "Order", true, {
    customer_id: "11111111-1111-4111-8111-111111111111", payment_method: "pix",
    items: [{ product_id: "e0120000-0000-4000-8000-000000000001", quantity: 2 }],
});

const optionalString = (maxLength?: number) => ({ type: "string", nullable: true, ...(maxLength ? { maxLength } : {}) });
const active = { type: "boolean", default: true };
const categoryFields = {
    name: { type: "string", maxLength: 100 }, description: optionalString(), icon: optionalString(),
    display_order: { type: "integer", minimum: 0, maximum: MAX_INTEGER, default: 0 }, active,
};
const productFields = {
    category_id: uuid, name: { type: "string", maxLength: 150 }, description: optionalString(),
    price: { type: "number", minimum: 0.01, maximum: MAX_PRICE, multipleOf: 0.01 },
    image_url: optionalString(), available: active, active,
    sku: { type: "string", maxLength: 40, description: "Gerado automaticamente se omitido." },
    brand: optionalString(60), size: { type: "string", enum: [...sizes, null], nullable: true }, color: optionalString(30),
    stock: { type: "integer", minimum: 0, maximum: MAX_INTEGER, default: 0 },
};
const customerFields = {
    name: { type: "string", maxLength: 100 }, email: { type: "string", format: "email", maxLength: 150 },
    cpf: { type: "string", pattern: "^[0-9]{11}$" }, phone: optionalString(20), active,
};
const itemInput = {
    product_id: uuid,
    quantity: { type: "integer", minimum: 1, maximum: 10 },
};
const status = { type: "string", enum: orderStatuses };
const orderFields = {
    payment_method: { type: "string", enum: [...paymentMethods, null], nullable: true },
    shipping_address: optionalString(255),
    items: { type: "array", minItems: 1, maxItems: 100, items: ref("OrderItemInput") },
};

const schema = (properties: object, required?: string[]) => ({ type: "object", properties, ...(required ? { required } : {}) });
const changes = (properties: object) => ({ ...schema(properties), minProperties: 1 });
const record = (properties: object) => schema({ id: uuid, ...properties, created_at: timestamp });

export const openApi = {
    openapi: "3.0.3",
    info: { title: "Clothing Store System - API", version: "1.0.0", description: "Catálogo, clientes, pedidos e estoque de uma loja de roupas." },
    servers: [{ url: "/" }],
    paths: {
        "/categories": category.collection, "/categories/{id}": category.record,
        "/categories/search/{keyword}": { get: {
            tags: ["Categorias"], summary: "Pesquisar categorias por nome ou descrição",
            parameters: [{ name: "keyword", in: "path", required: true, schema: { type: "string" } }],
            responses: { 200: response("Categorias encontradas.", { type: "array", items: ref("Category") }),
                400: validation, 500: serverError, 503: unavailable },
        } },
        "/products": product.collection, "/products/{id}": product.record,
        "/customers": customer.collection, "/customers/{id}": customer.record,
        "/orders": order.collection, "/orders/{id}": order.record,
    },
    components: {
        securitySchemes: { CatalogPassword: { type: "apiKey", name: "X-Catalog-Password", in: "header",
            description: "Use a senha de acesso codificada com encodeURIComponent. Escritas no catálogo somente exigem a senha quando configurada ou em Vercel." } },
        schemas: {
            Error: schema({ ...message.properties, errors: { type: "array", items: { type: "string" } } }, ["message"]),
            Category: record(categoryFields), CategoryInput: schema(categoryFields, ["name"]), CategoryChanges: changes(categoryFields),
            Product: record({ ...productFields, price: { type: "number", minimum: 0 }, title: optionalString() }),
            ProductInput: schema(productFields, ["category_id", "name", "price"]), ProductChanges: changes(productFields),
            Customer: record(customerFields), CustomerInput: schema(customerFields, ["name", "email", "cpf"]), CustomerChanges: changes(customerFields),
            OrderItemInput: schema(itemInput, ["product_id", "quantity"]),
            OrderItem: schema({ id: uuid, ...itemInput, unit_price: { type: "number", minimum: 0.01 } }),
            OrderInput: schema({ customer_id: uuid, ...orderFields }, ["customer_id", "items"]),
            OrderChanges: changes({ ...orderFields, status }),
            Order: record({ ...orderFields, customer_id: uuid, status, total: { type: "number", minimum: 0 },
                updated_at: timestamp, items: { type: "array", items: ref("OrderItem") } }),
        },
    },
};

export const swaggerPage = `<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Clothing Store System | Swagger</title>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css">
</head>
<body>
    <div id="swagger-ui"></div>
    <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>SwaggerUIBundle({ url: "/api-docs.json", dom_id: "#swagger-ui" });</script>
</body>
</html>`;
