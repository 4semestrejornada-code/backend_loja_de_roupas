begin;

create table if not exists public.categories (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    description text,
    icon text,
    display_order integer not null default 0,
    active boolean not null default true,
    created_at timestamptz not null default now()
);

create table if not exists public.products (
    id uuid primary key default gen_random_uuid(),
    category_id uuid not null references public.categories (id)
        on update cascade on delete restrict,
    name text not null,
    title text,
    description text,
    price numeric(10, 2) not null check (price >= 0),
    image_url text,
    available boolean not null default true,
    active boolean not null default true,
    created_at timestamptz not null default now()
);

create index if not exists products_category_id_idx on public.products (category_id);

alter table public.categories enable row level security;
alter table public.products enable row level security;

revoke all on public.categories, public.products from anon, authenticated;
grant select, insert, update, delete on public.categories, public.products to service_role;

commit;
