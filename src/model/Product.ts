import { boolean, catalogText, integer, MAX_INTEGER, option, optionalText, parseFields, price, text, uuid } from "../utils/validation.js";

export interface ProductFields {
    category_id: string;
    name: string;
    description: string | null;
    price: number;
    image_url: string | null;
    available: boolean;
    active: boolean;
    sku: string;
    brand: string | null;
    size: string | null;
    color: string | null;
    stock: number;
}

export interface Product extends ProductFields {
    id: string;
    title: string | null;
    created_at: string;
}

export const sizes = ["PP", "P", "M", "G", "GG", "XG", ...Array.from({ length: 15 }, (_, i) => String(34 + i))];

const fields = {
    category_id: uuid,
    name: text(150),
    description: catalogText,
    price,
    image_url: optionalText(),
    available: boolean,
    active: boolean,
    sku: (value: unknown, key: string) => text(40)(value, key).toUpperCase(),
    brand: optionalText(60),
    size: (value: unknown, key: string) => {
        const size = optionalText(5)(value, key)?.toUpperCase();
        return size ? option(sizes)(size, key) : null;
    },
    color: optionalText(30),
    stock: integer(0, MAX_INTEGER),
};

export function newProduct(input: unknown) {
    return parseFields<ProductFields, "category_id" | "name" | "price">(input, fields, ["category_id", "name", "price"]);
}

export function productChanges(input: unknown) {
    return parseFields<ProductFields>(input, fields);
}
