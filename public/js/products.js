// =============================================
// Products Page
// =============================================
let productsCache = [];

function renderProducts(container) {
    container.innerHTML = `
        <div class="page-header flex-between">
            <div>
                <h1><i class="ph ph-package"></i> Products</h1>
                <p>Manage product inventory &amp; team deliveries</p>
            </div>
            <div class="btn-group">
                <button class="btn btn-ghost" onclick="openCategoriesModal()" title="Manage Categories">
                    <i class="ph ph-tag"></i> Categories
                </button>
                <button class="btn btn-outline-secondary" onclick="openTransactionModal('Deliver')">
                    <i class="ph ph-upload-simple"></i> Deliver to Team
                </button>
                <button class="btn btn-outline" onclick="openTransactionModal('Receive')">
                    <i class="ph ph-download-simple"></i> Receive from Supplier
                </button>
                <button class="btn btn-primary" onclick="openAddProductModal()">
                    <i class="ph-bold ph-plus"></i> Add Product
                </button>
            </div>
        </div>

        <div class="card">
            <div class="card-header flex-between">
                <h2><i class="ph ph-list-checks"></i> All Products</h2>
                <div style="display:flex; gap:0.5rem; align-items:center;">
                    <input type="text" id="productSearch" placeholder="Search products..."
                        style="width:200px;" oninput="filterProductsTable(this.value)">
                    <select id="productCategoryFilter" onchange="filterProductsTable(document.getElementById('productSearch').value)"
                        style="width:150px;">
                        <option value="">All Categories</option>
                    </select>
                </div>
            </div>
            <div class="card-body no-padding">
                <div class="table-responsive" id="productsTableWrap">
                    <div class="loading-spinner"><div class="spinner"></div></div>
                </div>
            </div>
        </div>
    `;
    loadProducts();
}

async function loadProducts() {
    try {
        let products = await API.getProducts();
        products = products.filter(p => p.category !== 'Meters');
        productsCache = products;

        // Populate category filter
        const filterEl = document.getElementById('productCategoryFilter');
        if (filterEl) {
            const cats = [...new Set(products.map(p => p.category).filter(Boolean))].sort();
            filterEl.innerHTML = '<option value="">All Categories</option>' +
                cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        }

        renderProductsTable(products);
    } catch (err) {
        showToast('Failed to load products: ' + err.message, 'error');
    }
}

function filterProductsTable(search) {
    const cat = document.getElementById('productCategoryFilter')?.value || '';
    const q   = (search || '').toLowerCase();
    const filtered = productsCache.filter(p => {
        const matchCat  = !cat || p.category === cat;
        const matchName = !q   || p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q);
        return matchCat && matchName;
    });
    renderProductsTable(filtered);
}

