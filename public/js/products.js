// =============================================
// Products Page
// =============================================
function renderProducts(container) {
    container.innerHTML = `
        <div class="page-header flex-between">
            <div>
                <h1><i class="ph ph-package"></i> Products</h1>
                <p>Manage your product inventory</p>
            </div>
            <button class="btn btn-primary" onclick="openAddProductModal()">
                <i class="ph-bold ph-plus"></i> Add Product
            </button>
        </div>

        <div class="card">
            <div class="card-header">
                <h2><i class="ph ph-list-checks"></i> All Products</h2>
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
        const products = await API.getProducts();
        const wrap = document.getElementById('productsTableWrap');

        if (products.length === 0) {
            wrap.innerHTML = '<div class="empty-state"><i class="ph ph-package"></i><p>No products yet</p></div>';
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
                            <td style="font-weight:700;${p.current_stock < 0 ? 'color:var(--danger)' : 'color:var(--teal)'}">${p.current_stock}</td>
                            <td class="text-success">${p.total_received}</td>
                            <td class="text-secondary-color">${p.total_delivered}</td>
                            <td>
                                <div class="btn-group">
                                    <button class="btn btn-ghost btn-sm" onclick="openEditProductModal(${p.id}, '${escapeHtml(p.name)}', '${escapeHtml(p.category || '')}')" title="Edit">
                                        <i class="ph ph-pencil-simple"></i>
                                    </button>
                                    <button class="btn btn-danger btn-sm" onclick="confirmDeleteProduct(${p.id}, '${escapeHtml(p.name)}')" title="Delete">
                                        <i class="ph ph-trash"></i>
                                    </button>
                                </div>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        showToast('Failed to load products: ' + err.message, 'error');
    }
}

function openAddProductModal() {
    openModal('Add New Product', `
        <div class="form-group">
            <label>Product Name <span class="required">*</span></label>
            <input type="text" id="productName" placeholder="Product name">
        </div>
        <div class="form-group">
            <label>Category</label>
            <select id="productCategory">
                <option value="">Select category...</option>
                <option value="Meters">Meters</option>
                <option value="Valves">Valves</option>
                <option value="Strainers">Strainers</option>
                <option value="Fittings">Fittings</option>
                <option value="Accessories">Accessories</option>
                <option value="Other">Other</option>
            </select>
        </div>
        <button class="btn btn-primary btn-block mt-2" onclick="saveNewProduct()">
            <i class="ph-bold ph-check"></i> Save Product
        </button>
    `);
}

async function saveNewProduct() {
    const name = document.getElementById('productName').value.trim();
    if (!name) { showToast('Product name is required', 'warning'); return; }

    try {
        await API.createProduct({
            name,
            category: document.getElementById('productCategory').value,
        });
        closeModal();
        showToast('Product added!', 'success');
        loadProducts();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

function openEditProductModal(id, name, category) {
    openModal('Edit Product', `
        <div class="form-group">
            <label>Product Name <span class="required">*</span></label>
            <input type="text" id="editProductName" value="${name}">
        </div>
        <div class="form-group">
            <label>Category</label>
            <select id="editProductCategory">
                <option value="">Select category...</option>
                <option value="Meters" ${category === 'Meters' ? 'selected' : ''}>Meters</option>
                <option value="Valves" ${category === 'Valves' ? 'selected' : ''}>Valves</option>
                <option value="Strainers" ${category === 'Strainers' ? 'selected' : ''}>Strainers</option>
                <option value="Fittings" ${category === 'Fittings' ? 'selected' : ''}>Fittings</option>
                <option value="Accessories" ${category === 'Accessories' ? 'selected' : ''}>Accessories</option>
                <option value="Other" ${category === 'Other' ? 'selected' : ''}>Other</option>
            </select>
        </div>
        <button class="btn btn-primary btn-block mt-2" onclick="saveEditProduct(${id})">
            <i class="ph-bold ph-check"></i> Update Product
        </button>
    `);
}

async function saveEditProduct(id) {
    const name = document.getElementById('editProductName').value.trim();
    if (!name) { showToast('Product name is required', 'warning'); return; }

    try {
        await API.updateProduct(id, {
            name,
            category: document.getElementById('editProductCategory').value,
        });
        closeModal();
        showToast('Product updated!', 'success');
        loadProducts();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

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
