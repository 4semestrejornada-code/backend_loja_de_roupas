import { createHash, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import categoryRoutes from "./routes/categoryRoutes.js";
import productRoutes from "./routes/productRoutes.js";

const app = express();

app.use(express.json());
app.use(express.static(fileURLToPath(new URL("../public/", import.meta.url)), { index: false }));

// =====================
// Root
// =====================
app.get("/", (req, res) => {
    res.vary("Accept");
    if (req.query.format !== "json" && req.accepts(["json", "html"]) === "html") {
        res.redirect("/catalogo.html");
        return;
    }

    res.status(200).json({
        message: "Clothing Store System - API",
        version: "1.0.0",
    });
});

app.use(["/categories", "/products"], (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
        res.status(503).json({ message: "O Supabase ainda não foi configurado para este catálogo." });
        return;
    }

    const password = process.env.CATALOG_WRITE_PASSWORD;
    const isRead = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
    if (isRead || (!password && process.env.VERCEL !== "1")) {
        next();
        return;
    }
    if (!password) {
        res.status(503).json({ message: "A senha de edição ainda não foi configurada nesta publicação." });
        return;
    }

    const supplied = req.get("X-Catalog-Password") ?? "";
    const hash = (value: string) => createHash("sha256").update(value).digest();
    if (!timingSafeEqual(hash(supplied), hash(encodeURIComponent(password)))) {
        res.status(401).json({ message: "Senha de edição incorreta ou ausente." });
        return;
    }
    next();
});

// =====================
// Categories
// =====================
app.use("/categories", categoryRoutes);

// =====================
// Products
// =====================
app.use("/products", productRoutes);

// =====================
// Rota não encontrada
// =====================
app.use((req, res) => {
    res.status(404).json({
        message: "Rota não encontrada.",
    });
});

// =====================
// Tratamento de erros gerais (ex.: JSON mal formatado)
// =====================
app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
    if (error instanceof SyntaxError && "body" in error) {
        res.status(400).json({ message: "JSON inválido no corpo da requisição." });
        return;
    }

    console.error("Erro inesperado:", error);

    res.status(500).json({ message: "Erro interno do servidor." });
});

export default app;
