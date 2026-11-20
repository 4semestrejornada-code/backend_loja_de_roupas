begin;

insert into public.categories (id, name, description, icon, display_order) values
    ('e0110000-0000-4000-8000-000000000001', 'Camisetas', 'Modelos básicos e estampados.', '👕', 1),
    ('e0110000-0000-4000-8000-000000000002', 'Calças', 'Jeans e sarja para o dia a dia.', '👖', 2),
    ('e0110000-0000-4000-8000-000000000003', 'Moletons', 'Peças confortáveis para dias frios.', '🧥', 3),
    ('e0110000-0000-4000-8000-000000000004', 'Jaquetas', 'Jaquetas para usar em camadas.', '🧥', 4)
on conflict (id) do nothing;

insert into public.products (id, category_id, name, title, description, price, image_url, available) values
    ('e0120000-0000-4000-8000-000000000001', 'e0110000-0000-4000-8000-000000000001',
     'Camiseta Básica Branca', 'Camiseta Básica Branca', 'Algodão com gola redonda', 59.90,
     'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=160&q=75', true),
    ('e0120000-0000-4000-8000-000000000002', 'e0110000-0000-4000-8000-000000000002',
     'Calça Jeans Reta', 'Calça Jeans Reta', 'Denim azul com corte reto', 149.90,
     'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=160&q=75', true),
    ('e0120000-0000-4000-8000-000000000003', 'e0110000-0000-4000-8000-000000000003',
     'Moletom com Capuz', 'Moletom com Capuz', 'Modelagem ampla e forro felpado', 129.90,
     'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=160&q=75', true),
    ('e0120000-0000-4000-8000-000000000004', 'e0110000-0000-4000-8000-000000000004',
     'Jaqueta Jeans Clássica', 'Jaqueta Jeans Clássica', 'Fechamento em botões de metal', 219.90,
     'https://images.unsplash.com/photo-1543076447-215ad9ba6923?auto=format&fit=crop&w=160&q=75', false)
on conflict (id) do nothing;

commit;
