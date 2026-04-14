// =============================================
// Meters Management Module
// =============================================
let metersCache = [];
let activeUpload = null; // State for background upload

async function renderMeters(container) {
    container.innerHTML = `
        <div class="page-header">
            <div>
                <h1><i class="ph ph-cpu"></i> Meters Tracking</h1>
                <p>Manage individual meter units by serial number</p>
            </div>
            <div>
                <button class="btn btn-secondary" id="deliverSelectedBtn" onclick="openDeliverMetersModal()" style="display:none">
                    <i class="ph ph-truck"></i> Deliver Selected (<span id="selectedCount">0</span>)
                </button>
                <button class="btn btn-ghost" onclick="openMeterTypesModal()" title="Manage Meter Types">
                    <i class="ph ph-tag"></i> Meter Types
                </button>
                <button class="btn btn-outline" onclick="openDeliverExcelModal()">
                    <i class="ph ph-paper-plane-tilt"></i> Deliver from Excel
                </button>
                <button class="btn btn-outline" onclick="openReceiveExcelModal()">
                    <i class="ph ph-file-xls"></i> Receive from Excel
                </button>
                <button class="btn btn-outline" onclick="downloadMetersData()">
                    <i class="ph ph-download-simple"></i> Download Data
                </button>
                <button class="btn btn-primary" onclick="openReceiveMeterModal()">
                    <i class="ph ph-plus"></i> Receive New Meter
                </button>
            </div>
        </div>
        <div id="globalUploadProgressArea" class="mb-2" style="display:none">
            <div class="card" style="border-left: 4px solid var(--teal);">
                <div class="card-body" style="padding: 1rem;">
                    <div class="flex-between mb-1">
                        <div>
                            <strong id="uploadStatusTitle"><i class="ph ph-spinner ph-spin"></i> Processing Upload...</strong>
                            <div class="text-muted" style="font-size: 0.75rem" id="uploadStatusText">Starting Batch...</div>
                        </div>
                        <div style="font-weight: 800; color: var(--teal);" id="uploadPercentText">0%</div>
                    </div>
                    <div style="background: var(--bg-input); height: 8px; border-radius: 4px; overflow: hidden;">
                        <div id="uploadProgressBar" style="background: var(--teal); height: 100%; width: 0%; transition: width 0.3s ease;"></div>
                    </div>
                </div>
            </div>
        </div>

        <div id="meterSummaryArea" class="mb-2" style="display:none">
            <div class="card">
                <div class="card-body" style="padding: 1rem;">
                    <h3 style="font-size: 0.9rem; margin-bottom: 0.75rem; color: var(--text-muted);">
                        <i class="ph ph-chart-pie"></i> Available Stock by Type / إجمالي المتوفر حسب النوع
                    </h3>
                    <div id="meterSummaryStats" style="display: flex; flex-wrap: wrap; gap: 1rem;">
                        <!-- Summary items injected here -->
                    </div>
                </div>
            </div>
        </div>

        <div class="card mb-2">
            <div class="card-body">
                <div class="form-row">
                    <div class="search-bar">
                        <i class="ph ph-magnifying-glass"></i>
                        <input type="text" id="meterSearch" placeholder="Search serial, project, or name..." oninput="filterMeters()">
                    </div>
                    <div class="form-group">
                        <select id="meterStatusFilter" onchange="filterMeters()">
                        <option value="">All Statuses</option>
                        <option value="Available" selected>Available</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Defective">Defective / تالف</option>
                    </select>
                    </div>
                </div>
            </div>
        </div>

        <div class="card">
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th style="width: 40px;"><input type="checkbox" id="selectAllMeters" onchange="toggleSelectAllMeters(this)"></th>
                            <th>Serial Number</th>
                            <th>Meter Type</th>
                            <th>Reception #</th>
                            <th>Date</th>
                            <th>Status</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody id="metersTableBody">
                        <tr><td colspan="7" class="empty-state"><p>Loading meters...</p></td></tr>
                    </tbody>
                </table>
            </div>
        </div>
    `;

    loadMeters();
}

async function loadMeters() {
    try {
        const status = document.getElementById('meterStatusFilter').value;
        const search = document.getElementById('meterSearch').value;
        
        metersCache = await API.getMeters({ status, search });
        renderMetersTable();
    } catch (err) {
        showToast('Error loading meters: ' + err.message, 'error');
    }
}

function filterMeters() {
    loadMeters();
}

function renderMetersTable() {
    const tbody = document.getElementById('metersTableBody');
    if (metersCache.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><p>No meters found</p></td></tr>';
        return;
    }

    tbody.innerHTML = metersCache.map(m => `
        <tr class="${selectedMeterIds.includes(m.id) ? 'selected-row' : ''}">
            <td>
                ${m.status === 'Available' ? `<input type="checkbox" class="meter-checkbox" value="${m.id}" ${selectedMeterIds.includes(m.id) ? 'checked' : ''} onchange="toggleMeterSelection(${m.id}, this)">` : '—'}
            </td>
            <td><strong>${escapeHtml(m.serial_number)}</strong></td>
            <td>${escapeHtml(m.product_name)}</td>
            <td>${escapeHtml(m.reception_number)}</td>
            <td>${new Date(m.reception_date).toLocaleDateString('en-GB')}</td>
            <td>
                <span class="badge ${m.status === 'Available' ? 'badge-receive' : (m.status === 'Defective' ? 'badge-defective' : 'badge-deliver')}">
                    ${m.status}
                </span>
            </td>
            <td>
                <div class="btn-group">
                    <button class="btn btn-ghost btn-sm" onclick="viewMeterDetails(${m.id})" title="Details">
                        <i class="ph ph-eye"></i>
                    </button>
                    ${m.status === 'Available' ? `
                        <button class="btn btn-ghost btn-sm text-danger" onclick="confirmDeleteMeter(${m.id})" title="Delete">
                            <i class="ph ph-trash"></i>
                        </button>
                    ` : ''}
                </div>
            </td>
        </tr>
    `).join('');
    updateSelectedCount();
    updateMeterSummary();
    restoreUploadProgressUI();
}

