// =============================================
// Transaction Modal Logic (Global)
// =============================================
let txItems = [];
let txProductsCache = [];
let txClientsCache = [];

async function openTransactionModal(type, preSelectedIds = []) {
    txItems = [];
    
    const isDeliver = type === 'Deliver';
    const title = isDeliver ? 'Deliver Products to Team / تسليم فريق الصيانة' : 'Receive Products from Supplier / استلام مخزن من مورد';

    const bodyHtml = `
        <div class="card mb-2">
            <div class="card-body">
                <div class="form-grid">
                    <div class="form-group" style="grid-column: span 2;">
                        <label>${isDeliver ? 'Select Maintenance Team / Client' : 'Select Supplier / المصدر'} <span class="required">*</span></label>
                        <select id="txClientSelect">
                            <option value="" disabled selected>Loading data...</option>
                        </select>
                    </div>
                </div>

                <div class="form-group mt-2">
                    <label>Notes / ملاحظات</label>
                    <textarea id="txNotes" placeholder="Optional transaction notes..."></textarea>
                </div>
                <!-- Hidden type input -->
                <input type="hidden" id="txTypeHidden" value="${type}">
            </div>
        </div>

        <div class="card mb-2">
            <div class="card-header flex-between">
                <h2><i class="ph ph-package"></i> Products</h2>
                ${isDeliver ? `<span class="badge badge-deliver">Mode: Delivery</span>` : `<span class="badge badge-receive">Mode: Reception</span>`}
            </div>
            <div class="card-body">
                <div class="add-item-row">
                    <div class="form-group">
                        <label>Select Product</label>
                        <select id="txProductSelect">
                            <option value="" disabled selected>Loading products...</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Quantity</label>
                        <input type="number" id="txQuantity" min="1" value="1">
                    </div>
                    <button class="btn btn-primary" onclick="addTxItem()" style="height:42px">
                        <i class="ph-bold ph-plus"></i> Add
                    </button>
                </div>

                <div class="table-responsive">
                    <table id="txItemsTable">
                        <thead>
                            <tr><th>#</th><th>Product</th><th>Qty</th><th>Action</th></tr>
                        </thead>
                        <tbody id="txItemsBody">
                            <tr><td colspan="4" class="empty-state"><p>No products added yet</p></td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <button class="btn btn-submit" id="submitTxBtn" onclick="submitTransaction()">
            <i class="ph-bold ph-check-circle"></i> ${isDeliver ? 'Deliver & Export Invoice' : 'Confirm Reception'}
        </button>
    `;

    openModal(title, bodyHtml);

    // Load data
    try {
        const [clients, products] = await Promise.all([
            API.getClients(),
            API.getProducts(),
        ]);
        txClientsCache = clients;
        // Exclude Meters from transaction products
        txProductsCache = products.filter(p => p.category !== 'Meters');

        const clientSelect = document.getElementById('txClientSelect');
        const prodSelect = document.getElementById('txProductSelect');

        clientSelect.innerHTML = '<option value="" disabled selected>Select Source/Target...</option>' + 
                                 txClientsCache.map(c => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.company || 'Private')})</option>`).join('');
        
        prodSelect.innerHTML = '<option value="" disabled selected>Select product...</option>' + 
                               txProductsCache.map(p => {
                                   const stockInfo = isDeliver ? ` (Stock: ${p.current_stock})` : '';
                                   return `<option value="${p.id}" ${isDeliver && p.current_stock <= 0 ? 'disabled' : ''}>${escapeHtml(p.name)}${stockInfo}</option>`;
                               }).join('');

        // Handle pre-selected products (for Deliver Selected)
        if (preSelectedIds.length > 0) {
            preSelectedIds.forEach(id => {
                const product = txProductsCache.find(p => p.id === id);
                if (product) {
                    txItems.push({
                        product_id: product.id,
                        product_name: product.name,
                        quantity: 1
                    });
                }
            });
            renderTxItems();
        }

    } catch (err) {
        showToast('Error loading data: ' + err.message, 'error');
    }
}

function addTxItem() {
    const pSelect = document.getElementById('txProductSelect');
    const qInput = document.getElementById('txQuantity');
    const type = document.getElementById('txTypeHidden').value;

    const productId = parseInt(pSelect.value);
    const quantity = parseInt(qInput.value);

    if (!productId || !quantity || quantity < 1) {
        showToast('Please select valid product and quantity', 'error');
        return;
    }

    const product = txProductsCache.find(p => p.id === productId);
    if (!product) return;

    // Check stock for delivery
    if (type === 'Deliver' && quantity > product.current_stock) {
        showToast(`Insufficient stock! Available: ${product.current_stock}`, 'error');
        return;
    }

    const existing = txItems.find(item => item.product_id === productId);
    if (existing) {
        const newQty = existing.quantity + quantity;
        if (type === 'Deliver' && newQty > product.current_stock) {
            showToast(`Total quantity exceeds stock! Available: ${product.current_stock}`, 'error');
            return;
        }
        existing.quantity = newQty;
    } else {
        txItems.push({
            product_id: productId,
            product_name: product.name,
            quantity: quantity
        });
    }

    renderTxItems();
    qInput.value = 1;
}

function removeTxItem(index) {
    txItems.splice(index, 1);
    renderTxItems();
}

function renderTxItems() {
    const tbody = document.getElementById('txItemsBody');
    if (txItems.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-state"><p>No products added yet</p></td></tr>';
        return;
    }

    tbody.innerHTML = txItems.map((item, i) => `
        <tr>
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(item.product_name)}</strong></td>
            <td>${item.quantity}</td>
            <td>
                <button class="btn btn-danger btn-sm" onclick="removeTxItem(${i})" title="Remove">
                    <i class="ph ph-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

