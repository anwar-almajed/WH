// =============================================
// Clients Page
// =============================================
function renderClients(container) {
    container.innerHTML = `
        <div class="page-header flex-between">
            <div>
                <h1><i class="ph ph-users-three"></i> Clients</h1>
                <p>Manage your clients and view their transaction history</p>
            </div>
            <button class="btn btn-primary" onclick="openAddClientModal()">
                <i class="ph-bold ph-plus"></i> Add Client
            </button>
        </div>

        <div class="card">
            <div class="card-header">
                <h2><i class="ph ph-address-book"></i> All Clients</h2>
                <div class="search-bar">
                    <i class="ph ph-magnifying-glass"></i>
                    <input type="text" id="clientSearch" placeholder="Search clients..." oninput="debounceClientSearch()">
                </div>
            </div>
            <div class="card-body no-padding">
                <div class="table-responsive" id="clientsTableWrap">
                    <div class="loading-spinner"><div class="spinner"></div></div>
                </div>
            </div>
        </div>
    `;
    loadClients();
}

let clientSearchTimer;
function debounceClientSearch() {
    clearTimeout(clientSearchTimer);
    clientSearchTimer = setTimeout(() => {
        loadClients(document.getElementById('clientSearch').value);
    }, 300);
}

async function loadClients(search = '') {
    try {
        const clients = await API.getClients(search);
        const wrap = document.getElementById('clientsTableWrap');

        if (clients.length === 0) {
            wrap.innerHTML = `
                <div class="empty-state">
                    <i class="ph ph-users"></i>
                    <p>${search ? 'No clients match your search' : 'No clients yet. Add your first client!'}</p>
                </div>
            `;
            return;
        }

        wrap.innerHTML = `
            <table>
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Name</th>
                        <th>Company</th>
                        <th>Phone</th>
                        <th>Transactions</th>
                        <th>Received</th>
                        <th>Delivered</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${clients.map((c, i) => `
                        <tr>
                            <td>${i + 1}</td>
                            <td>
                                <strong style="cursor:pointer;color:var(--teal)" onclick="viewClientDetail(${c.id})">
                                    ${escapeHtml(c.name)}
                                </strong>
                            </td>
                            <td>${escapeHtml(c.company || '—')}</td>
                            <td>${escapeHtml(c.phone || '—')}</td>
                            <td>${c.transaction_count}</td>
                            <td class="text-success font-bold">${c.total_received}</td>
                            <td class="text-secondary-color font-bold">${c.total_delivered}</td>
                            <td>
                                <div class="btn-group">
                                    <button class="btn btn-ghost btn-sm" onclick="viewClientDetail(${c.id})" title="View">
                                        <i class="ph ph-eye"></i>
                                    </button>
                                    <button class="btn btn-ghost btn-sm" onclick="openEditClientModal(${c.id})" title="Edit">
                                        <i class="ph ph-pencil-simple"></i>
                                    </button>
                                    <button class="btn btn-danger btn-sm" onclick="confirmDeleteClient(${c.id}, '${escapeHtml(c.name)}')" title="Delete">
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
        showToast('Failed to load clients: ' + err.message, 'error');
    }
}

function openAddClientModal() {
    openModal('Add New Client', `
        <div class="form-group">
            <label>Name <span class="required">*</span></label>
            <input type="text" id="clientName" placeholder="Client name">
        </div>
        <div class="form-group">
            <label>Company</label>
            <input type="text" id="clientCompany" placeholder="Company name">
        </div>
        <div class="form-group">
            <label>Phone</label>
            <input type="tel" id="clientPhone" placeholder="Phone number">
        </div>
        <div class="form-group">
            <label>Notes</label>
            <textarea id="clientNotes" placeholder="Additional notes..."></textarea>
        </div>
        <button class="btn btn-primary btn-block mt-2" onclick="saveNewClient()">
            <i class="ph-bold ph-check"></i> Save Client
        </button>
    `);
}

