// =============================================
// API Helper Module
// =============================================
const API = {
    base: '',

    async request(url, options = {}) {
        try {
            const config = {
                headers: { 'Content-Type': 'application/json' },
                ...options,
            };
            if (config.body && typeof config.body === 'object') {
                config.body = JSON.stringify(config.body);
            }
            const response = await fetch(this.base + url, config);
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || 'Request failed');
            }
            return data;
        } catch (err) {
            throw err;
        }
    },

    // CLIENTS
    getClients(search = '') {
        const q = search ? `?search=${encodeURIComponent(search)}` : '';
        return this.request(`/api/clients${q}`);
    },
    getClient(id) { return this.request(`/api/clients/${id}`); },
    createClient(data) { return this.request('/api/clients', { method: 'POST', body: data }); },
    updateClient(id, data) { return this.request(`/api/clients/${id}`, { method: 'PUT', body: data }); },
    deleteClient(id) { return this.request(`/api/clients/${id}`, { method: 'DELETE' }); },

    // PRODUCTS
    getProducts() { return this.request('/api/products'); },
    createProduct(data) { return this.request('/api/products', { method: 'POST', body: data }); },
    updateProduct(id, data) { return this.request(`/api/products/${id}`, { method: 'PUT', body: data }); },
    deleteProduct(id) { return this.request(`/api/products/${id}`, { method: 'DELETE' }); },

    // TRANSACTIONS
    getTransactions(filters = {}) {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, val]) => { if (val) params.append(key, val); });
        const q = params.toString() ? `?${params.toString()}` : '';
        return this.request(`/api/transactions${q}`);
    },
    getTransaction(id) { return this.request(`/api/transactions/${id}`); },
    createTransaction(data) { return this.request('/api/transactions', { method: 'POST', body: data }); },
    deleteTransaction(id) { return this.request(`/api/transactions/${id}`, { method: 'DELETE' }); },

    // DASHBOARD
    getDashboardStats() { return this.request('/api/dashboard/stats'); },
    getRecentTransactions() { return this.request('/api/dashboard/recent'); },
    getTopProducts() { return this.request('/api/dashboard/top-products'); },
    getTopClients() { return this.request('/api/dashboard/top-clients'); },

    // METERS
    getMeters(filters = {}) {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, val]) => { if (val) params.append(key, val); });
        const q = params.toString() ? `?${params.toString()}` : '';
        return this.request(`/api/meters${q}`);
    },
    bulkInitMeters(data) { return this.request('/api/meters/bulk-init', { method: 'POST', body: data }); },
    bulkAppendMeters(data) { return this.request('/api/meters/bulk-append', { method: 'POST', body: data }); },
    deliverMeters(data) { return this.request('/api/meters/deliver', { method: 'POST', body: data }); },
    bulkDeliverMeters(data) { return this.request('/api/meters/bulk-deliver-excel', { method: 'POST', body: data }); },
    deleteMeter(id) { return this.request(`/api/meters/${id}`, { method: 'DELETE' }); },

    // CATEGORIES
    getCategories() { return this.request('/api/categories'); },
    createCategory(data) { return this.request('/api/categories', { method: 'POST', body: data }); },
    updateCategory(id, data) { return this.request(`/api/categories/${id}`, { method: 'PUT', body: data }); },
    deleteCategory(id) { return this.request(`/api/categories/${id}`, { method: 'DELETE' }); },
};
