import { createHash, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { CategoryController } from "./controller/Categorycontroller.js";
import { ProductController } from "./controller/Productcontroller.js";
import { CustomerController } from "./controller/CustomerController.js";
import { OrderController } from "./controller/OrderController.js";
import { CategoryRepository } from "./repositories/CategoryRepository.js";
import { ProductRepository } from "./repositories/ProductRepository.js";
import { CustomerRepository } from "./repositories/CustomerRepository.js";
import { OrderRepository } from "./repositories/OrderRepository.js";
import { CategoryService } from "./services/CategoryService.js";
import { ProductService } from "./services/ProductService.js";
import { CustomerService } from "./services/CustomerService.js";
import { OrderService } from "./services/OrderService.js";
import { categoryRoutes } from "./routes/categoryRoutes.js";
import { productRoutes } from "./routes/productRoutes.js";
import { crudRoutes } from "./routes/crudRoutes.js";
import { openApi, swaggerPage } from "./docs/swagger.js";
import { translateError } from "./utils/httpError.js";

const app = express();
const categories = new CategoryRepository();
const customers = new CustomerRepository();

app.use(express.json());
app.use(express.static(fileURLToPath(new URL("../public/", import.meta.url)), { index: false }));

app.get("/", (req, res) => {
    res.vary("Accept");
    if (req.query.format !== "json" && req.accepts(["json", "html"]) === "html") {
        res.redirect("/catalogo.html");
        return;
    }

    res.status(200).json({ message: "Clothing Store System - API", version: "1.0.0" });
});

app.get("/api-docs.json", (_req, res) => res.json(openApi));
app.get("/api-docs", (_req, res) => res.type("html").send(swaggerPage));

function requireDatabase(_req: Request, res: Response, next: NextFunction) {
    res.set("Cache-Control", "no-store");
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
        res.status(503).json({ message: "O Supabase ainda não foi configurado para este catálogo." });
        return;
    }
    next();
}

function requirePassword(protectReads: boolean) {
    return (req: Request, res: Response, next: NextFunction) => {
        const password = process.env.CATALOG_WRITE_PASSWORD;
        const isRead = ["GET", "HEAD", "OPTIONS"].includes(req.method);
        if (!protectReads && (isRead || (!password && process.env.VERCEL !== "1"))) {
            next();
            return;
        }
        if (!password) {
            res.status(503).json({ message: "A senha de acesso ao catálogo ainda não foi configurada." });
            return;
        }

        const supplied = req.get("X-Catalog-Password") ?? "";
        const hash = (value: string) => createHash("sha256").update(value).digest();
        if (!timingSafeEqual(hash(supplied), hash(encodeURIComponent(password)))) {
            res.status(401).json({ message: "Senha de acesso incorreta ou ausente." });
            return;
        }
        next();
    };
}

app.use(["/categories", "/products", "/customers", "/orders"], requireDatabase);
app.use(["/categories", "/products"], requirePassword(false));
app.use(["/customers", "/orders"], requirePassword(true));

app.use("/categories", categoryRoutes(new CategoryController(new CategoryService(categories))));
app.use("/products", productRoutes(new ProductController(new ProductService(new ProductRepository(), categories))));
app.use("/customers", crudRoutes(new CustomerController(new CustomerService(customers))));
app.use("/orders", crudRoutes(new OrderController(new OrderService(new OrderRepository(), customers))));

app.use((_req, res) => {
    res.status(404).json({ message: "Rota não encontrada." });
});

app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
        next(error);
        return;
    }
    const problem = translateError(error);
    if (problem) {
        res.status(problem.status).json(problem.toJSON());
        return;
    }

    console.error("Erro inesperado na API.", error instanceof Error ? error.name : "Banco de dados");
    res.status(500).json({ message: "Erro interno do servidor." });
});

export default app;
