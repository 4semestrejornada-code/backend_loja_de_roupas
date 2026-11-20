import { Router } from "express";
import type { CategoryController } from "../controller/Categorycontroller.js";
import { crudRoutes } from "./crudRoutes.js";

export function categoryRoutes(controller: CategoryController) {
    const router = Router();
    router.get("/search/:keyword", controller.search);
    router.use(crudRoutes(controller));
    return router;
}
