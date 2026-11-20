import { Router } from "express";
import type { CrudController } from "../controller/CrudController.js";

export function crudRoutes(controller: CrudController) {
    const router = Router();
    router.get("/", controller.getAll);
    router.get("/:id", controller.getById);
    router.post("/", controller.create);
    router.put("/:id", controller.update);
    router.delete("/:id", controller.remove);
    return router;
}
