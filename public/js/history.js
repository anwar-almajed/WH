// =============================================
// Transaction History Page
// =============================================
function renderHistory(container) {
    container.innerHTML = `
        <div class="page-header">
            <h1><i class="ph ph-clock-counter-clockwise"></i> Transaction History</h1>
            <p>View and manage all past transactions</p>
        </div>

        <div class="card">
            <div class="card-header">
                <h2><i class="ph ph-funnel"></i> Filters</h2>
            </div>
            <div class="card-body">
                <div class="filter-bar">
                    <div class="form-group">
                        <label>Client</label>
                        <select id="histClientFilter">
                            <option value="">All Clients</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Type</label>
                        <select id="histTypeFilter">
                            <option value="">All Types</option>
                            <option value="Receive">Receive</option>
                            <option value="Deliver">Deliver</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>From Date</label>
                        <input type="date" id="histFromDate">
                    </div>
                    <div class="form-group">
                        <label>To Date</label>
                        <input type="date" id="histToDate">
                    </div>
                    <button class="btn btn-primary" onclick="applyHistoryFilters()" style="height:42px">
                        <i class="ph ph-funnel-simple"></i> Filter
                    </button>
                    <button class="btn btn-outline" onclick="clearHistoryFilters()" style="height:42px">
                        <i class="ph ph-x"></i> Clear
                    </button>
                </div>
            </div>
        </div>

        <div class="card mt-2">
            <div class="card-header">
                <h2><i class="ph ph-list-dashes"></i> Transactions</h2>
            </div>
            <div class="card-body no-padding">
                <div class="table-responsive" id="historyTableWrap">
                    <div class="loading-spinner"><div class="spinner"></div></div>
                </div>
            </div>
        </div>
    `;

    loadHistoryClients();
    loadHistoryTransactions();
}

async function loadHistoryClients() {
    try {
        const clients = await API.getClients();
        const sel = document.getElementById('histClientFilter');
        if (!sel) return;
        sel.innerHTML = '<option value="">All Clients</option>' +
            clients.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
    } catch (err) { /* ignore */ }
}