function restoreUploadProgressUI() {
    if (activeUpload) {
        showUploadProgressUI(true);
        updateProgressBar(activeUpload.lastPercent || 0, activeUpload.lastStatus || 'Resuming...');
    }
}

function updateMeterSummary() {
    const summaryArea = document.getElementById('meterSummaryArea');
    const statsContainer = document.getElementById('meterSummaryStats');
    if (!summaryArea || !statsContainer) return;

    // We calculate from ALL loaded meters that are 'Available' or 'Defective'
    const availableMeters = metersCache.filter(m => m.status === 'Available');
    const defectiveMeters = metersCache.filter(m => m.status === 'Defective');
    
    if (availableMeters.length === 0 && defectiveMeters.length === 0) {
        summaryArea.style.display = 'none';
        return;
    }

    const counts = {};
    availableMeters.forEach(m => {
        counts[m.product_name] = counts[m.product_name] || { available: 0, defective: 0 };
        counts[m.product_name].available++;
    });
    defectiveMeters.forEach(m => {
        counts[m.product_name] = counts[m.product_name] || { available: 0, defective: 0 };
        counts[m.product_name].defective++;
    });

    summaryArea.style.display = 'block';
    statsContainer.innerHTML = Object.entries(counts).map(([name, data]) => `
        <div style="background: var(--bg); padding: 0.75rem 1rem; border-radius: var(--radius-sm); border: 1px solid var(--border-light); min-width: 180px; flex: 1;">
            <div style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 4px;">${escapeHtml(name)}</div>
            <div style="display:flex; justify-content:space-between; align-items:baseline;">
                <div style="font-size: 1.15rem; font-weight: 800; color: var(--teal);">${data.available} <small style="font-size: 0.65rem; color: var(--text-muted); font-weight: 400;">Avail</small></div>
                ${data.defective > 0 ? `<div style="font-size: 1rem; font-weight: 700; color: #d69e2e;">${data.defective} <small style="font-size: 0.65rem; color: var(--text-muted); font-weight: 400;">Defect</small></div>` : ''}
            </div>
        </div>
    `).join('');
}

let selectedMeterIds = [];

function toggleMeterSelection(id, checkbox) {
    if (checkbox.checked) {
        if (!selectedMeterIds.includes(id)) selectedMeterIds.push(id);
    } else {
        selectedMeterIds = selectedMeterIds.filter(x => x !== id);
    }
    updateSelectedCount();
}

function toggleSelectAllMeters(checkbox) {
    const checkboxes = document.querySelectorAll('.meter-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = checkbox.checked;
        const id = parseInt(cb.value);
        if (checkbox.checked) {
            if (!selectedMeterIds.includes(id)) selectedMeterIds.push(id);
        } else {
            selectedMeterIds = selectedMeterIds.filter(x => x !== id);
        }
    });
    updateSelectedCount();
}

function updateSelectedCount() {
    const btn = document.getElementById('deliverSelectedBtn');
    const countSpan = document.getElementById('selectedCount');
    if (btn && countSpan) {
        countSpan.textContent = selectedMeterIds.length;
        btn.style.display = selectedMeterIds.length > 0 ? 'inline-flex' : 'none';
    }
}

