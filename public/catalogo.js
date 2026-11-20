(() => {
  const byId = (id) => document.getElementById(id);
  const demo = location.protocol === 'file:' || new URLSearchParams(location.search).get('demo') === '1';
  const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const state = { section: 'products', categories: [], products: [], ready: false };
  const sections = {
    products: { title: 'Produtos', noun: 'produto', newLabel: 'Novo produto', columns: ['Produto', 'Categoria', 'Preço', 'Estoque', 'Situação', 'Ações'] },
    categories: { title: 'Categorias', noun: 'categoria', newLabel: 'Nova categoria', columns: ['Categoria', 'Ordem', 'Produtos', 'Situação', 'Ações'] },
  };
  const search = byId('search');
  const categoryFilter = byId('category-filter');
  const editor = byId('editor');
  const editForm = byId('edit-form');
  const sizes = ['PP', 'P', 'M', 'G', 'GG', 'XG', ...Array.from({ length: 15 }, (_, i) => String(34 + i))];
  editForm.elements.size.append(...sizes.map((size) => new Option(size, size)));
  const deletion = byId('deletion');
  const deleteForm = byId('delete-form');
  const authorization = byId('authorization');
  const authorizationForm = byId('authorization-form');
  let editTarget;
  let deleteTarget;
  let editPassword;
  let toastTimer;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function icon(name) {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    const use = document.createElementNS(namespace, 'use');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('icon');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
  }

  function showNotice(message, error = false) {
    byId('notice').hidden = !message;
    byId('notice').dataset.error = String(error);
    byId('notice-text').textContent = message;
    byId('retry-button').hidden = !error;
    byId('demo-link').hidden = !error || demo;
  }

  function showToast(message) {
    const toast = byId('toast');
    clearTimeout(toastTimer);
    toast.hidden = false;
    toast.textContent = message;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
  }

  function setConnection(label, status) {
    byId('connection').textContent = label;
    byId('connection').dataset.state = status;
  }

  function askPassword() {
    return new Promise((resolve) => {
      authorizationForm.reset();
      authorization.returnValue = '';
      authorization.addEventListener('close', () => {
        const value = authorization.returnValue === 'submit' ? authorizationForm.elements.password.value : '';
        authorizationForm.reset();
        resolve(value);
      }, { once: true });
      authorization.showModal();
    });
  }

  async function apiRequest(path, method, payload) {
    function send(password) {
      const headers = { Accept: 'application/json' };
      if (payload) headers['Content-Type'] = 'application/json';
      if (password) headers['X-Catalog-Password'] = encodeURIComponent(password);
      return fetch(path, { method, headers, body: payload ? JSON.stringify(payload) : undefined, cache: 'no-store' });
    }

    let response = await send(method === 'GET' ? undefined : editPassword);
    if (response.status === 401 && method !== 'GET') {
      editPassword = undefined;
      const password = await askPassword();
      if (!password) throw new Error('Edição cancelada.');
      response = await send(password);
      if (response.status !== 401) editPassword = password;
    }

    const result = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(result?.errors?.join(' ') || result?.message || `A API retornou o erro ${response.status}.`);
    }
    if (!result) throw new Error('A API retornou uma resposta inválida.');
    return result;
  }

  const request = demo ? clothingDemo() : apiRequest;

  function updateCategoryOptions(select, firstLabel, selected) {
    const options = state.categories.map((category) => new Option(category.name, category.id));
    select.replaceChildren(new Option(firstLabel, ''), ...options);
    select.value = options.some((option) => option.value === selected) ? selected : '';
  }

  async function loadCatalog() {
    try {
      const [categories, products] = await Promise.all([request('/categories', 'GET'), request('/products', 'GET')]);
      if (!Array.isArray(categories) || !Array.isArray(products)) throw new Error('A API retornou um catálogo inválido.');
      state.categories = categories;
      state.products = products;
      state.ready = true;
      updateCategoryOptions(categoryFilter, 'Todas as categorias', categoryFilter.value);
      byId('total-products').textContent = products.length;
      byId('available-products').textContent = products.filter((product) => product.available && product.active &&
        product.stock !== 0 && categories.some((category) => category.id === product.category_id && category.active)).length;
      byId('total-categories').textContent = categories.length;
      setConnection(demo ? 'Demonstração local' : 'API conectada', demo ? 'demo' : 'connected');
      showNotice(demo ? 'Dados de exemplo. As alterações desta demonstração ficam neste navegador.' : '');
    } catch (error) {
      state.ready = false;
      setConnection('API indisponível', 'error');
      showNotice(error.message === 'Failed to fetch' ? 'Não foi possível conectar à API.' : error.message, true);
    }
    render();
  }

  function itemCell(record, product) {
    const cell = element('td');
    const content = element('div', undefined, 'item');
    const thumbnail = element('span', undefined, 'item-image');
    thumbnail.setAttribute('aria-hidden', 'true');
    thumbnail.append(product || !record.icon ? icon(product ? 'shirt' : 'grid') : document.createTextNode(record.icon));
    if (product && /^https?:\/\//i.test(record.image_url || '')) {
      const image = element('img');
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => image.remove(), { once: true });
      image.src = record.image_url;
      thumbnail.append(image);
    }
    const text = element('span', undefined, 'item-text');
    text.append(element('strong', record.name));
    if (record.description) text.append(element('small', record.description));
    content.append(thumbnail, text);
    cell.append(content);
    return cell;
  }

  function statusCell(record, product, category) {
    const cell = element('td');
    if (!record.active) {
      cell.append(element('span', product ? 'Inativo' : 'Inativa', 'badge'));
    } else if (product && !category?.active) {
      cell.append(element('span', 'Categoria inativa', 'badge warning'));
    } else if (product && !record.available) {
      cell.append(element('span', 'Indisponível', 'badge warning'));
    } else if (product && record.stock === 0) {
      cell.append(element('span', 'Sem estoque', 'badge warning'));
    } else {
      cell.append(element('span', product ? 'Disponível' : 'Ativa', 'badge positive'));
    }
    return cell;
  }

  function rowFor(record, resource) {
    const row = element('tr');
    const product = resource === 'products';
    const category = product ? state.categories.find((entry) => entry.id === record.category_id) : null;
    row.append(itemCell(record, product));
    if (product) {
      row.append(element('td', category?.name || '—'), element('td', currency.format(record.price), 'price'),
        element('td', record.stock ?? '—'));
    } else {
      const linkedProducts = state.products.filter((entry) => entry.category_id === record.id).length;
      row.append(element('td', record.display_order), element('td', linkedProducts));
    }
    row.append(statusCell(record, product, category));

    const actionCell = element('td');
    const actions = element('div', undefined, 'actions');
    const edit = element('button', undefined, 'icon-button');
    edit.type = 'button';
    edit.setAttribute('aria-label', `Editar ${record.name}`);
    edit.append(icon('edit'));
    edit.addEventListener('click', () => openEditor(resource, record));
    const remove = element('button', undefined, 'icon-button delete');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Excluir ${record.name}`);
    remove.append(icon('trash'));
    remove.addEventListener('click', () => openDeletion(resource, record));
    actions.append(edit, remove);
    actionCell.append(actions);
    row.append(actionCell);
    return row;
  }

  function normalize(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function render() {
    const resource = state.section;
    const section = sections[resource];
    const product = resource === 'products';
    const term = normalize(search.value.trim());
    const categoryId = product ? categoryFilter.value : '';
    const records = state.ready ? state[resource].filter((record) => {
      const matchesSearch = [record.name, record.description, record.sku].some((value) => normalize(value).includes(term));
      return matchesSearch && (!categoryId || record.category_id === categoryId);
    }) : [];

    byId('section-label').textContent = section.title;
    byId('list-title').textContent = section.title;
    byId('add-button').querySelector('span').textContent = section.newLabel;
    byId('add-button').disabled = !state.ready;
    byId('search-label').textContent = `Buscar ${section.title.toLowerCase()}`;
    search.placeholder = `Buscar ${section.noun}...`;
    categoryFilter.hidden = !product;
    byId('result-count').textContent = state.ready ? `${records.length} ${records.length === 1 ? section.noun : section.title.toLowerCase()}` : 'Catálogo indisponível';
    byId('table-scroll').hidden = records.length === 0;
    const empty = byId('empty');
    empty.hidden = !state.ready || records.length > 0;
    empty.textContent = term || categoryId ? 'Nenhum resultado para esta busca.' : `Use “${section.newLabel}” para cadastrar o primeiro item.`;

    const header = element('tr');
    for (const label of section.columns) {
      const column = element('th', label);
      column.scope = 'col';
      header.append(column);
    }
    byId('table-head').replaceChildren(header);
    byId('table-body').replaceChildren(...records.map((record) => rowFor(record, resource)));
  }

  function switchSection(resource) {
    state.section = resource;
    search.value = '';
    for (const button of document.querySelectorAll('[data-section]')) {
      if (button.dataset.section === resource) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    render();
  }

  function setFormError(id, message = '') {
    byId(id).textContent = message;
    byId(id).hidden = !message;
  }

  function openEditor(resource, record) {
    const product = resource === 'products';
    if (product && state.categories.length === 0) {
      switchSection('categories');
      showToast('Cadastre uma categoria antes de adicionar um produto.');
      return;
    }

    editTarget = { resource, id: record?.id, record };
    editForm.reset();
    setFormError('edit-error');
    byId('editor-title').textContent = record ? `Editar ${sections[resource].noun}` : sections[resource].newLabel;
    byId('product-fields').hidden = byId('product-fields').disabled = !product;
    byId('category-fields').hidden = byId('category-fields').disabled = product;
    const fields = editForm.elements;
    fields.name.maxLength = product ? 150 : 100;
    fields.name.value = record?.name || '';
    fields.description.value = record?.description || '';
    fields.active.checked = record?.active ?? true;
    if (product) {
      updateCategoryOptions(fields.category_id, 'Selecione uma categoria', record?.category_id || categoryFilter.value);
      fields.price.value = record?.price ?? '';
      fields.price.min = record?.price === 0 ? '0' : '0.01';
      fields.sku.value = record?.sku || '';
      fields.stock.value = record?.stock ?? 0;
      fields.size.value = record?.size || '';
      fields.color.value = record?.color || '';
      fields.brand.value = record?.brand || '';
      fields.image_url.value = record?.image_url || '';
      fields.available.checked = record?.available ?? true;
    } else {
      fields.display_order.value = record?.display_order ?? 0;
      fields.icon.value = record?.icon || '';
    }
    editor.showModal();
  }

  function openDeletion(resource, record) {
    deleteTarget = { resource, id: record.id };
    byId('delete-description').textContent = `Deseja excluir “${record.name}” do catálogo?`;
    setFormError('delete-error');
    deletion.showModal();
  }

  async function submitMutation(form, target, method, payload, errorId, successMessage) {
    const buttons = [...form.querySelectorAll('button')];
    const dialog = form.closest('dialog');
    const keepOpen = (event) => event.preventDefault();
    buttons.forEach((button) => { button.disabled = true; });
    dialog.addEventListener('cancel', keepOpen);
    setFormError(errorId);
    try {
      const path = `/${target.resource}${target.id ? `/${encodeURIComponent(target.id)}` : ''}`;
      await request(path, method, payload);
      await loadCatalog();
      dialog.close();
      showToast(successMessage);
    } catch (error) {
      setFormError(errorId, error.message);
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
      dialog.removeEventListener('cancel', keepOpen);
    }
  }

  editForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = editForm.elements;
    const payload = { name: fields.name.value.trim(), description: fields.description.value.trim() || null, active: fields.active.checked };
    if (!payload.name) return setFormError('edit-error', 'Informe um nome.');
    if (editTarget.resource === 'products') {
      const imageUrl = fields.image_url.value.trim();
      if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return setFormError('edit-error', 'Informe uma URL de imagem com HTTP ou HTTPS.');
      const previous = editTarget.record;
      Object.assign(payload, { image_url: imageUrl || null, available: fields.available.checked,
        size: fields.size.value || null, color: fields.color.value.trim() || null, brand: fields.brand.value.trim() || null });
      if (!previous || fields.category_id.value !== previous.category_id) payload.category_id = fields.category_id.value;
      if (!previous || fields.price.valueAsNumber !== previous.price) payload.price = fields.price.valueAsNumber;
      if (!previous || fields.stock.valueAsNumber !== (previous.stock ?? 0)) payload.stock = fields.stock.valueAsNumber;
      if (fields.sku.value.trim()) payload.sku = fields.sku.value.trim();
    } else {
      Object.assign(payload, { icon: fields.icon.value.trim() || null, display_order: fields.display_order.valueAsNumber });
    }

    const method = editTarget.id ? 'PUT' : 'POST';
    void submitMutation(editForm, editTarget, method, payload, 'edit-error', 'Catálogo atualizado.');
  });

  deleteForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void submitMutation(deleteForm, deleteTarget, 'DELETE', undefined, 'delete-error', 'Registro excluído.');
  });

  authorizationForm.addEventListener('submit', (event) => {
    event.preventDefault();
    authorization.close('submit');
  });

  for (const button of document.querySelectorAll('[data-section]')) {
    button.addEventListener('click', () => switchSection(button.dataset.section));
  }
  for (const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => byId(button.dataset.close).close());
  }

  search.addEventListener('input', render);
  categoryFilter.addEventListener('change', render);
  byId('add-button').addEventListener('click', () => openEditor(state.section));
  byId('retry-button').addEventListener('click', loadCatalog);
  byId('api-link').hidden = demo;
  void loadCatalog();
})();
