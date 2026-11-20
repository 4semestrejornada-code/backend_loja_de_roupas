begin;

-- Preenche os dados de estoque dos quatro produtos do script de demonstração.
update public.products as product
set sku = example.sku, size = example.size, color = example.color, stock = example.stock
from (values
    ('e0120000-0000-4000-8000-000000000001'::uuid, 'CAM-BAS-BRA-M', 'M', 'Branco', 20),
    ('e0120000-0000-4000-8000-000000000002'::uuid, 'CAL-JNS-AZU-40', '40', 'Azul', 12),
    ('e0120000-0000-4000-8000-000000000003'::uuid, 'MOL-CAP-CIN-G', 'G', 'Cinza', 10),
    ('e0120000-0000-4000-8000-000000000004'::uuid, 'JAQ-JNS-AZU-M', 'M', 'Azul', 5)
) as example(id, sku, size, color, stock)
where product.id = example.id and product.sku = upper(product.id::text)
      and product.stock = 0 and product.size is null and product.color is null;

commit;