async function openDeliverMetersModal() {
    if (selectedMeterIds.length === 0) return;

    try {
        const clients = await API.getClients();
        const selectedMeters = metersCache.filter(m => selectedMeterIds.includes(m.id));

        const bodyHtml = `
            <div class="mb-2">
                <strong>Delivering ${selectedMeterIds.length} meters:</strong>
                <div class="meter-tags mt-1">
                    ${selectedMeters.map(m => `<span class="badge badge-category">${escapeHtml(m.serial_number)}</span>`).join(' ')}
                </div>
            </div>
            <form id="deliverMetersForm" onsubmit="handleDeliverMeters(event)">
                <div class="form-group mb-1">
                    <label>Assign to Client <span class="required">*</span></label>
                    <select id="delClient" required>
                        <option value="" disabled selected>Select client...</option>
                        ${clients.map(c => `<option value="${c.id}">${escapeHtml(c.name)} ${c.company ? '— ' + escapeHtml(c.company) : ''}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group mb-2">
                    <label>Delivery Notes</label>
                    <textarea id="delNotes" placeholder="e.g. Project reference, site location..."></textarea>
                </div>
                <button type="submit" class="btn btn-secondary btn-block">Confirm Batch Delivery</button>
            </form>
        `;
        openModal('Batch Meter Delivery', bodyHtml);
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function handleDeliverMeters(e) {
    e.preventDefault();
    const data = {
        ids: selectedMeterIds,
        client_id: parseInt(document.getElementById('delClient').value),
        notes: document.getElementById('delNotes').value.trim(),
    };

    try {
        const client = await API.getClients().then(list => list.find(c => c.id === data.client_id));
        const selectedMeters = metersCache.filter(m => selectedMeterIds.includes(m.id));
        
        // Generate Excel before the API request to preserve browser interaction token
        try {
            await generateMeterDeliveryExcel(client, selectedMeters, data.notes);
        } catch (e) {
            console.error('Meter Excel error:', e);
        }

        await API.deliverMeters(data);
        showToast(`Successfully delivered ${selectedMeterIds.length} meters!`);
        selectedMeterIds = [];
        closeModal();
        loadMeters();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function openReceiveMeterModal() {
    try {
        const products = await API.getProducts();
        const meterProducts = products.filter(p => p.category === 'Meters' || p.name.toUpperCase().includes('METER'));

        const bodyHtml = `
            <form id="receiveMeterForm" onsubmit="handleReceiveMeter(event)">
                <div class="form-group mb-1">
                    <label>Meter Type <span class="required">*</span></label>
                    <select id="mProduct" required>
                        <option value="" disabled selected>Select meter type...</option>
                        ${meterProducts.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group mb-1">
                    <label>Serial Number <span class="required">*</span></label>
                    <input type="text" id="mSerial" placeholder="e.g. 24001234" required>
                </div>
                <div class="form-grid mb-1">
                    <div class="form-group">
                        <label>Reception Date</label>
                        <input type="date" id="mDate" value="${new Date().toISOString().split('T')[0]}">
                    </div>
                    <div class="form-group">
                        <label>Reception # (Optional)</label>
                        <input type="text" id="mReceptionNum" placeholder="e.g. REC-99">
                    </div>
                </div>
                <div class="form-group mb-2">
                    <label>Notes</label>
                    <textarea id="mNotes" placeholder="Additional details..."></textarea>
                </div>
                <button type="submit" class="btn btn-primary btn-block">Register Reception</button>
            </form>
        `;
        openModal('Receive New Meter', bodyHtml);
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function handleReceiveMeter(e) {
    if (activeUpload) { alert('An upload is already in progress. Please wait.'); return; }
    e.preventDefault();
    const data = {
        product_id: parseInt(document.getElementById('mProduct').value),
        serial_numbers: [document.getElementById('mSerial').value.trim()],
        reception_date: document.getElementById('mDate').value,
        reception_number: document.getElementById('mReceptionNum').value.trim(),
        notes: document.getElementById('mNotes').value.trim(),
    };

    try {
        const { transaction_id } = await API.bulkInitMeters({
            product_id: data.product_id,
            reception_date: data.reception_date,
            reception_number: data.reception_number,
            notes: data.notes,
            total_count: 1
        });
        await API.bulkAppendMeters({
            transaction_id,
            product_id: data.product_id,
            serial_numbers: data.serial_numbers,
            reception_date: data.reception_date,
            reception_number: data.reception_number
        });
        showToast('Meter registered successfully!');
        closeModal();
        loadMeters();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

// =============================================
// Excel Reception Logic
// =============================================
async function openReceiveExcelModal() {
    if (activeUpload) { 
        alert('An upload is currently running in the background. Please wait for it to complete.'); 
        return; 
    }
    try {
        const products = await API.getProducts();
        const meterProducts = products.filter(p => p.category === 'Meters' || p.name.toUpperCase().includes('METER'));

        const bodyHtml = `
            <form id="receiveExcelForm" onsubmit="handleReceiveExcelSubmission(event)">
                <div class="form-group mb-1">
                    <label>Reception Type <span class="required">*</span></label>
                    <div style="display: flex; gap: 1rem; margin-top: 5px;">
                        <label style="cursor:pointer; display:flex; align-items:center; gap:5px;">
                            <input type="radio" name="xlType" value="New" checked onchange="updateReceptionTypeNote(this.value)"> New Stock (Storekeeper)
                        </label>
                        <label style="cursor:pointer; display:flex; align-items:center; gap:5px;">
                            <input type="radio" name="xlType" value="Defective" onchange="updateReceptionTypeNote(this.value)"> Defective Return (Client)
                        </label>
                    </div>
                    <div id="receptionTypeNote" style="margin-top:8px; padding: 8px 12px; border-radius: 6px; font-size:0.8rem; background: var(--bg-input); color: var(--text-muted); display:none;">
                        ⚠️ The system will <strong>check each serial number</strong>:<br>
                        &bull; If <strong>found</strong> in stock → its status will be updated to <span style="color:#c05700;font-weight:700;">Defective</span>.<br>
                        &bull; If <strong>not found</strong> → it will be <em>added as a new Defective meter</em> using the selected type below.
                    </div>
                </div>
                <div class="form-group mb-1">
                    <label>Meter Type <span class="required">*</span></label>
                    <select id="xlProduct" required>
                        <option value="" disabled selected>Select meter type...</option>
                        ${meterProducts.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
                    </select>
                </div>
                <div class="form-grid mb-1">
                    <div class="form-group">
                        <label>Expected Quantity <span class="required">*</span></label>
                        <input type="number" id="xlQty" placeholder="e.g. 50" required min="1">
                    </div>
                    <div class="form-group">
                        <label>Reception Date</label>
                        <input type="date" id="xlDate" value="${new Date().toISOString().split('T')[0]}">
                    </div>
                </div>
                <div class="form-group mb-1">
                    <label>Reception # (Optional)</label>
                    <input type="text" id="xlRef" placeholder="e.g. REC-500">
                </div>
                <div class="form-group mb-1">
                    <label>Excel File (Serial Numbers) <span class="required">*</span></label>
                    <input type="file" id="xlFile" accept=".xlsx, .xls" required onchange="handleExcelPreview(this)">
                    <p class="text-muted" style="font-size:0.75rem; margin-top:4px">
                        * System will check the first column for "Serial Number" header or start from the first row.
                    </p>
                </div>
                <div id="xlPreviewArea" class="mb-2" style="display:none">
                    <div class="alert alert-info" style="font-size:0.85rem">
                        <i class="ph ph-info"></i> <span id="xlPreviewMsg">Analyzing file...</span>
                    </div>
                </div>
                <button type="submit" class="btn btn-primary btn-block" id="xlSubmitBtn" disabled>
                    Validate & Upload
                </button>
            </form>
        `;
        openModal('Import Meters from Excel', bodyHtml);
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

// =============================================
// Deliver from Excel Modal
// =============================================
let deliverParsedSerials = [];

async function openDeliverExcelModal() {
    try {
        const clients = await API.getClients();

        const bodyHtml = `
            <form id="deliverExcelForm" onsubmit="handleDeliverExcelSubmission(event)">

                <div class="form-group mb-1">
                    <label>Assign to Client تسليم إلى <span class="required">*</span></label>
                    <select id="dxlClient" required>
                        <option value="" disabled selected>Select client...</option>
                        ${clients.map(c => `<option value="${c.id}">${escapeHtml(c.name)}${c.company ? ' — ' + escapeHtml(c.company) : ''}</option>`).join('')}
                    </select>
                </div>

                <div class="form-group mb-1">
                    <label>Excel File (Serial Numbers) <span class="required">*</span></label>
                    <input type="file" id="dxlFile" accept=".xlsx,.xls" required onchange="handleDeliverExcelPreview(this)">
                    <p class="text-muted" style="font-size:0.75rem; margin-top:4px">
                        * First column must contain serial numbers (header row is auto-skipped).
                    </p>
                </div>

                <div id="dxlPreviewArea" class="mb-1" style="display:none">
                    <div class="alert alert-info" style="font-size:0.85rem">
                        <i class="ph ph-info"></i> <span id="dxlPreviewMsg">Analyzing file...</span>
                    </div>
                </div>

                <div class="form-group mb-2">
                    <label>Delivery Notes ملاحظات</label>
                    <textarea id="dxlNotes" placeholder="Optional notes..."></textarea>
                </div>

                <button type="submit" class="btn btn-secondary btn-block" id="dxlSubmitBtn" disabled>
                    <i class="ph ph-paper-plane-tilt"></i> Validate & Deliver
                </button>
            </form>
        `;
        openModal('Deliver Meters from Excel / تسليم عدادات من ملف إكسل', bodyHtml);
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function handleDeliverExcelPreview(input) {
    const file = input.files[0];
    const previewArea = document.getElementById('dxlPreviewArea');
    const msg = document.getElementById('dxlPreviewMsg');
    const submitBtn = document.getElementById('dxlSubmitBtn');

    if (!file) {
        previewArea.style.display = 'none';
        submitBtn.disabled = true;
        return;
    }

    previewArea.style.display = 'block';
    msg.textContent = 'Parsing Excel file...';
    submitBtn.disabled = true;

    try {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        const ws = workbook.worksheets[0];
        const serials = [];

        ws.eachRow((row, rowNumber) => {
            const rawVal = row.getCell(1).value;
            if (!rawVal) return;
            const val = rawVal.toString().trim();
            // Skip header row if it's text
            if (rowNumber === 1 && (val.toLowerCase().includes('serial') || val.toLowerCase().includes('number') || isNaN(val))) return;
            if (val) serials.push(val);
        });

        deliverParsedSerials = Array.from(new Set(serials));
        msg.innerHTML = `Found <strong>${deliverParsedSerials.length}</strong> unique serial numbers. Ready to validate & deliver.`;
        submitBtn.disabled = deliverParsedSerials.length === 0;
    } catch (err) {
        msg.innerHTML = `<span class="text-danger">Error parsing file: ${err.message}</span>`;
    }
}

async function handleDeliverExcelSubmission(e) {
    e.preventDefault();
    if (deliverParsedSerials.length === 0) {
        showToast('No serial numbers found', 'warning');
        return;
    }

    const clientId = parseInt(document.getElementById('dxlClient').value);
    const notes   = document.getElementById('dxlNotes').value.trim();
    const btn     = document.getElementById('dxlSubmitBtn');

    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Processing...';

    try {
        const clients = await API.getClients();
        const client  = clients.find(c => c.id === clientId);

        const result = await API.bulkDeliverMeters({
            serial_numbers: deliverParsedSerials,
            client_id: clientId,
            notes
        });

        // Generate Excel receipt for successfully delivered meters
        if (result.results.delivered.length > 0 && client) {
            try {
                await generateDeliverExcelReceipt(client, result.results.delivered, notes, result.transaction_id);
            } catch (excelErr) {
                console.error('Excel receipt error:', excelErr);
            }
        }

        closeModal();
        loadMeters();
        deliverParsedSerials = [];

        // Show detailed result summary
        const d = result.results.delivered.length;
        const nf = result.results.not_found.length;
        const na = result.results.not_available.length;

        let notAvailableHtml = '';
        if (na > 0) {
            notAvailableHtml = `
                <div style="margin-top:0.75rem; text-align:left; font-size:0.8rem;">
                    <strong style="color:var(--danger);">Skipped (not available):</strong>
                    <div style="max-height:100px; overflow-y:auto; margin-top:4px; padding:6px; background:var(--bg); border-radius:4px;">
                        ${result.results.not_available.map(x => `<div>${escapeHtml(x.sn)} — <span style="color:#c05700">${x.status}</span></div>`).join('')}
                    </div>
                </div>`;
        }
        let notFoundHtml = '';
        if (nf > 0) {
            notFoundHtml = `
                <div style="margin-top:0.75rem; text-align:left; font-size:0.8rem;">
                    <strong style="color:var(--danger);">Not found in system:</strong>
                    <div style="max-height:100px; overflow-y:auto; margin-top:4px; padding:6px; background:var(--bg); border-radius:4px;">
                        ${result.results.not_found.map(sn => `<div>${escapeHtml(sn)}</div>`).join('')}
                    </div>
                </div>`;
        }

        openModal('Delivery Complete — Summary', `
            <div style="text-align:center; padding: 1rem 0;">
                <div style="display:flex; justify-content:center; gap:1.5rem; margin-bottom:1rem;">
                    <div style="text-align:center;">
                        <div style="font-size:2rem; font-weight:800; color:var(--teal);">${d}</div>
                        <div style="font-size:0.75rem; color:var(--text-muted);">Delivered ✔</div>
                    </div>
                    <div style="text-align:center;">
                        <div style="font-size:2rem; font-weight:800; color:var(--danger);">${nf}</div>
                        <div style="font-size:0.75rem; color:var(--text-muted);">Not Found</div>
                    </div>
                    <div style="text-align:center;">
                        <div style="font-size:2rem; font-weight:800; color:#c07800;">${na}</div>
                        <div style="font-size:0.75rem; color:var(--text-muted);">Skipped</div>
                    </div>
                </div>
                ${d > 0 ? '<p style="font-size:0.85rem; color:var(--text-muted);">Excel receipt has been downloaded.</p>' : '<p style="color:var(--danger); font-size:0.85rem;">No meters were delivered &mdash; check issues below.</p>'}
                ${notFoundHtml}${notAvailableHtml}
                <button class="btn btn-primary btn-block" style="margin-top:1rem;" onclick="closeModal()">Done</button>
            </div>
        `);

    } catch (err) {
        showToast('Error: ' + err.message, 'error');
        btn.disabled = false;
        btn.innerHTML = '<i class="ph ph-paper-plane-tilt"></i> Validate & Deliver';
    }
}

async function generateDeliverExcelReceipt(client, deliveredSerials, notes, txId) {
    // We need product names — look them up from metersCache or re-fetch
    const allMeters = metersCache.length > 0 ? metersCache : await API.getMeters({});
    const rows = deliveredSerials.map((sn, i) => {
        const m = allMeters.find(x => x.serial_number === sn);
        return [i + 1, sn, m ? m.product_name : '—'];
    });

    await ExcelService.generateReport({
        title:         'Meter Delivery Receipt / إيصال تسليم عدادات',
        filename:      'Meter_Delivery_Excel',
        clientName:    client.name,
        clientCompany: client.company || client.name,
        metaId:        txId ? String(txId) : '',
        docType:       'delivery',
        metadata: [
            { label: 'Document Type / نوع المستند', value: 'Excel Batch Delivery' },
            { label: 'Total Delivered / إجمالي العدادات', value: `${deliveredSerials.length} meters` },
        ],
        headers:      ['#', 'Serial Number / الرقم التسلسلي', 'Meter Type / نوع العداد'],
        rows,
        summaryLabel: `TOTAL METERS DELIVERED: ${deliveredSerials.length} Units`,
        notes:         notes || 'Official handover of meter hardware to client via Excel batch delivery.'
    });
}

function updateReceptionTypeNote(value) {
    const note = document.getElementById('receptionTypeNote');
    if (note) note.style.display = value === 'Defective' ? 'block' : 'none';
}

let parsedSerials = [];

async function handleExcelPreview(input) {
    const file = input.files[0];
    const previewArea = document.getElementById('xlPreviewArea');
    const msg = document.getElementById('xlPreviewMsg');
    const submitBtn = document.getElementById('xlSubmitBtn');
    
    if (!file) {
        previewArea.style.display = 'none';
        submitBtn.disabled = true;
        return;
    }

    previewArea.style.display = 'block';
    msg.textContent = 'Parsing Excel file...';
    submitBtn.disabled = true;

    try {
        const workbook = new ExcelJS.Workbook();
        const buffer = await file.arrayBuffer();
        await workbook.xlsx.load(buffer);
        
        const worksheet = workbook.worksheets[0];
        const serials = [];
        
        worksheet.eachRow((row, rowNumber) => {
            const rawVal = row.getCell(1).value;
            if (!rawVal) return;
            
            const val = rawVal.toString().trim();
            // Skip header if it contains "Serial" or "S/N" or just text in row 1
            if (rowNumber === 1 && (val.toLowerCase().includes('serial') || val.toLowerCase().includes('number') || isNaN(val))) {
                return;
            }
            if (val) serials.push(val);
        });

        parsedSerials = Array.from(new Set(serials)); // Remove internal duplicates
        msg.innerHTML = `Found <strong>${parsedSerials.length}</strong> unique serial numbers in file.`;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Register Reception';
    } catch (err) {
        msg.innerHTML = `<span class="text-danger">Error parsing file: ${err.message}</span>`;
    }
}

app.post('/api/meters/bulk-init', async (req, res) => {
    try {
        const { product_id, reception_date, reception_number, notes, total_count, reception_type } = req.body;
        if (!product_id || !total_count) return res.status(400).json({ error: 'Product and Total Count are required' });

        const typeLabel = reception_type === 'Defective' ? 'Defective Return' : 'New Stock';

        const txResult = await pool.query(
            `INSERT INTO Transactions (client_id, type, transaction_date, notes) 
             VALUES ((SELECT id FROM Clients WHERE name = 'Internal' LIMIT 1), 'Receive', $1, $2) RETURNING id`,
            [reception_date || new Date(), `Meter Reception (${typeLabel}): ${reception_number || 'No Ref'} - ${notes || ''}`]
        );
        const txId = txResult.rows[0].id;

        // Add summary item
        await pool.query(
            'INSERT INTO TransactionItems (transaction_id, product_id, quantity) VALUES ($1, $2, $3)',
            [txId, product_id, total_count]
        );

        res.status(201).json({ transaction_id: txId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/meters/bulk-append', async (req, res) => {
    const client = await pool.connect();
    try {
        const { transaction_id, product_id, serial_numbers, reception_date, reception_number, reception_type } = req.body;
        if (!transaction_id || !product_id || !serial_numbers || !serial_numbers.length) {
            return res.status(400).json({ error: 'Incomplete batch data' });
        }

        await client.query('BEGIN');

        for (const sn of serial_numbers) {
            if (reception_type === 'Defective') {
                // Update existing meter to Defective
                const updateRes = await client.query(
                    `UPDATE Meters 
                     SET status = 'Defective', 
                         notes = COALESCE(notes, '') || ' / Returned as Defective',
                         received_by_tx_id = $1 
                     WHERE serial_number = $2 AND product_id = $3`,
                    [transaction_id, sn, product_id]
                );
                
                if (updateRes.rowCount === 0) {
                    throw new Error(`Serial number "${sn}" not found or mismatch for this product. Defective returns must exist in the system first.`);
                }
            } else {
                // Insert new meter
                await client.query(
                    `INSERT INTO Meters (product_id, serial_number, reception_date, reception_number, received_by_tx_id) 
                     VALUES ($1, $2, $3, $4, $5)`,
                    [product_id, sn, reception_date || new Date(), reception_number || null, transaction_id]
                );
            }
        }

        // Only update product stock for NEW receptions
        if (reception_type !== 'Defective') {
            await client.query('UPDATE Products SET current_stock = current_stock + $1 WHERE id = $2', [serial_numbers.length, product_id]);
        }

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        if (err.code === '23505') return res.status(400).json({ error: `Duplicate serial number detected: ${err.detail}` });
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

async function handleReceiveExcelSubmission(e) {
    e.preventDefault();
    const expectedQty = parseInt(document.getElementById('xlQty').value);
    const productId = parseInt(document.getElementById('xlProduct').value);
    const receptionDate = document.getElementById('xlDate').value;
    const receptionNumber = document.getElementById('xlRef').value.trim();
    const receptionType = document.querySelector('input[name="xlType"]:checked').value;

    if (parsedSerials.length !== expectedQty) {
        alert(`❌ Quantity Mismatch!\nYou entered ${expectedQty} but the file contains ${parsedSerials.length} serial numbers.`);
        return;
    }

    const initialSerials = [...parsedSerials]; // Copy
    closeModal(); // Hide modal immediately to let user work

    startBackgroundUpload(productId, initialSerials, receptionDate, receptionNumber, receptionType);
}

async function startBackgroundUpload(productId, serials, date, ref, type) {
    activeUpload = {
        total: serials.length,
        processed: 0,
        startTime: Date.now()
    };

    showUploadProgressUI(true);
    updateProgressBar(0, `Initializing ${type} Reception...`);

    try {
        const { transaction_id } = await API.bulkInitMeters({
            product_id: productId,
            reception_date: date,
            reception_number: ref,
            notes: type === 'Defective' ? 'Defective Return Report' : 'Batch Excel Import',
            total_count: serials.length,
            reception_type: type
        });

        const chunkSize = 200;
        const totalChunks = Math.ceil(serials.length / chunkSize);

        for (let i = 0; i < totalChunks; i++) {
            const chunk = serials.slice(i * chunkSize, (i + 1) * chunkSize);
            updateProgressBar(
                Math.round((i / totalChunks) * 100), 
                `Uploading ${type} Batch ${i + 1} of ${totalChunks}...`
            );

            await API.bulkAppendMeters({
                transaction_id,
                product_id: productId,
                serial_numbers: chunk,
                reception_date: date,
                reception_number: ref,
                reception_type: type
            });

            activeUpload.processed += chunk.length;
        }

        updateProgressBar(100, 'Finishing up...');
        finishUpload(true, serials.length);
    } catch (err) {
        console.error('Upload Error:', err);
        finishUpload(false, err.message);
    }
}

function showUploadProgressUI(show) {
    const area = document.getElementById('globalUploadProgressArea');
    if (area) area.style.display = show ? 'block' : 'none';
}

function updateProgressBar(percent, text) {
    const bar = document.getElementById('uploadProgressBar');
    const textEl = document.getElementById('uploadStatusText');
    const pctEl = document.getElementById('uploadPercentText');
    
    if (activeUpload) {
        activeUpload.lastPercent = percent;
        activeUpload.lastStatus = text;
    }

    if (bar) bar.style.width = percent + '%';
    if (textEl) textEl.textContent = text;
    if (pctEl) pctEl.textContent = percent + '%';
}

function finishUpload(success, info) {
    activeUpload = null;
    showUploadProgressUI(false);
    loadMeters();

    if (success) {
        openModal('Import Complete', `
            <div style="text-align:center; padding: 1.5rem;">
                <div style="width: 64px; height: 64px; background: var(--success-bg); color: var(--success); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 1.5rem; font-size: 2rem;">
                    <i class="ph-bold ph-check"></i>
                </div>
                <h3>Import Complete!</h3>
                <p style="color: var(--text-muted); margin-bottom: 0.5rem;">
                    Successfully processed <strong>${info}</strong> meter serial numbers.
                </p>
                <p style="color: var(--text-muted); font-size: 0.82rem; margin-bottom: 2rem;">
                    ✔ Existing meters in stock had their status updated to <strong>Defective</strong>.<br>
                    ✔ Serial numbers not previously in the system were <strong>added as new Defective meters</strong>.
                </p>
                <button class="btn btn-primary btn-block" onclick="closeModal()">Great!</button>
            </div>
        `);
    } else {
        alert('❌ Background Upload Failed: ' + info);
    }
}

function viewMeterDetails(id) {
    const m = metersCache.find(x => x.id === id);
    if (!m) return;

    const bodyHtml = `
        <div class="meter-details">
            <div class="detail-row"><strong>Status:</strong> <span class="badge ${m.status === 'Available' ? 'badge-receive' : (m.status === 'Defective' ? 'badge-defective' : 'badge-deliver')}">${m.status}</span></div>
            <div class="detail-row"><strong>Meter Type:</strong> ${escapeHtml(m.product_name)}</div>
            <div class="detail-row"><strong>Serial Number:</strong> ${escapeHtml(m.serial_number)}</div>
            <div class="detail-row"><strong>Reception #:</strong> ${escapeHtml(m.reception_number || '—')}</div>
            <div class="detail-row"><strong>Reception Date:</strong> ${new Date(m.reception_date).toLocaleString()}</div>
            <hr class="my-1">
            ${m.status === 'Delivered' ? `
                <div class="detail-row"><strong>Delivered To:</strong> ${escapeHtml(m.client_name)}</div>
                <div class="detail-row"><strong>Delivered At:</strong> ${new Date(m.delivered_at).toLocaleString()}</div>
                <div class="detail-row"><strong>Delivery Notes:</strong> ${escapeHtml(m.delivery_notes || '—')}</div>
            ` : `
                <div class="detail-row"><strong>Notes:</strong> ${escapeHtml(m.notes || 'No notes available')}</div>
            `}
        </div>
    `;
    openModal('Meter Information', bodyHtml);
}

function confirmDeleteMeter(id) {
    if (confirm('Are you sure you want to delete this meter? This will also decrease the product stock.')) {
        API.deleteMeter(id).then(() => {
            showToast('Meter deleted');
            loadMeters();
        }).catch(err => showToast(err.message, 'error'));
    }
}
async function generateMeterDeliveryExcel(client, meters) {
    const isReception = !client || client.name === 'Internal';

    await ExcelService.generateReport({
        title:         isReception
            ? 'Meter Reception Report / سجل استلام عدادات'
            : 'Meter Delivery Receipt / إيصال تسليم عدادات',
        filename:      isReception ? 'Meter_Reception' : 'Meter_Delivery',
        clientName:    client ? client.name    : 'Internal Warehouse',
        clientCompany: client ? (client.company || client.name || '—') : '—',
        docType:       isReception ? 'reception' : 'delivery',
        metadata: [
            { label: 'Document Type / نوع المستند', value: isReception ? 'Meter Reception Record' : 'Meter Delivery Receipt' },
            { label: 'Total Units / إجمالي الوحدات', value: `${meters.length} meters` },
        ],
        headers:      ['#', 'Serial Number / الرقم التسلسلي', 'Meter Type / نوع العداد'],
        rows:          meters.map((m, i) => [i + 1, m.serial_number, m.product_name]),
        summaryLabel: `TOTAL METERS / إجمالي العدادات: ${meters.length} Units`,
        notes:         isReception
            ? 'Official reception of meter hardware into inventory system.'
            : 'Official handover of meter hardware to client / maintenance team.'
    });
}

async function downloadMetersData() {
    if (!metersCache || metersCache.length === 0) {
        showToast('No data to download', 'warning');
        return;
    }

    const headers = ['#', 'Serial Number', 'Meter Type', 'Reception #', 'Date', 'Status', 'Client / Location'];
    const rows = metersCache.map((m, i) => [
        i + 1,
        m.serial_number,
        m.product_name,
        m.reception_number || '—',
        new Date(m.reception_date).toLocaleDateString('en-GB'),
        m.status,
        m.status === 'Delivered' ? (m.client_name || '—') : (m.reception_number || 'Warehouse')
    ]);

    await ExcelService.generateReport({
        title: 'Meters Inventory Report / تقرير مخزون العدادات',
        filename: 'Meters_Inventory_Export',
        clientName: 'System Export',
        clientCompany: 'Anwar Almajed United',
        docType: 'reception', // Use teal theme
        metadata: [
            { label: 'Export Date / تاريخ التصدير', value: new Date().toLocaleString() },
            { label: 'Filter Status / حالة الفلتر', value: document.getElementById('meterStatusFilter').value || 'All' },
            { label: 'Records Count / عدد السجلات', value: metersCache.length }
        ],
        headers: headers,
        rows: rows,
        summaryLabel: `TOTAL RECORDED UNITS: ${metersCache.length}`,
        notes: 'This report contains the filtered list of meters from the management system.'
    });
}

// =============================================
// METER TYPES MANAGEMENT MODAL
// =============================================
async function openMeterTypesModal() {
    openModal('Meter Types Management / إدارة أنواع العدادات', '<div class="loading-spinner"><div class="spinner"></div></div>');
    await refreshMeterTypesModal();
}

async function refreshMeterTypesModal() {
    try {
        const products   = await API.getProducts();
        const meterTypes = products.filter(p => p.category === 'Meters' || p.name.toUpperCase().includes('METER'));

        const rows = meterTypes.length === 0
            ? `<tr><td colspan="4" class="empty-state"><p>No meter types found. Add one above.</p></td></tr>`
            : meterTypes.map((p, i) => `
                <tr id="mtype-row-${p.id}">
                    <td style="color:var(--text-muted); font-size:0.85rem;">${i + 1}</td>
                    <td>
                        <div id="mtype-view-${p.id}" style="display:flex; align-items:center; gap:0.5rem;">
                            <i class="ph ph-cpu" style="color:var(--teal);"></i>
                            <strong>${escapeHtml(p.name)}</strong>
                        </div>
                        <div id="mtype-edit-${p.id}" style="display:none;">
                            <input type="text" id="mtype-input-${p.id}" value="${escapeHtml(p.name)}"
                                style="width:100%; font-size:0.9rem;"
                                onkeydown="if(event.key==='Enter') saveMeterTypeEdit(${p.id}); if(event.key==='Escape') cancelMeterTypeEdit(${p.id});">
                        </div>
                    </td>
                    <td style="text-align:center;">
                        <span style="font-weight:700; color:${(p.current_stock ?? 0) > 0 ? 'var(--teal)' : 'var(--text-muted)'}">
                            ${p.current_stock ?? 0}
                        </span>
                    </td>
                    <td>
                        <div class="btn-group" style="justify-content:center;" id="mtype-actions-${p.id}">
                            <button class="btn btn-ghost btn-sm" onclick="editMeterTypeInline(${p.id})" title="Edit">
                                <i class="ph ph-pencil-simple"></i>
                            </button>
                            <button class="btn btn-ghost btn-sm text-danger" onclick="confirmDeleteMeterType(${p.id}, '${escapeHtml(p.name)}')" title="Delete">
                                <i class="ph ph-trash"></i>
                            </button>
                        </div>
                        <div class="btn-group" style="justify-content:center; display:none;" id="mtype-save-btns-${p.id}">
                            <button class="btn btn-primary btn-sm" onclick="saveMeterTypeEdit(${p.id})">
                                <i class="ph-bold ph-check"></i> Save
                            </button>
                            <button class="btn btn-ghost btn-sm" onclick="cancelMeterTypeEdit(${p.id})">
                                <i class="ph ph-x"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('');

        const bodyHtml = `
            <div style="margin-bottom:1rem;">
                <div style="display:flex; gap:0.5rem; align-items:center;">
                    <input type="text" id="newMeterTypeName"
                        placeholder="New meter type name..."
                        style="flex:1;"
                        onkeydown="if(event.key==='Enter') saveMeterType()">
                    <button class="btn btn-primary" onclick="saveMeterType()">
                        <i class="ph-bold ph-plus"></i> Add
                    </button>
                </div>
            </div>

            <div style="border-radius:var(--radius); overflow:hidden; border:1px solid var(--border-light);">
                <table>
                    <thead>
                        <tr>
                            <th style="width:40px;">#</th>
                            <th>Meter Type Name / نوع العداد</th>
                            <th style="text-align:center; width:90px;">In Stock</th>
                            <th style="text-align:center; width:120px;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>

            <p class="text-muted" style="font-size:0.75rem; margin-top:0.75rem;">
                <i class="ph ph-info"></i>
                Types with recorded stock or transactions cannot be deleted.
            </p>
        `;

        const modalBody = document.querySelector('.modal-body');
        if (modalBody) {
            modalBody.innerHTML = bodyHtml;
            const inp = document.getElementById('newMeterTypeName');
            if (inp) inp.focus();
        }
    } catch (err) {
        showToast('Error loading meter types: ' + err.message, 'error');
    }
}

async function saveMeterType() {
    const inp  = document.getElementById('newMeterTypeName');
    const name = inp ? inp.value.trim() : '';
    if (!name) { showToast('Please enter a meter type name', 'warning'); return; }

    try {
        await API.createProduct({ name, category: 'Meters' });
        showToast(`"${name}" added!`, 'success');
        if (inp) inp.value = '';
        await refreshMeterTypesModal();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

function editMeterTypeInline(id) {
    document.getElementById(`mtype-view-${id}`).style.display    = 'none';
    document.getElementById(`mtype-edit-${id}`).style.display    = 'block';
    document.getElementById(`mtype-actions-${id}`).style.display = 'none';
    document.getElementById(`mtype-save-btns-${id}`).style.display = 'flex';
    const inp = document.getElementById(`mtype-input-${id}`);
    if (inp) { inp.focus(); inp.select(); }
}

function cancelMeterTypeEdit(id) {
    document.getElementById(`mtype-view-${id}`).style.display    = 'flex';
    document.getElementById(`mtype-edit-${id}`).style.display    = 'none';
    document.getElementById(`mtype-actions-${id}`).style.display = 'flex';
    document.getElementById(`mtype-save-btns-${id}`).style.display = 'none';
}

async function saveMeterTypeEdit(id) {
    const name = document.getElementById(`mtype-input-${id}`)?.value.trim();
    if (!name) { showToast('Name cannot be empty', 'warning'); return; }

    try {
        await API.updateProduct(id, { name, category: 'Meters' });
        showToast('Updated!', 'success');
        await refreshMeterTypesModal();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function confirmDeleteMeterType(id, name) {
    try {
        const products = await API.getProducts();
        const product  = products.find(p => p.id === id);

        if (product && ((product.current_stock ?? 0) > 0 || (product.total_received ?? 0) > 0)) {
            openModal('⚠️ Cannot Delete', `
                <div style="text-align:center; padding:1.5rem 1rem;">
                    <i class="ph ph-warning" style="font-size:3rem; color:var(--warning);"></i>
                    <h3 style="margin:1rem 0 0.5rem;">Type Is In Use</h3>
                    <p style="color:var(--text-muted);">
                        <strong>"${escapeHtml(name)}"</strong> has
                        <strong>${product.current_stock ?? 0}</strong> units currently in stock
                        and <strong>${product.total_received ?? 0}</strong> total recorded receipts.<br><br>
                        Transfer or delete all meters of this type before removing it.
                    </p>
                    <button class="btn btn-outline btn-block" style="margin-top:1rem;" onclick="openMeterTypesModal()">
                        ← Back to Types
                    </button>
                </div>
            `);
            return;
        }

        if (!confirm(`Delete meter type "${name}"? This cannot be undone.`)) return;

        await API.deleteProduct(id);
        showToast(`"${name}" deleted.`, 'success');
        await refreshMeterTypesModal();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}
