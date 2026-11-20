import type { Request, Response } from "express";

interface Service {
    list(): Promise<unknown>;
    get(id: string): Promise<unknown>;
    create(input: unknown): Promise<unknown>;
    update(id: string, input: unknown): Promise<unknown>;
    remove(id: string): Promise<void>;
}

export class CrudController {
    constructor(private readonly service: Service, private readonly deletedMessage: string) {}

    getAll = async (_req: Request, res: Response) => {
        res.status(200).json(await this.service.list());
    };

    getById = async (req: Request<{ id: string }>, res: Response) => {
        res.status(200).json(await this.service.get(req.params.id));
    };

    create = async (req: Request, res: Response) => {
        res.status(201).json(await this.service.create(req.body));
    };

    update = async (req: Request<{ id: string }>, res: Response) => {
        res.status(200).json(await this.service.update(req.params.id, req.body));
    };

    remove = async (req: Request<{ id: string }>, res: Response) => {
        await this.service.remove(req.params.id);
        res.status(200).json({ message: this.deletedMessage });
    };
}
