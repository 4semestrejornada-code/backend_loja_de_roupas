import { boolean, catalogText, integer, MAX_INTEGER, parseFields, text } from "../utils/validation.js";

export interface CategoryFields {
    name: string;
    description: string | null;
    icon: string | null;
    display_order: number;
    active: boolean;
}

export interface Category extends CategoryFields {
    id: string;
    created_at: string;
}

const fields = {
    name: text(100),
    description: catalogText,
    icon: catalogText,
    display_order: integer(0, MAX_INTEGER),
    active: boolean,
};

export function newCategory(input: unknown) {
    return parseFields<CategoryFields, "name">(input, fields, ["name"]);
}

export function categoryChanges(input: unknown) {
    return parseFields<CategoryFields>(input, fields);
}