async function submitTransaction() {
    const clientId = document.getElementById('txClientSelect').value;
    const notes = document.getElementById('txNotes').value;
    const type = document.getElementById('txTypeHidden').value;

    if (!clientId) { showToast('Please select a client/supplier', 'error'); return; }
    if (txItems.length === 0) { showToast('Please add at least one product', 'error'); return; }

    const btn = document.getElementById('submitTxBtn');
    btn.disabled = true;

    try {
        const client = txClientsCache.find(c => c.id == clientId);
        // Excel generation first
        try {
            await generateExcelInvoice(null, client, type, txItems, notes);
        } catch(e) { console.error('Excel error:', e); }

        const data = {
            client_id: parseInt(clientId),
            type: type,
            notes: notes,
            items: txItems.map(item => ({
                product_id: item.product_id,
                quantity: item.quantity
            }))
        };

        const result = await API.createTransaction(data);
        showToast('Transaction completed successfully!', 'success');
        
        closeModal();
        if (window.location.hash.includes('products')) {
            loadProducts(); // Fresh load
        } else {
            window.location.hash = '#/history';
        }
    } catch (err) {
        showToast('Execution Error: ' + err.message, 'error');
        btn.disabled = false;
    }
}

async function generateExcelInvoice(transaction, client, type, items, notes) {
    const isDeliver = type === 'Deliver';
    const totalQty  = items.reduce((sum, i) => sum + i.quantity, 0);

    await ExcelService.generateReport({
        title:         isDeliver ? 'Delivery Receipt / إيصال تسليم' : 'Reception Note / إشعار استلام',
        filename:      isDeliver ? 'Delivery_Note' : 'Reception_Note',
        clientName:    client ? client.name    : 'Unknown',
        clientCompany: client ? (client.company || client.name || '—') : '—',
        metaId:        transaction ? String(transaction.id) : '',
        docType:       isDeliver ? 'delivery' : 'reception',
        metadata: [
            { label: 'Process Type / نوع العملية', value: isDeliver ? 'Product Delivery' : 'Product Reception' },
        ],
        headers:      ['#', 'Product Item / الصنف', 'Qty / الكمية'],
        rows:          items.map((item, i) => [i + 1, item.product_name, item.quantity]),
        summaryLabel: `TOTAL QUANTITY / إجمالي الكمية: ${totalQty} Units`,
        notes:         notes || (isDeliver ? 'Products delivered to maintenance team / client.' : 'Inventory received from supplier / return.')
    });
}

// Global expose
window.openTransactionModal = openTransactionModal;
window.addTxItem = addTxItem;
window.removeTxItem = removeTxItem;
window.submitTransaction = submitTransaction;
