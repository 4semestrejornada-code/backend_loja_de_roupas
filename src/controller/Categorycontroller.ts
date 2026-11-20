import type { Request, Response } from "express";
import type { CategoryService } from "../services/CategoryService.js";
import { CrudController } from "./CrudController.js";

export class CategoryController extends CrudController {
    constructor(private readonly categories: CategoryService) {
        super(categories, "Categoria removida com sucesso.");
    }

    search = async (req: Request<{ keyword: string }>, res: Response) => {
        res.status(200).json(await this.categories.search(req.params.keyword));
    };
}
