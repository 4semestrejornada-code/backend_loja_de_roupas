# Clothing Store System

API REST para gerenciar catálogo, estoque, clientes e pedidos de uma loja de roupas. Projeto da disciplina de Desenvolvimento Back-End, 4º período de Engenharia de Software do Campus SJP.

**Equipe** · Douglas Henrique Pereira Felix, Alisson de Oliveira da Silva e Felipe Teixeira.

## Como rodar

Use Node.js 24. Na pasta que contém o `package.json`, instale as dependências e copie o arquivo de configuração.

```powershell
npm ci
Copy-Item .env.example .env
```

| Variável | Valor esperado |
|---|---|
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_SECRET_KEY` | Chave secreta do Supabase, usada pelo servidor |
| `CATALOG_WRITE_PASSWORD` | Senha da API para clientes e pedidos e para edição do catálogo publicada na Vercel |
| `PORT` | Porta do servidor. Padrão `3000` |

Execute os scripts no SQL Editor do **projeto Supabase da loja de roupas**.

| Ordem | Arquivo | Finalidade |
|---|---|---|
| 1 | [01_tabelas.sql](supabase/01_tabelas.sql) | Cria categorias e produtos, com UUIDs, chave estrangeira e RLS |
| 2 | [02_dados_exemplo.sql](supabase/02_dados_exemplo.sql) | Opcional. Cadastra quatro peças para demonstração |
| 3 | [03_clientes_pedidos_estoque.sql](supabase/03_clientes_pedidos_estoque.sql) | Atualiza produtos, cria clientes, pedidos, itens e a função de movimentação de estoque |
| 4 | [04_estoque_exemplo.sql](supabase/04_estoque_exemplo.sql) | Opcional. Preenche os dados de estoque das peças de exemplo |

A migração `03` preserva os produtos já cadastrados e gera um SKU para cada um. Ela inicializa o estoque em zero. Se o banco já tiver categorias com o mesmo nome, confira os registros antes de aplicar a migração, pois o novo índice trata maiúsculas e minúsculas como equivalentes.

Inicie a API com `npm run dev`. Para executar a compilação, use `npm run build` seguido de `npm start`.

| Endereço | Conteúdo |
|---|---|
| [`http://localhost:3000`](http://localhost:3000) | Painel de produtos e categorias |
| [`http://localhost:3000/api-docs`](http://localhost:3000/api-docs) | Swagger interativo |
| [`http://localhost:3000/api-docs.json`](http://localhost:3000/api-docs.json) | Especificação OpenAPI |
| [`http://localhost:3000/catalogo.html?demo=1`](http://localhost:3000/catalogo.html?demo=1) | Dados de exemplo armazenados no navegador |

Para abrir a demonstração sem servidor, abra [public/catalogo.html](public/catalogo.html) diretamente no navegador.

## Banco e regras de negócio

| Entidade | Principais campos | Relação |
|---|---|---|
| `categories` | `name`, `description`, `display_order`, `active` | Uma categoria contém vários produtos |
| `products` | `category_id`, `sku`, `name`, `price`, `stock`, `size`, `color`, `brand` | Cada produto pertence a uma categoria |
| `customers` | `name`, `email`, `cpf`, `phone`, `active` | Um cliente pode fazer vários pedidos |
| `orders` | `customer_id`, `status`, `payment_method`, `shipping_address`, `total` | Cada pedido pertence a um cliente |
| `order_items` | `order_id`, `product_id`, `quantity`, `unit_price` | Cada item vincula um produto a um pedido |

- Nome da categoria, SKU, e-mail e CPF são únicos. O CPF é armazenado como texto com 11 dígitos. O SKU é gerado automaticamente quando omitido.
- Produtos usam preço positivo com até duas casas decimais e estoque inteiro a partir de zero. Para cadastrar ou mover peças, a categoria precisa estar ativa. Tamanhos aceitos incluem `PP`, `P`, `M`, `G`, `GG`, `XG` e numeração de 34 a 48.
- Pedidos exigem cliente ativo, produtos disponíveis e saldo de estoque. Cada pedido aceita até 100 produtos distintos, com até 10 unidades por produto.
- Criar o pedido reserva o estoque. Alterar os itens de um pedido pendente ajusta a diferença. Cancelar ou excluir um pedido pendente devolve a reserva. O preço unitário é registrado no item, o total é calculado no banco e todas as alterações de saldo ocorrem na mesma transação do pedido.
- O status começa em `pending` e avança para `paid`, `shipped` e `delivered`. O status `cancelled` pode partir de `pending` ou `paid`. Pedidos cancelados e entregues são finalizados. A exclusão fica disponível para pedidos pendentes e cancelados.
- Vínculos impedem excluir categorias com produtos, clientes com pedidos e produtos com itens de pedido. Excluir um pedido elegível também exclui seus itens.

## Endpoints

| Recurso | Listar | Consultar por UUID | Criar | Atualizar | Excluir |
|---|---|---|---|---|---|
| Categorias | `GET /categories` | `GET /categories/:id` | `POST /categories` | `PUT /categories/:id` | `DELETE /categories/:id` |
| Produtos | `GET /products` | `GET /products/:id` | `POST /products` | `PUT /products/:id` | `DELETE /products/:id` |
| Clientes | `GET /customers` | `GET /customers/:id` | `POST /customers` | `PUT /customers/:id` | `DELETE /customers/:id` |
| Pedidos | `GET /orders` | `GET /orders/:id` | `POST /orders` | `PUT /orders/:id` | `DELETE /orders/:id` |

`GET /categories/search/:keyword` pesquisa no nome ou na descrição. O `PUT` atualiza os campos enviados. Os itens são gerenciados pelo corpo do pedido.

Consultas de clientes e pedidos, além das alterações nesses recursos, exigem o cabeçalho `X-Catalog-Password` com a senha codificada por `encodeURIComponent`. O mesmo cabeçalho autoriza gravações no catálogo quando a senha está configurada. No Swagger, use **Authorize** para informar o valor codificado.

| HTTP | Situação |
|---|---|
| `200` | Consulta, alteração ou exclusão concluída |
| `201` | Registro criado |
| `400` | Identificador, JSON ou campo inválido |
| `401` | Senha ausente ou incorreta |
| `404` | Registro ou rota ausente |
| `409` | Registro duplicado ou vinculado |
| `422` | Operação bloqueada por estoque, disponibilidade ou status |
| `503` | Configuração de banco ou senha ausente |

### Exemplos JSON

**`POST /categories`**

```json
{ "name": "Acessórios", "display_order": 5 }
```

**`POST /products`**

```json
{
  "category_id": "e0110000-0000-4000-8000-000000000001",
  "name": "Camiseta Básica",
  "sku": "CAM-BAS-PRT-M",
  "price": 59.90,
  "size": "M",
  "color": "Preto",
  "stock": 20
}
```

**`POST /customers`**

```json
{ "name": "Cliente Exemplo", "email": "cliente@example.com", "cpf": "00000000000" }
```

**`POST /orders`**

```json
{
  "customer_id": "11111111-1111-4111-8111-111111111111",
  "payment_method": "pix",
  "items": [
    { "product_id": "e0120000-0000-4000-8000-000000000001", "quantity": 2 }
  ]
}
```

Use os UUIDs retornados nos cadastros correspondentes. Com o preço unitário de R$ 59,90, o pedido retorna `status: "pending"` e `total: 119.80`.

Para demonstrar a sequência completa pelo Postman, importe [Clothing Store System - API.postman_collection.json](<Clothing Store System - API.postman_collection.json>), preencha `baseUrl` e `catalogPassword` nas variáveis da coleção e execute as pastas 0 a 5 na ordem. A sequência cria os registros, cancela o pedido e apaga os registros criados.

## Arquitetura e tecnologias

- **Node.js 24, TypeScript 5.9 e Express 5** na API. **Supabase/PostgreSQL** na persistência.
- **`src/routes/` e `src/controller/`** registram URLs, recebem requisições e devolvem respostas HTTP.
- **`src/services/` e `src/model/`** validam entrada, verificam vínculos e aplicam regras de negócio.
- **`src/repositories/`** encapsula o acesso ao Supabase e chama a função SQL de pedidos. Os services recebem os repositórios no construtor para permitir testes isolados.
- **`src/docs/` e `public/`** servem a especificação OpenAPI e o painel HTML, CSS e JavaScript.
- **GitHub Actions** instala as dependências, compila e executa os testes com cobertura em pushes e pull requests.

## Testes

```bash
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:coverage
```

Os testes unitários exercitam os services com mocks dos repositórios. Os testes de integração local usam Supertest no Express e respostas PostgREST simuladas. O Vitest aplica mínimo de 60% em instruções, branches, funções e linhas. O relatório HTML é gerado em `coverage/index.html`.

| Métrica | Cobertura local |
|---|---:|
| Instruções | 95,69% |
| Ramificações | 88,32% |
| Funções | 99,05% |
| Linhas | 98,13% |

Os 25 testes locais passaram.

Para validar persistência, cancelamento, concorrência e estoque com o Supabase real, aplique as migrações `01` e `03` a um projeto de testes, copie `.env.test.example` para `.env.test`, preencha as duas variáveis e rode `npm run test:supabase`. A suíte usa identificadores próprios e limpa os registros que cria.

## Publicação

No Vercel, aponte a raiz para a pasta com o `package.json`, use Node.js 24 e configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `CATALOG_WRITE_PASSWORD` nas variáveis do projeto. O Express é exportado por `src/app.ts`. Com o deploy ativo, abra `/api-docs` para verificar os endpoints.