async function loadHistoryTransactions(filters = {}) {
    try {
        const transactions = await API.getTransactions(filters);
        const wrap = document.getElementById('historyTableWrap');
        if (!wrap) return;

        if (transactions.length === 0) {
            wrap.innerHTML = '<div class="empty-state"><i class="ph ph-clipboard-text"></i><p>No transactions found</p></div>';
            return;
        }

        wrap.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Client</th>
                        <th>Company</th>
                        <th>Type</th>
                        <th>Total Items</th>
                        <th>Date</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${transactions.map((t, i) => `
                        <tr>
                            <td>${i + 1}</td>
                            <td><strong>${escapeHtml(t.client_name)}</strong></td>
                            <td>${escapeHtml(t.client_company || '—')}</td>
                            <td><span class="badge badge-${t.type.toLowerCase()}">${t.type}</span></td>
                            <td>${t.total_items}</td>
                            <td>${formatDate(t.transaction_date)}</td>
                            <td>
                                <div class="btn-group">
                                    <button class="btn btn-ghost btn-sm" onclick="viewTransactionDetail(${t.id})" title="View">
                                        <i class="ph ph-eye"></i>
                                    </button>
                                    <button class="btn btn-outline btn-sm" onclick="reExportTransaction(${t.id})" title="Re-export Excel">
                                        <i class="ph ph-file-xls"></i>
                                    </button>
                                    <button class="btn btn-danger btn-sm" onclick="confirmDeleteTransaction(${t.id})" title="Delete">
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
        showToast('Error loading transactions: ' + err.message, 'error');
    }
}

function applyHistoryFilters() {
    const filters = {};
    const clientId = document.getElementById('histClientFilter').value;
    const type = document.getElementById('histTypeFilter').value;
    const fromDate = document.getElementById('histFromDate').value;
    const toDate = document.getElementById('histToDate').value;

    if (clientId) filters.client_id = clientId;
    if (type) filters.type = type;
    if (fromDate) filters.from_date = fromDate;
    if (toDate) filters.to_date = toDate;

    loadHistoryTransactions(filters);
}

function clearHistoryFilters() {
    document.getElementById('histClientFilter').value = '';
    document.getElementById('histTypeFilter').value = '';
    document.getElementById('histFromDate').value = '';
    document.getElementById('histToDate').value = '';
    loadHistoryTransactions();
}

async function viewTransactionDetail(id) {
    try {
        const tx = await API.getTransaction(id);
        const totalQty = tx.items.reduce((sum, i) => sum + i.quantity, 0);

        // Cache globally to preserve interaction token for explicit download click
        const client = { name: tx.client_name, company: tx.client_company };
        const items = tx.items.map(i => ({ product_id: i.product_id, product_name: i.product_name, quantity: i.quantity }));
        window.__currentExportTx__ = { tx, client, items };

        openModal(`Transaction #${tx.id}`, `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.5rem">
                <div>
                    <div class="text-muted" style="font-size:0.8rem;margin-bottom:2px">Client</div>
                    <strong>${escapeHtml(tx.client_name)}</strong>
                </div>
                <div>
                    <div class="text-muted" style="font-size:0.8rem;margin-bottom:2px">Company</div>
                    <strong>${escapeHtml(tx.client_company || '—')}</strong>
                </div>
                <div>
                    <div class="text-muted" style="font-size:0.8rem;margin-bottom:2px">Type</div>
                    <span class="badge badge-${tx.type.toLowerCase()}">${tx.type}</span>
                </div>
                <div>
                    <div class="text-muted" style="font-size:0.8rem;margin-bottom:2px">Date</div>
                    <strong>${formatDate(tx.transaction_date)}</strong>
                </div>
            </div>

            ${tx.notes ? `<div style="background:var(--bg);padding:0.75rem;border-radius:var(--radius-sm);margin-bottom:1rem;font-size:0.9rem"><strong>Notes:</strong> ${escapeHtml(tx.notes)}</div>` : ''}

            ${tx.meters && tx.meters.length > 0 ? `
                <div class="mb-2">
                    <div class="text-muted" style="font-size:0.8rem;margin-bottom:6px">Serial Numbers (${tx.meters.length})</div>
                    <div class="meter-tags" style="background:var(--bg); padding:0.75rem; border:1px solid var(--border-light); max-height:150px; overflow-y:auto">
                        ${tx.meters.map(m => `<span class="badge badge-category" style="margin-bottom:4px;display:inline-block">${escapeHtml(m.serial_number)}</span>`).join(' ')}
                    </div>
                </div>
            ` : ''}

            <div class="table-responsive">
                <table>
                    <thead>
                        <tr><th>#</th><th>Product</th><th>Category</th><th>Qty</th></tr>
                    </thead>
                    <tbody>
                        ${tx.items.map((item, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td><strong>${escapeHtml(item.product_name)}</strong></td>
                                <td><span class="badge badge-category">${escapeHtml(item.product_category || '—')}</span></td>
                                <td>${item.quantity}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                    <tfoot>
                        <tr style="background:var(--bg)">
                            <td colspan="3" style="text-align:right;font-weight:700;color:var(--teal)">TOTAL</td>
                            <td style="font-weight:700;color:var(--secondary)">${totalQty}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>

            <div class="btn-group-vertical mt-2">
                ${tx.meters && tx.meters.length > 0 ? `
                    <button class="btn btn-secondary btn-block" onclick="executeCachedMeterExport()" style="height: 48px;">
                        <i class="ph-bold ph-cpu"></i> Export Meter Receipt
                    </button>
                ` : ''}
                <button class="btn btn-primary btn-block" onclick="executeCachedExport()" style="height: 48px;">
                    <i class="ph-bold ph-file-xls"></i> Export Generic Invoice
                </button>
            </div>
        `);
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function executeCachedMeterExport() {
    const data = window.__currentExportTx__;
    if (!data || !data.tx.meters) return;
    try {
        await generateMeterDeliveryExcel(data.client, data.tx.meters, data.tx.notes);
        closeModal();
        showToast('Meter Receipt exported!', 'success');
    } catch(e) {
        showToast('Excel creation failed', 'error');
    }
}

async function reExportTransaction(id) {
    try {
        const tx = await API.getTransaction(id);
        const client = { name: tx.client_name, company: tx.client_company };
        const items = tx.items.map(i => ({ product_id: i.product_id, product_name: i.product_name, quantity: i.quantity }));
        
        // Cache globally to preserve interaction token on next click
        window.__currentExportTx__ = { tx, client, items };
        
        openModal('File Ready', `
            <div style="text-align:center; padding:1rem">
                <i class="ph-fill ph-file-xls" style="font-size:3rem; color:var(--teal); margin-bottom:1rem"></i>
                <h3 style="margin-bottom:0.5rem">Excel Invoice Ready</h3>
                <p style="color:var(--text-muted); margin-bottom:1.5rem">Invoice for Transaction #${id} has been prepared.</p>
                <button class="btn btn-primary btn-block" onclick="executeCachedExport()" style="height: 50px; font-size: 1.1rem;">
                    <i class="ph-bold ph-download-simple"></i> Click to Download
                </button>
            </div>
        `);
    } catch (err) {
        showToast('Export error: ' + err.message, 'error');
    }
}

async function executeCachedExport() {
    const data = window.__currentExportTx__;
    if (!data) return;
    try {
        await generateExcelInvoice(data.tx, data.client, data.tx.type, data.items, data.tx.notes);
        closeModal();
        showToast('Invoice exported!', 'success');
    } catch(e) {
        showToast('Excel creation failed', 'error');
    }
}

async function confirmDeleteTransaction(id) {
    if (!confirm('Are you sure you want to delete this transaction? This will reverse the stock changes.')) return;
    try {
        await API.deleteTransaction(id);
        showToast('Transaction deleted', 'success');
        applyHistoryFilters();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}
