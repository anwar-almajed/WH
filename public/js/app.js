// =============================================
// Main App — Router, Utilities, Initialization
// =============================================

// --- Utility Functions ---
function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
        ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

// --- Toast Notifications ---
function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const icons = {
        success: 'ph-check-circle',
        error: 'ph-x-circle',
        warning: 'ph-warning',
    };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="ph ${icons[type] || icons.success}"></i>
        <span class="toast-message">${escapeHtml(message)}</span>
    `;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.4s ease forwards';
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

// --- Modal ---
function openModal(title, bodyHtml) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalOverlay').classList.add('active');
}

function closeModal() {
    document.getElementById('modalOverlay').classList.remove('active');
}

document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modalOverlay')) closeModal();
});

// --- Clock ---
function updateDateTime() {
    const now = new Date();
    const dateEl = document.getElementById('currentDate');
    const timeEl = document.getElementById('currentTime');
    if (dateEl) dateEl.textContent = now.toLocaleDateString('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit' });
    if (timeEl) timeEl.textContent = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
}
setInterval(updateDateTime, 1000);
updateDateTime();

// --- Logo ---
const logoInput = document.getElementById('logoInput');
const displayedLogo = document.getElementById('displayedLogo');
const logoUploadBtn = document.getElementById('logoUploadBtn');
let currentLogoBase64 = localStorage.getItem('companyLogo') || '';

function renderLogo() {
    if (currentLogoBase64) {
        displayedLogo.src = currentLogoBase64;
        displayedLogo.style.display = 'block';
        const icon = logoUploadBtn.querySelector('i');
        const span = logoUploadBtn.querySelector('span');
        if (icon) icon.style.display = 'none';
        if (span) span.style.display = 'none';
        logoUploadBtn.style.border = 'none';
    }
}
renderLogo();

logoInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
            currentLogoBase64 = event.target.result;
            localStorage.setItem('companyLogo', currentLogoBase64);
            renderLogo();
        };
        reader.readAsDataURL(file);
    }
});

// --- Mobile Sidebar Toggle ---
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const sidebarOverlay = document.getElementById('sidebarOverlay');

menuToggle.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    sidebarOverlay.classList.toggle('active');
});

sidebarOverlay.addEventListener('click', () => {
    sidebar.classList.remove('open');
    sidebarOverlay.classList.remove('active');
});

// --- Router ---
const pageContainer = document.getElementById('pageContainer');
const navItems = document.querySelectorAll('.nav-item');

function navigateTo(page) {
    window.location.hash = `#/${page}`;
}

function parseQueryParams(hash) {
    const qIndex = hash.indexOf('?');
    if (qIndex === -1) return {};
    const params = {};
    const searchStr = hash.substring(qIndex + 1);
    searchStr.split('&').forEach(pair => {
        const [key, val] = pair.split('=');
        params[decodeURIComponent(key)] = decodeURIComponent(val || '');
    });
    return params;
}

function handleRoute() {
    const hash = window.location.hash || '#/';
    const cleanHash = hash.split('?')[0];
    const parts = cleanHash.replace('#/', '').split('/');
    const page = parts[0] || 'dashboard';
    const subId = parts[1] || null;
    const queryParams = parseQueryParams(hash);

    // Update nav active state
    navItems.forEach(item => {
        item.classList.toggle('active', item.dataset.page === page);
    });

    // Close mobile sidebar
    sidebar.classList.remove('open');
    sidebarOverlay.classList.remove('active');

    // Re-animate page
    pageContainer.style.animation = 'none';
    pageContainer.offsetHeight; // trigger reflow
    pageContainer.style.animation = 'fadeIn 0.35s ease';

    // Route to page
    switch (page) {
        case 'dashboard':
            renderDashboard(pageContainer);
            break;
        case 'clients':
            renderClients(pageContainer);
            break;
        case 'transaction':
            renderTransaction(pageContainer, queryParams);
            break;
        case 'history':
            if (subId) {
                // View specific transaction
                viewTransactionDetail(parseInt(subId));
            } else {
                renderHistory(pageContainer);
            }
            break;
        case 'products':
            renderProducts(pageContainer);
            break;
        default:
            renderDashboard(pageContainer);
    }
}

window.addEventListener('hashchange', handleRoute);
window.addEventListener('load', handleRoute);
