import { HttpError } from "../utils/httpError.js";
import { boolean, optionalText, parseFields, text } from "../utils/validation.js";

export interface CustomerFields {
    name: string;
    email: string;
    cpf: string;
    phone: string | null;
    active: boolean;
}

export interface Customer extends CustomerFields {
    id: string;
    created_at: string;
}

const fields = {
    name: text(100),
    email: (value: unknown, key: string) => {
        const email = text(150)(value, key).toLowerCase();
        if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) {
            throw new HttpError(400, "O campo 'email' deve ser um e-mail válido.");
        }
        return email;
    },
    cpf: (value: unknown) => {
        if (typeof value !== "string" || !/^\d{11}$/.test(value)) {
            throw new HttpError(400, "O campo 'cpf' deve ter 11 dígitos.");
        }
        return value;
    },
    phone: optionalText(20),
    active: boolean,
};

export function newCustomer(input: unknown) {
    return parseFields<CustomerFields, "name" | "cpf" | "email">(input, fields, ["name", "cpf", "email"]);
}

export function customerChanges(input: unknown) {
    return parseFields<CustomerFields>(input, fields);
}
