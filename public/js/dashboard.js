// =============================================
// Dashboard Page
// =============================================
function renderDashboard(container) {
    container.innerHTML = `
        <div class="page-header">
            <h1><i class="ph ph-chart-pie-slice"></i> Dashboard</h1>
            <p>Overview of your inventory operations</p>
        </div>

        <div class="stats-grid" id="statsGrid">
            <div class="stat-card green">
                <div class="stat-icon green"><i class="ph ph-users-three"></i></div>
                <div class="stat-info">
                    <h3 id="statClients">—</h3>
                    <p>Total Clients</p>
                </div>
            </div>
            <div class="stat-card orange">
                <div class="stat-icon orange"><i class="ph ph-swap"></i></div>
                <div class="stat-info">
                    <h3 id="statTransactions">—</h3>
                    <p>Total Transactions</p>
                </div>
            </div>
            <div class="stat-card teal">
                <div class="stat-icon teal"><i class="ph ph-download-simple"></i></div>
                <div class="stat-info">
                    <h3 id="statReceived">—</h3>
                    <p>Items Received</p>
                </div>
            </div>
            <div class="stat-card blue">
                <div class="stat-icon blue"><i class="ph ph-upload-simple"></i></div>
                <div class="stat-info">
                    <h3 id="statDelivered">—</h3>
                    <p>Items Delivered</p>
                </div>
            </div>
        </div>

        <div class="two-col">
            <div class="card">
                <div class="card-header">
                    <h2><i class="ph ph-clock-counter-clockwise"></i> Recent Transactions</h2>
                </div>
                <div class="card-body no-padding">
                    <div class="table-responsive" id="recentTableWrap">
                        <div class="loading-spinner"><div class="spinner"></div></div>
                    </div>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <h2><i class="ph ph-chart-bar"></i> Top Products</h2>
                </div>
                <div class="card-body" id="topProductsChart">
                    <div class="loading-spinner"><div class="spinner"></div></div>
                </div>
            </div>
        </div>

        <div class="card">
            <div class="card-header">
                <h2><i class="ph ph-crown"></i> Top Clients</h2>
            </div>
            <div class="card-body no-padding">
                <div class="table-responsive" id="topClientsTable">
                    <div class="loading-spinner"><div class="spinner"></div></div>
                </div>
            </div>
        </div>
    `;

    loadDashboardData();
}

async function loadDashboardData() {
    try {
        const [stats, recent, topProducts, topClients] = await Promise.all([
            API.getDashboardStats(),
            API.getRecentTransactions(),
            API.getTopProducts(),
            API.getTopClients(),
        ]);

        // Stats cards
        animateNumber('statClients', stats.total_clients);
        animateNumber('statTransactions', stats.total_transactions);
        animateNumber('statReceived', stats.total_items_received);
        animateNumber('statDelivered', stats.total_items_delivered);

        // Recent transactions table
        const recentWrap = document.getElementById('recentTableWrap');
        if (recent.length === 0) {
            recentWrap.innerHTML = '<div class="empty-state"><i class="ph ph-clipboard-text"></i><p>No transactions yet</p></div>';
        } else {
            recentWrap.innerHTML = `
                <table>
                    <thead>
                        <tr><th>#</th><th>Client</th><th>Type</th><th>Items</th><th>Date</th></tr>
                    </thead>
                    <tbody>
                        ${recent.map((t, i) => `
                            <tr style="cursor:pointer" onclick="window.location.hash='#/history/${t.id}'">
                                <td>${i + 1}</td>
                                <td><strong>${escapeHtml(t.client_name)}</strong></td>
                                <td><span class="badge badge-${t.type.toLowerCase()}">${t.type}</span></td>
                                <td>${t.total_items}</td>
                                <td>${formatDate(t.transaction_date)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        }

        // Top products chart
        const chartContainer = document.getElementById('topProductsChart');
        if (topProducts.length === 0 || topProducts.every(p => p.total_movement === 0)) {
            chartContainer.innerHTML = '<div class="empty-state"><i class="ph ph-chart-bar"></i><p>No product movement yet</p></div>';
        } else {
            const maxVal = Math.max(...topProducts.map(p => p.total_movement)) || 1;
            chartContainer.innerHTML = `
                <div class="bar-chart">
                    ${topProducts.filter(p => p.total_movement > 0).map(p => `
                        <div class="bar-item">
                            <span class="bar-label" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
                            <div class="bar-track">
                                <div class="bar-fill" style="width: ${Math.max((p.total_movement / maxVal) * 100, 8)}%">
                                    <span class="bar-value">${p.total_movement}</span>
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        // Top clients table
        const clientsTableEl = document.getElementById('topClientsTable');
        if (topClients.length === 0) {
            clientsTableEl.innerHTML = '<div class="empty-state"><i class="ph ph-users"></i><p>No clients yet</p></div>';
        } else {
            clientsTableEl.innerHTML = `
                <table>
                    <thead>
                        <tr><th>Client</th><th>Company</th><th>Transactions</th><th>Received</th><th>Delivered</th></tr>
                    </thead>
                    <tbody>
                        ${topClients.map(c => `
                            <tr>
                                <td><strong>${escapeHtml(c.name)}</strong></td>
                                <td>${escapeHtml(c.company || '—')}</td>
                                <td>${c.transaction_count}</td>
                                <td class="text-success font-bold">${c.received}</td>
                                <td class="text-secondary-color font-bold">${c.delivered}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        }

    } catch (err) {
        showToast('Failed to load dashboard: ' + err.message, 'error');
    }
}

function animateNumber(elementId, target) {
    const el = document.getElementById(elementId);
    if (!el) return;
    const duration = 800;
    const start = 0;
    const startTime = performance.now();

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(start + (target - start) * eased).toLocaleString();
        if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
}
