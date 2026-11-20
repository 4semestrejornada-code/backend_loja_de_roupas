import type { CatalogRepository } from "../repositories/CatalogRepository.js";
import { HttpError } from "../utils/httpError.js";
import { uuid } from "../utils/validation.js";

type Storage<Row, Fields extends object> = Pick<CatalogRepository<Row, Fields>,
    "findAll" | "findById" | "create" | "update" | "remove">;

export class CatalogService<Row, Fields extends object> {
    constructor(
        protected readonly repository: Storage<Row, Fields>,
        private readonly parseNew: (input: unknown) => Partial<Fields>,
        private readonly parseChanges: (input: unknown) => Partial<Fields>,
        private readonly notFound: string,
    ) {}

    list() {
        return this.repository.findAll();
    }

    async get(id: string) {
        const record = await this.repository.findById(uuid(id));
        if (!record) throw new HttpError(404, this.notFound);
        return record;
    }

    async create(input: unknown) {
        const fields = this.parseNew(input);
        await this.checkRelations(fields);
        return this.repository.create(fields);
    }

    async update(id: string, input: unknown) {
        const recordId = uuid(id);
        const fields = this.parseChanges(input);
        await this.checkRelations(fields);
        const record = await this.repository.update(recordId, fields);
        if (!record) throw new HttpError(404, this.notFound);
        return record;
    }

    async remove(id: string) {
        const removed = await this.repository.remove(uuid(id));
        if (!removed) throw new HttpError(404, this.notFound);
    }

    protected async checkRelations(_fields: Partial<Fields>): Promise<void> {}
}