async function saveNewClient() {
    const name = document.getElementById('clientName').value.trim();
    if (!name) { showToast('Client name is required', 'warning'); return; }

    try {
        await API.createClient({
            name,
            company: document.getElementById('clientCompany').value.trim(),
            phone: document.getElementById('clientPhone').value.trim(),
            notes: document.getElementById('clientNotes').value.trim(),
        });
        closeModal();
        showToast('Client added successfully!', 'success');
        loadClients();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function openEditClientModal(id) {
    try {
        const client = await API.getClient(id);
        openModal('Edit Client', `
            <div class="form-group">
                <label>Name <span class="required">*</span></label>
                <input type="text" id="editClientName" value="${escapeHtml(client.name)}">
            </div>
            <div class="form-group">
                <label>Company</label>
                <input type="text" id="editClientCompany" value="${escapeHtml(client.company || '')}">
            </div>
            <div class="form-group">
                <label>Phone</label>
                <input type="tel" id="editClientPhone" value="${escapeHtml(client.phone || '')}">
            </div>
            <div class="form-group">
                <label>Notes</label>
                <textarea id="editClientNotes">${escapeHtml(client.notes || '')}</textarea>
            </div>
            <button class="btn btn-primary btn-block mt-2" onclick="saveEditClient(${id})">
                <i class="ph-bold ph-check"></i> Update Client
            </button>
        `);
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function saveEditClient(id) {
    const name = document.getElementById('editClientName').value.trim();
    if (!name) { showToast('Client name is required', 'warning'); return; }

    try {
        await API.updateClient(id, {
            name,
            company: document.getElementById('editClientCompany').value.trim(),
            phone: document.getElementById('editClientPhone').value.trim(),
            notes: document.getElementById('editClientNotes').value.trim(),
        });
        closeModal();
        showToast('Client updated successfully!', 'success');
        loadClients();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function confirmDeleteClient(id, name) {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    try {
        await API.deleteClient(id);
        showToast('Client deleted', 'success');
        loadClients();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function viewClientDetail(id) {
    try {
        const client = await API.getClient(id);
        const transactions = await API.getTransactions({ client_id: id });
        const initials = client.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

        const container = document.getElementById('pageContainer');
        container.innerHTML = `
            <div class="page-header">
                <h1>
                    <button class="btn btn-ghost" onclick="navigateTo('clients')" style="margin-right:0.5rem">
                        <i class="ph ph-arrow-left"></i>
                    </button>
                    Client Details
                </h1>
            </div>

            <div class="client-detail-header">
                <div class="client-avatar">${initials}</div>
                <div class="client-info">
                    <h2>${escapeHtml(client.name)}</h2>
                    <p>${escapeHtml(client.company || 'No company')}</p>
                    <div class="client-meta">
                        <span><i class="ph ph-phone"></i> ${escapeHtml(client.phone || 'N/A')}</span>
                        <span><i class="ph ph-calendar"></i> Joined ${formatDate(client.created_at)}</span>
                    </div>
                </div>
            </div>

            <div class="stats-grid">
                <div class="stat-card orange">
                    <div class="stat-icon orange"><i class="ph ph-swap"></i></div>
                    <div class="stat-info">
                        <h3>${client.transaction_count}</h3>
                        <p>Total Transactions</p>
                    </div>
                </div>
                <div class="stat-card green">
                    <div class="stat-icon green"><i class="ph ph-download-simple"></i></div>
                    <div class="stat-info">
                        <h3>${client.total_received}</h3>
                        <p>Items Received</p>
                    </div>
                </div>
                <div class="stat-card blue">
                    <div class="stat-icon blue"><i class="ph ph-upload-simple"></i></div>
                    <div class="stat-info">
                        <h3>${client.total_delivered}</h3>
                        <p>Items Delivered</p>
                    </div>
                </div>
            </div>

            ${client.notes ? `<div class="card mb-2"><div class="card-body"><strong>Notes:</strong> ${escapeHtml(client.notes)}</div></div>` : ''}

            <div class="card">
                <div class="card-header">
                    <h2><i class="ph ph-clock-counter-clockwise"></i> Transaction History</h2>
                    <button class="btn btn-primary btn-sm" onclick="window.location.hash='#/transaction?client=${id}'">
                        <i class="ph-bold ph-plus"></i> New Transaction
                    </button>
                </div>
                <div class="card-body no-padding">
                    <div class="table-responsive">
                        ${transactions.length === 0 ? 
                            '<div class="empty-state"><i class="ph ph-clipboard-text"></i><p>No transactions for this client</p></div>' :
                            `<table>
                                <thead>
                                    <tr><th>#</th><th>Type</th><th>Total Items</th><th>Date</th><th>Actions</th></tr>
                                </thead>
                                <tbody>
                                    ${transactions.map((t, i) => `
                                        <tr>
                                            <td>${i + 1}</td>
                                            <td><span class="badge badge-${t.type.toLowerCase()}">${t.type}</span></td>
                                            <td>${t.total_items}</td>
                                            <td>${formatDate(t.transaction_date)}</td>
                                            <td>
                                                <button class="btn btn-ghost btn-sm" onclick="window.location.hash='#/history/${t.id}'" title="View">
                                                    <i class="ph ph-eye"></i>
                                                </button>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>`
                        }
                    </div>
                </div>
            </div>
        `;
    } catch (err) {
        showToast('Error loading client: ' + err.message, 'error');
    }
}
