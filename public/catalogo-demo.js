const clothingDemo = (() => {
  const storageKey = 'loja-de-roupas-demo-v1';
  const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=160&q=75`;
  const seed = {
    categories: [
      { id: 'camisetas', name: 'Camisetas', description: 'Modelos básicos e estampados.', icon: '👕', display_order: 1, active: true },
      { id: 'calcas', name: 'Calças', description: 'Jeans e sarja para o dia a dia.', icon: '👖', display_order: 2, active: true },
      { id: 'moletons', name: 'Moletons', description: 'Peças confortáveis para dias frios.', icon: '🧥', display_order: 3, active: true },
      { id: 'jaquetas', name: 'Jaquetas', description: 'Jaquetas para usar em camadas.', icon: '🧥', display_order: 4, active: true },
    ],
    products: [
      { id: 'calca-jeans', category_id: 'calcas', name: 'Calça Jeans Reta', description: 'Denim azul com corte reto', price: 149.90, sku: 'CAL-JNS-AZU-40', size: '40', color: 'Azul', stock: 12, available: true, active: true, image_url: photo('1542272604-787c3835535d') },
      { id: 'camiseta-branca', category_id: 'camisetas', name: 'Camiseta Básica Branca', description: 'Algodão com gola redonda', price: 59.90, sku: 'CAM-BAS-BRA-M', size: 'M', color: 'Branco', stock: 20, available: true, active: true, image_url: photo('1521572163474-6864f9cf17ab') },
      { id: 'jaqueta-jeans', category_id: 'jaquetas', name: 'Jaqueta Jeans Clássica', description: 'Fechamento em botões de metal', price: 219.90, sku: 'JAQ-JNS-AZU-M', size: 'M', color: 'Azul', stock: 5, available: false, active: true, image_url: photo('1543076447-215ad9ba6923') },
      { id: 'moletom', category_id: 'moletons', name: 'Moletom com Capuz', description: 'Modelagem ampla e forro felpudo', price: 129.90, sku: 'MOL-CAP-CIN-G', size: 'G', color: 'Cinza', stock: 10, available: true, active: true, image_url: photo('1556821840-3a63f95609a7') },
    ],
  };

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved?.categories) && Array.isArray(saved.products)) return saved;
    } catch {
      // Alguns navegadores restringem armazenamento para arquivos locais.
    }
    return structuredClone(seed);
  }

  return function createDemo() {
    let data = load();

    return async function request(path, method, payload) {
      const [, resource, id] = path.split('/');
      const records = data[resource];
      if (method === 'GET') {
        const compare = resource === 'categories'
          ? (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name, 'pt-BR')
          : (a, b) => a.name.localeCompare(b.name, 'pt-BR');
        return [...records].sort(compare);
      }

      const next = structuredClone(data);
      const index = next[resource].findIndex((record) => record.id === id);
      if (method !== 'POST' && index === -1) throw new Error('Registro não encontrado.');

      if (method === 'DELETE') {
        if (resource === 'categories' && data.products.some((product) => product.category_id === id)) {
          throw new Error('Não é possível excluir: existem produtos vinculados a esta categoria.');
        }
        next[resource].splice(index, 1);
      } else if (method === 'PUT') {
        next[resource][index] = { ...next[resource][index], ...payload };
      } else {
        next[resource].push({ ...payload, id: crypto.randomUUID() });
      }

      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // A demonstração continua em memória quando o armazenamento é indisponível.
      }
      data = next;
    };
  };
})();