function renderProductsTable(products) {
    const wrap = document.getElementById('productsTableWrap');
    if (!wrap) return;

    if (products.length === 0) {
        wrap.innerHTML = '<div class="empty-state"><i class="ph ph-package"></i><p>No products found</p></div>';
        return;
    }

    wrap.innerHTML = `
        <table>
            <thead>
                <tr>
                    <th>#</th>
                    <th>Product Name</th>
                    <th>Category</th>
                    <th>Current Stock</th>
                    <th>Total Received</th>
                    <th>Total Delivered</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${products.map((p, i) => `
                    <tr>
                        <td>${i + 1}</td>
                        <td><strong>${escapeHtml(p.name)}</strong></td>
                        <td><span class="badge badge-category">${escapeHtml(p.category || '—')}</span></td>
                        <td style="font-weight:700;${p.current_stock < 0 ? 'color:var(--danger)' : 'color:var(--teal)'}">
                            ${p.current_stock}
                        </td>
                        <td class="text-success">${p.total_received}</td>
                        <td class="text-secondary-color">${p.total_delivered}</td>
                        <td>
                            <div class="btn-group">
                                <button class="btn btn-ghost btn-sm"
                                    onclick="openEditProductModal(${p.id}, '${escapeHtml(p.name)}', '${escapeHtml(p.category || '')}')"
                                    title="Edit">
                                    <i class="ph ph-pencil-simple"></i>
                                </button>
                                <button class="btn btn-danger btn-sm"
                                    onclick="confirmDeleteProduct(${p.id}, '${escapeHtml(p.name)}')"
                                    title="Delete">
                                    <i class="ph ph-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

// ── Category select HTML helper ───────────────────────────────────────────────
async function buildCategoryOptions(selectedValue = '') {
    try {
        const cats = await API.getCategories();
        return cats.map(c => `
            <option value="${escapeHtml(c.name)}" ${c.name === selectedValue ? 'selected' : ''}>
                ${escapeHtml(c.name)}
            </option>
        `).join('');
    } catch {
        // Fallback list if API fails
        const defaults = ['Meters','Valves','Strainers','Fittings','Accessories','Other'];
        return defaults.map(c =>
            `<option value="${c}" ${c === selectedValue ? 'selected' : ''}>${c}</option>`
        ).join('');
    }
}

// ── Add Product ───────────────────────────────────────────────────────────────
async function openAddProductModal() {
    openModal('Add New Product', '<div class="loading-spinner"><div class="spinner"></div></div>');
    const catOptions = await buildCategoryOptions();
    const modalBody  = document.querySelector('.modal-body');
    if (!modalBody) return;

    modalBody.innerHTML = `
        <div class="form-group">
            <label>Product Name <span class="required">*</span></label>
            <input type="text" id="productName" placeholder="Product name"
                onkeydown="if(event.key==='Enter') saveNewProduct()">
        </div>
        <div class="form-group">
            <label>Category</label>
            <div style="display:flex; gap:0.5rem; align-items:center;">
                <select id="productCategory" style="flex:1;">
                    <option value="">Select category...</option>
                    ${catOptions}
                </select>
                <button class="btn btn-ghost btn-sm" onclick="openCategoriesModal()" title="Manage categories">
                    <i class="ph ph-tag"></i>
                </button>
            </div>
        </div>
        <button class="btn btn-primary btn-block mt-2" onclick="saveNewProduct()">
            <i class="ph-bold ph-check"></i> Save Product
        </button>
    `;
    document.getElementById('productName')?.focus();
}

async function saveNewProduct() {
    const name = document.getElementById('productName')?.value.trim();
    if (!name) { showToast('Product name is required', 'warning'); return; }

    try {
        await API.createProduct({
            name,
            category: document.getElementById('productCategory')?.value || null,
        });
        closeModal();
        showToast('Product added!', 'success');
        loadProducts();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

// ── Edit Product ──────────────────────────────────────────────────────────────
async function openEditProductModal(id, name, category) {
    openModal('Edit Product', '<div class="loading-spinner"><div class="spinner"></div></div>');
    const catOptions = await buildCategoryOptions(category);
    const modalBody  = document.querySelector('.modal-body');
    if (!modalBody) return;

    modalBody.innerHTML = `
        <div class="form-group">
            <label>Product Name <span class="required">*</span></label>
            <input type="text" id="editProductName" value="${escapeHtml(name)}"
                onkeydown="if(event.key==='Enter') saveEditProduct(${id})">
        </div>
        <div class="form-group">
            <label>Category</label>
            <div style="display:flex; gap:0.5rem; align-items:center;">
                <select id="editProductCategory" style="flex:1;">
                    <option value="">Select category...</option>
                    ${catOptions}
                </select>
                <button class="btn btn-ghost btn-sm" onclick="openCategoriesModal()" title="Manage categories">
                    <i class="ph ph-tag"></i>
                </button>
            </div>
        </div>
        <button class="btn btn-primary btn-block mt-2" onclick="saveEditProduct(${id})">
            <i class="ph-bold ph-check"></i> Update Product
        </button>
    `;
    document.getElementById('editProductName')?.focus();
}

async function saveEditProduct(id) {
    const name = document.getElementById('editProductName')?.value.trim();
    if (!name) { showToast('Product name is required', 'warning'); return; }

    try {
        await API.updateProduct(id, {
            name,
            category: document.getElementById('editProductCategory')?.value || null,
        });
        closeModal();
        showToast('Product updated!', 'success');
        loadProducts();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

// ── Delete Product ────────────────────────────────────────────────────────────
async function confirmDeleteProduct(id, name) {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    try {
        await API.deleteProduct(id);
        showToast('Product deleted', 'success');
        loadProducts();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

// =============================================
// CATEGORIES MANAGEMENT MODAL
// =============================================
async function openCategoriesModal() {
    openModal('Manage Categories / إدارة الفئات', '<div class="loading-spinner"><div class="spinner"></div></div>');
    await refreshCategoriesModal();
}

async function refreshCategoriesModal() {
    try {
        const categories = await API.getCategories();

        const rows = categories.length === 0
            ? `<tr><td colspan="4" class="empty-state"><p>No categories yet. Add one above.</p></td></tr>`
            : categories.map((c, i) => `
                <tr id="cat-row-${c.id}">
                    <td style="color:var(--text-muted); font-size:0.85rem;">${i + 1}</td>
                    <td>
                        <div id="cat-view-${c.id}" style="display:flex; align-items:center; gap:0.5rem;">
                            <i class="ph ph-tag" style="color:var(--teal);"></i>
                            <strong>${escapeHtml(c.name)}</strong>
                        </div>
                        <div id="cat-edit-${c.id}" style="display:none;">
                            <input type="text" id="cat-input-${c.id}" value="${escapeHtml(c.name)}"
                                style="width:100%; font-size:0.9rem;"
                                onkeydown="if(event.key==='Enter') saveCategoryEdit(${c.id}); if(event.key==='Escape') cancelCategoryEdit(${c.id});">
                        </div>
                    </td>
                    <td style="text-align:center;">
                        <span style="font-weight:700; color:${c.product_count > 0 ? 'var(--teal)' : 'var(--text-muted)'}">
                            ${c.product_count} product${c.product_count != 1 ? 's' : ''}
                        </span>
                    </td>
                    <td>
                        <div class="btn-group" style="justify-content:center;" id="cat-actions-${c.id}">
                            <button class="btn btn-ghost btn-sm" onclick="editCategoryInline(${c.id})" title="Rename">
                                <i class="ph ph-pencil-simple"></i>
                            </button>
                            <button class="btn btn-ghost btn-sm text-danger"
                                onclick="confirmDeleteCategory(${c.id}, '${escapeHtml(c.name)}', ${c.product_count})"
                                title="Delete">
                                <i class="ph ph-trash"></i>
                            </button>
                        </div>
                        <div class="btn-group" style="justify-content:center; display:none;" id="cat-save-btns-${c.id}">
                            <button class="btn btn-primary btn-sm" onclick="saveCategoryEdit(${c.id})">
                                <i class="ph-bold ph-check"></i> Save
                            </button>
                            <button class="btn btn-ghost btn-sm" onclick="cancelCategoryEdit(${c.id})">
                                <i class="ph ph-x"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('');

        const bodyHtml = `
            <div style="margin-bottom:1rem;">
                <div style="display:flex; gap:0.5rem; align-items:center;">
                    <input type="text" id="newCategoryName"
                        placeholder="New category name..."
                        style="flex:1;"
                        onkeydown="if(event.key==='Enter') saveCategory()">
                    <button class="btn btn-primary" onclick="saveCategory()">
                        <i class="ph-bold ph-plus"></i> Add
                    </button>
                </div>
            </div>

            <div style="border-radius:var(--radius); overflow:hidden; border:1px solid var(--border-light);">
                <table>
                    <thead>
                        <tr>
                            <th style="width:40px;">#</th>
                            <th>Category Name / اسم الفئة</th>
                            <th style="text-align:center; width:110px;">Products</th>
                            <th style="text-align:center; width:120px;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>

            <p class="text-muted" style="font-size:0.75rem; margin-top:0.75rem;">
                <i class="ph ph-info"></i>
                Renaming a category automatically updates all products assigned to it.
                Categories with products cannot be deleted.
            </p>
        `;

        const modalBody = document.querySelector('.modal-body');
        if (modalBody) {
            modalBody.innerHTML = bodyHtml;
            document.getElementById('newCategoryName')?.focus();
        }
    } catch (err) {
        showToast('Error loading categories: ' + err.message, 'error');
    }
}

async function saveCategory() {
    const inp  = document.getElementById('newCategoryName');
    const name = inp?.value.trim();
    if (!name) { showToast('Please enter a category name', 'warning'); return; }

    try {
        await API.createCategory({ name });
        showToast(`"${name}" added!`, 'success');
        if (inp) inp.value = '';
        await refreshCategoriesModal();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

function editCategoryInline(id) {
    document.getElementById(`cat-view-${id}`).style.display    = 'none';
    document.getElementById(`cat-edit-${id}`).style.display    = 'block';
    document.getElementById(`cat-actions-${id}`).style.display = 'none';
    document.getElementById(`cat-save-btns-${id}`).style.display = 'flex';
    const inp = document.getElementById(`cat-input-${id}`);
    if (inp) { inp.focus(); inp.select(); }
}

function cancelCategoryEdit(id) {
    document.getElementById(`cat-view-${id}`).style.display    = 'flex';
    document.getElementById(`cat-edit-${id}`).style.display    = 'none';
    document.getElementById(`cat-actions-${id}`).style.display = 'flex';
    document.getElementById(`cat-save-btns-${id}`).style.display = 'none';
}

async function saveCategoryEdit(id) {
    const name = document.getElementById(`cat-input-${id}`)?.value.trim();
    if (!name) { showToast('Name cannot be empty', 'warning'); return; }

    try {
        await API.updateCategory(id, { name });
        showToast('Category renamed & all linked products updated!', 'success');
        await refreshCategoriesModal();
        // Also refresh products list in background
        loadProducts();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function confirmDeleteCategory(id, name, productCount) {
    if (productCount > 0) {
        openModal('⚠️ Cannot Delete', `
            <div style="text-align:center; padding:1.5rem 1rem;">
                <i class="ph ph-warning" style="font-size:3rem; color:var(--warning);"></i>
                <h3 style="margin:1rem 0 0.5rem;">Category In Use</h3>
                <p style="color:var(--text-muted);">
                    <strong>"${escapeHtml(name)}"</strong> is assigned to
                    <strong>${productCount}</strong> product${productCount !== 1 ? 's' : ''}.<br><br>
                    Reassign or delete all products in this category before removing it.
                </p>
                <button class="btn btn-outline btn-block" style="margin-top:1rem;" onclick="openCategoriesModal()">
                    ← Back to Categories
                </button>
            </div>
        `);
        return;
    }

    if (!confirm(`Delete category "${name}"? This cannot be undone.`)) return;

    try {
        await API.deleteCategory(id);
        showToast(`"${name}" deleted.`, 'success');
        await refreshCategoriesModal();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}
