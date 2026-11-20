import { HttpError } from "./httpError.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_INTEGER = 2_147_483_647;
export const MAX_PRICE = 99_999_999.99;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function uuid(value: unknown, field = "id"): string {
    if (typeof value !== "string" || !UUID.test(value)) {
        throw new HttpError(400, `O campo '${field}' deve ser um UUID válido.`);
    }
    return value.toLowerCase();
}

function invalid(field: string, rule: string): never {
    throw new HttpError(400, `O campo '${field}' ${rule}.`);
}

type Parser<T> = (value: unknown, field: string) => T;

export function text(max: number): Parser<string> {
    return (value, field) => {
        if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
            return invalid(field, `deve ser um texto de 1 a ${max} caracteres`);
        }
        return value.trim();
    };
}

export function optionalText(max = Infinity): Parser<string | null> {
    return (value, field) => {
        if (value === null || (typeof value === "string" && !value.trim())) return null;
        return text(max)(value, field);
    };
}

export const catalogText: Parser<string | null> = (value, field) => {
    if (value === null || typeof value === "string") return value;
    return invalid(field, "deve ser um texto");
};

export const boolean: Parser<boolean> = (value, field) => {
    if (typeof value !== "boolean") return invalid(field, "deve ser true ou false");
    return value;
};

export function integer(min: number, max: number): Parser<number> {
    return (value, field) => {
        if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
            return invalid(field, `deve ser um inteiro entre ${min} e ${max}`);
        }
        return value;
    };
}

export const price: Parser<number> = (value, field) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0.01 || value > MAX_PRICE ||
        Number(value.toFixed(2)) !== value) {
        return invalid(field, "deve ser positivo e ter até duas casas decimais");
    }
    return value;
};

export function option<const T extends string>(values: readonly T[]): Parser<T> {
    return (value, field) => {
        const match = values.find((item) => item === value);
        if (match === undefined) return invalid(field, `deve ser um de ${values.join(", ")}`);
        return match;
    };
}

type RequiredFields<T, K extends keyof T> = Pick<T, K> & Partial<T>;

export function parseFields<T extends object, K extends keyof T = never>(
    input: unknown,
    parsers: { [P in keyof T]-?: Parser<T[P]> },
    required: readonly K[] = [],
): RequiredFields<T, K> {
    if (!isPlainObject(input)) throw new HttpError(400, "O corpo da requisição deve ser um objeto JSON.");

    const result: Partial<T> = {};
    const errors: string[] = [];
    const requiredKeys = new Set<keyof T>(required);

    for (const key of Object.keys(parsers) as Array<Extract<keyof T, string>>) {
        if (!Object.hasOwn(input, key) && !requiredKeys.has(key)) continue;

        try {
            result[key] = parsers[key](input[key], key);
        } catch (error) {
            if (!(error instanceof HttpError)) throw error;
            errors.push(error.message);
        }
    }

    if (errors.length) throw new HttpError(400, "Dados inválidos.", errors);
    if (!Object.keys(result).length) {
        throw new HttpError(400, "Dados inválidos.", ["Informe ao menos um campo para atualizar."]);
    }
    return result as RequiredFields<T, K>;
}
