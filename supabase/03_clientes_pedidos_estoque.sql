begin;

alter table public.products
    add column if not exists sku text,
    add column if not exists brand text,
    add column if not exists size text,
    add column if not exists color text,
    add column if not exists stock integer not null default 0 check (stock >= 0);

update public.products set sku = upper(id::text) where sku is null;

alter table public.products
    alter column sku set default upper(gen_random_uuid()::text),
    alter column sku set not null;

create unique index if not exists products_sku_unique on public.products (upper(sku));
create unique index if not exists categories_name_unique on public.categories (lower(btrim(name)));

create table if not exists public.customers (
    id uuid primary key default gen_random_uuid(),
    name varchar(100) not null,
    email varchar(150) not null,
    cpf varchar(11) not null unique check (cpf ~ '^[0-9]{11}$'),
    phone varchar(20),
    active boolean not null default true,
    created_at timestamptz not null default now()
);

create unique index if not exists customers_email_unique on public.customers (lower(email));

create table if not exists public.orders (
    id uuid primary key default gen_random_uuid(),
    customer_id uuid not null references public.customers (id) on delete restrict,
    status text not null default 'pending'
        check (status in ('pending', 'paid', 'shipped', 'delivered', 'cancelled')),
    payment_method text check (payment_method in ('pix', 'credit_card', 'debit_card', 'boleto')),
    shipping_address varchar(255),
    total numeric(14, 2) not null default 0 check (total >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
    id uuid primary key default gen_random_uuid(),
    order_id uuid not null references public.orders (id) on delete cascade,
    product_id uuid not null references public.products (id) on delete restrict,
    quantity integer not null check (quantity between 1 and 10),
    unit_price numeric(10, 2) not null check (unit_price > 0),
    unique (order_id, product_id)
);

create index if not exists orders_customer_idx on public.orders (customer_id);
create index if not exists order_items_product_idx on public.order_items (product_id);

alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.customers, public.orders, public.order_items from public, anon, authenticated;
grant select, insert, update, delete on public.customers, public.orders, public.order_items to service_role;

-- A ordem e as reservas são gravadas na mesma transação. Os locks dos produtos
-- seguem a ordem dos UUIDs para evitar que pedidos concorrentes reservem o mesmo saldo.
create or replace function public.change_clothing_order(p_action text, p_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    current_order public.orders%rowtype;
    next_status text;
    customer_active boolean;
    requested_items jsonb;
    release_stock boolean;
    item record;
    next_quantity integer;
    previous_quantity integer;
    next_stock bigint;
    unit_price numeric(10, 2);
    order_total numeric(14, 2) := 0;
    result_items jsonb;
begin
    if p_action = 'create' then
        select active into customer_active
        from public.customers where id = (p_data->>'customer_id')::uuid for share;

        if customer_active is distinct from true then
            raise exception using errcode = 'PT422', message = 'Informe um cliente ativo para o pedido.';
        end if;

        insert into public.orders (customer_id)
        values ((p_data->>'customer_id')::uuid) returning * into current_order;
    elsif p_action in ('update', 'delete') then
        select * into current_order from public.orders where id = p_id for update;
        if not found then
            raise exception using errcode = 'PT404', message = 'Pedido não encontrado.';
        end if;
    else
        raise exception using errcode = 'PT400', message = 'Operação de pedido inválida.';
    end if;

    next_status := coalesce(p_data->>'status', current_order.status);
    requested_items := p_data->'items';

    if p_action = 'delete' then
        if current_order.status not in ('pending', 'cancelled') then
            raise exception using errcode = 'PT422', message = 'Só é possível excluir pedidos pendentes ou cancelados.';
        end if;
    elsif p_action = 'update' then
        if current_order.status in ('delivered', 'cancelled') then
            raise exception using errcode = 'PT422', message = 'O pedido já está finalizado.';
        end if;
        if next_status <> current_order.status and not (
            (current_order.status = 'pending' and next_status in ('paid', 'cancelled')) or
            (current_order.status = 'paid' and next_status in ('shipped', 'cancelled')) or
            (current_order.status = 'shipped' and next_status = 'delivered')
        ) then
            raise exception using errcode = 'PT422', message = 'Transição de status inválida.';
        end if;
        if requested_items is not null and (current_order.status <> 'pending' or next_status = 'cancelled') then
            raise exception using errcode = 'PT422', message = 'Só é possível alterar itens de um pedido pendente sem cancelá-lo.';
        end if;
    end if;

    if p_action = 'create' or requested_items is not null then
        if jsonb_typeof(requested_items) is distinct from 'array' then
            raise exception using errcode = 'PT400', message = 'Informe ao menos um item.';
        end if;
        if jsonb_array_length(requested_items) not between 1 and 100 or exists (
            select 1 from jsonb_to_recordset(requested_items) as entry(product_id uuid, quantity integer)
            where product_id is null or quantity is null or quantity not between 1 and 10
        ) or exists (
            select 1 from jsonb_to_recordset(requested_items) as entry(product_id uuid, quantity integer)
            group by product_id having count(*) > 1
        ) then
            raise exception using errcode = 'PT400', message = 'Itens ou quantidades inválidos.';
        end if;

        if exists (
            select 1
            from jsonb_to_recordset(requested_items) as entry(product_id uuid, quantity integer)
            left join public.products p on p.id = entry.product_id
            where p.id is null
        ) then
            raise exception using errcode = 'PT422', message = 'Um dos produtos do pedido não existe.';
        end if;
    end if;

    release_stock := (p_action = 'delete' or next_status = 'cancelled') and current_order.status <> 'cancelled';

    if requested_items is not null or release_stock then
        for item in
            select p.*, original.id as item_id, original.quantity as old_quantity,
                   original.unit_price as old_price, requested.quantity as new_quantity
            from public.products p
            left join public.order_items original on original.product_id = p.id and original.order_id = current_order.id
            left join jsonb_to_recordset(coalesce(requested_items, '[]'::jsonb))
                as requested(product_id uuid, quantity integer) on requested.product_id = p.id
            where original.id is not null or requested.product_id is not null
            order by p.id
            for update of p
        loop
            previous_quantity := coalesce(item.old_quantity, 0);
            next_quantity := coalesce(item.new_quantity, 0);
            next_stock := item.stock::bigint + previous_quantity - next_quantity;

            if next_quantity > previous_quantity and (
                not item.active or not item.available or item.price <= 0 or not exists (
                    select 1 from public.categories c where c.id = item.category_id and c.active
                )
            ) then
                raise exception using errcode = 'PT422', message = 'Um dos produtos está indisponível para venda.';
            end if;
            if next_stock < 0 then
                raise exception using errcode = 'PT422', message = 'Estoque insuficiente para o pedido.';
            elsif next_stock > 2147483647 then
                raise exception using errcode = 'PT422', message = 'A devolução ultrapassa o limite de estoque do produto.';
            end if;

            if previous_quantity <> next_quantity then
                update public.products set stock = next_stock::integer where id = item.id;
            end if;

            if requested_items is not null then
                if next_quantity = 0 then
                    delete from public.order_items where id = item.item_id;
                elsif item.item_id is null then
                    insert into public.order_items (order_id, product_id, quantity, unit_price)
                    values (current_order.id, item.id, next_quantity, item.price);
                elsif next_quantity <> previous_quantity then
                    update public.order_items set quantity = next_quantity where id = item.item_id;
                end if;
                unit_price := coalesce(item.old_price, item.price);
                order_total := order_total + next_quantity * unit_price;
            end if;
        end loop;

        if requested_items is not null and (
            select count(*) from public.order_items where order_id = current_order.id
        ) <> jsonb_array_length(requested_items) then
            raise exception using errcode = 'PT422', message = 'Um dos produtos do pedido não existe.';
        end if;
    end if;

    if p_action = 'delete' then
        delete from public.orders where id = current_order.id;
        return jsonb_build_object('id', current_order.id);
    end if;

    update public.orders
    set status = next_status,
        payment_method = case when p_data ? 'payment_method' then p_data->>'payment_method' else current_order.payment_method end,
        shipping_address = case when p_data ? 'shipping_address' then p_data->>'shipping_address' else current_order.shipping_address end,
        total = case when requested_items is not null then order_total else current_order.total end,
        updated_at = now()
    where id = current_order.id
    returning * into current_order;

    select coalesce(jsonb_agg(to_jsonb(oi) - 'order_id' order by oi.product_id), '[]'::jsonb)
    into result_items from public.order_items oi where oi.order_id = current_order.id;

    return to_jsonb(current_order) || jsonb_build_object('items', result_items);
end;
$$;

revoke all on function public.change_clothing_order(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.change_clothing_order(text, uuid, jsonb) to service_role;

commit;
