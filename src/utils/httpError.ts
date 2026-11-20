export class HttpError extends Error {
    constructor(readonly status: number, message: string, readonly errors?: string[]) {
        super(message);
    }

    toJSON() {
        return this.errors ? { message: this.message, errors: this.errors } : { message: this.message };
    }
}

export function translateError(error: unknown): HttpError | undefined {
    if (error instanceof HttpError) return error;
    if (error instanceof SyntaxError && "body" in error) {
        return new HttpError(400, "JSON inválido no corpo da requisição.");
    }

    if (typeof error !== "object" || error === null || !("code" in error)) return undefined;

    switch (error.code) {
        case "PT400":
        case "PT404":
        case "PT422":
            // Mensagens das regras definidas na função change_clothing_order.
            if ("message" in error && typeof error.message === "string") {
                return new HttpError(Number(error.code.slice(2)), error.message);
            }
            return undefined;
        case "PGRST116":
            return new HttpError(404, "Registro não encontrado.");
        case "23503":
            return new HttpError(409, "O registro está vinculado a outros dados.");
        case "23505":
            return new HttpError(409, "Já existe um registro com esse nome, SKU, e-mail ou CPF.");
        case "22001":
        case "22003":
        case "22P02":
        case "23502":
        case "23514":
            return new HttpError(400, "Dados inválidos para o banco de dados.");
        default:
            return undefined;
    }
}
