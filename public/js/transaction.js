// =============================================
// New Transaction Page
// =============================================
let txItems = [];
let productsCache = [];
let clientsCache = [];

async function renderTransaction(container, queryParams) {
    txItems = [];

    container.innerHTML = `
        <div class="page-header">
            <h1><i class="ph ph-swap"></i> New Transaction</h1>
            <p>Create a new receive or deliver transaction</p>
        </div>

        <div class="card mb-2">
            <div class="card-header">
                <h2><i class="ph ph-gear"></i> Transaction Details</h2>
            </div>
            <div class="card-body">
                <div class="form-grid">
                    <div class="form-group" style="grid-column: span 2;">
                        <label>Client <span class="required">*</span></label>
                        <select id="txClientSelect">
                            <option value="" disabled selected>Loading clients...</option>
                        </select>
                    </div>
                </div>

                <div class="mt-2">
                    <label class="mb-1" style="font-weight:600;font-size:0.85rem;display:block">Transaction Type <span class="required">*</span></label>
                    <div class="type-selector">
                        <label class="type-option">
                            <input type="radio" name="txType" value="Receive" checked>
                            <div class="type-label" data-type="receive">
                                <i class="ph ph-download-simple"></i> Receive
                            </div>
                        </label>
                        <label class="type-option">
                            <input type="radio" name="txType" value="Deliver">
                            <div class="type-label" data-type="deliver">
                                <i class="ph ph-upload-simple"></i> Deliver
                            </div>
                        </label>
                    </div>
                </div>

                <div class="form-group mt-2">
                    <label>Notes</label>
                    <textarea id="txNotes" placeholder="Optional transaction notes..."></textarea>
                </div>
            </div>
        </div>

        <div class="card mb-2">
            <div class="card-header">
                <h2><i class="ph ph-package"></i> Products</h2>
            </div>
            <div class="card-body">
                <div class="add-item-row">
                    <div class="form-group">
                        <label>Product</label>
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

        <button class="btn btn-submit" onclick="submitTransaction()">
            <i class="ph-bold ph-check-circle"></i> Save & Export Invoice
        </button>
    `;

    // Load clients and products
    try {
        const [clients, products] = await Promise.all([
            API.getClients(),
            API.getProducts(),
        ]);

        clientsCache = clients;
        productsCache = products;

        const clientSelect = document.getElementById('txClientSelect');
        clientSelect.innerHTML = '<option value="" disabled selected>Select client...</option>' +
            clients.map(c => `<option value="${c.id}">${escapeHtml(c.name)}${c.company ? ' — ' + escapeHtml(c.company) : ''}</option>`).join('');

        // Pre-select client if passed via query
        if (queryParams && queryParams.client) {
            clientSelect.value = queryParams.client;
        }

        const productSelect = document.getElementById('txProductSelect');
        productSelect.innerHTML = '<option value="" disabled selected>Select product...</option>' +
            products.map(p => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');

    } catch (err) {
        showToast('Error loading data: ' + err.message, 'error');
    }
}

function addTxItem() {
    const productSelect = document.getElementById('txProductSelect');
    const qtyInput = document.getElementById('txQuantity');

    const productId = parseInt(productSelect.value);
    const quantity = parseInt(qtyInput.value);

    if (!productId) { showToast('Please select a product', 'warning'); return; }
    if (!quantity || quantity < 1) { showToast('Please enter a valid quantity', 'warning'); return; }

    const product = productsCache.find(p => p.id === productId);
    if (!product) return;

    const existing = txItems.find(i => i.product_id === productId);
    if (existing) {
        existing.quantity += quantity;
    } else {
        txItems.push({
            product_id: productId,
            product_name: product.name,
            quantity: quantity,
        });
    }

    productSelect.selectedIndex = 0;
    qtyInput.value = 1;
    renderTxItems();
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
    const clientId = parseInt(document.getElementById('txClientSelect').value);
    const txType = document.querySelector('input[name="txType"]:checked').value;
    const notes = document.getElementById('txNotes').value.trim();

    if (!clientId) { showToast('Please select a client', 'warning'); return; }
    if (txItems.length === 0) { showToast('Please add at least one product', 'warning'); return; }

    try {
        // CRITICAL: Generate Excel FIRST before async network request so browser doesn't drop the interaction token
        const client = clientsCache.find(c => c.id === clientId);
        try {
            await generateExcelInvoice(null, client, txType, txItems, notes);
        } catch(e) { console.error('Excel bg error:', e) }

        const result = await API.createTransaction({
            client_id: clientId,
            type: txType,
            notes: notes,
            items: txItems.map(i => ({ product_id: i.product_id, quantity: i.quantity })),
        });

        showToast('Transaction saved successfully!', 'success');

        txItems = [];
        // Redirect to history
        window.location.hash = '#/history';

    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

async function generateExcelInvoice(transaction, client, type, items, notes) {
    try {
        const logoBase64 = localStorage.getItem('companyLogo') || '';

        const C = {
            green: 'FF10893E', orange: 'FFF05A28', teal: 'FF136360',
            white: 'FFFFFFFF', black: 'FF000000', gray: 'FF718096',
            lightBg: 'FFF8FAFB', stripeBg: 'FFECF5EC', metaBg: 'FFF0FAF0', headerBg: 'FF136360',
        };
        const thinBorder = { top:{style:'thin'}, left:{style:'thin'}, bottom:{style:'thin'}, right:{style:'thin'} };
        const thickTop = { top:{style:'medium', color:{argb:C.teal}}, left:{style:'thin'}, bottom:{style:'thin'}, right:{style:'thin'} };

        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'Anwar Almajed United';
        workbook.created = new Date();

        const ws = workbook.addWorksheet('Invoice', {
            views: [{ rightToLeft: false, showGridLines: false }],
            pageSetup: {
                paperSize: 9, orientation: 'portrait', fitToPage: true,
                fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
                margins: { left: 0.6, right: 0.6, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 }
            }
        });

        ws.getColumn(1).width = 20;
        ws.getColumn(2).width = 40;
        ws.getColumn(3).width = 14;

        let r = 1;

        // Header with Logo
        const headerRows = 5;
        for (let i = r; i < r + headerRows; i++) ws.getRow(i).height = 22;

        if (logoBase64) {
            const match = logoBase64.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,(.+)$/i);
            if (match) {
                let ext = match[1].toLowerCase(); if (ext === 'jpg') ext = 'jpeg';
                const logoId = workbook.addImage({ base64: match[2], extension: ext });
                ws.addImage(logoId, { tl: { col: 0.1, row: r - 0.8 }, ext: { width: 160, height: 105 } });
            }
        }

        const nameRowIdx = r + 2;
        ws.mergeCells(`B${nameRowIdx}:C${nameRowIdx}`);
        const nameCell = ws.getRow(nameRowIdx).getCell(2);
        nameCell.value = 'ANWAR ALMAJED UNITED';
        nameCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: C.teal } };
        nameCell.alignment = { vertical: 'middle', horizontal: 'right', indent: 2 };

        r += headerRows;

        // Accent bar
        const accentRow = ws.getRow(r); accentRow.height = 6;
        for (let c = 1; c <= 3; c++) accentRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.orange } };
        r++;

        // Title
        const docRow = ws.getRow(r); docRow.height = 30;
        ws.mergeCells(`A${r}:C${r}`);
        docRow.getCell(1).value = `MATERIAL ${type.toUpperCase()} RECEIPT`;
        docRow.getCell(1).font = { name: 'Arial', size: 14, bold: true, color: { argb: C.white } };
        docRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.orange } };
        docRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
        r++;

        ws.getRow(r).height = 8; r++;

        // Metadata
        const now = new Date();
        const dateStr = now.toLocaleDateString('en-GB');
        const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

        const metaFields = [
            ['Client:', client ? client.name : 'N/A'],
            ['Company:', client && client.company ? client.company : 'N/A'],
            ['Date & Time:', `${dateStr}  |  ${timeStr}`],
            ['Transaction Type:', type.toUpperCase()],
        ];

        metaFields.forEach(([label, val]) => {
            const row = ws.getRow(r); row.height = 24;
            row.getCell(1).value = label;
            row.getCell(1).font = { name: 'Arial', size: 11, bold: true, color: { argb: C.teal } };
            row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };
            row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.metaBg } };
            row.getCell(1).border = thinBorder;
            ws.mergeCells(`B${r}:C${r}`);
            row.getCell(2).value = val;
            row.getCell(2).font = { name: 'Arial', size: 11, color: { argb: C.black } };
            row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };
            row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.metaBg } };
            row.getCell(2).border = thinBorder;
            row.getCell(3).border = thinBorder;
            r++;
        });

        ws.getRow(r).height = 10; r++;

        // Table header
        const thRow = ws.getRow(r); thRow.height = 28;
        thRow.values = ['#', 'PRODUCT ITEM', 'QTY'];
        thRow.eachCell(cell => {
            cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: C.white } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.headerBg } };
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.border = thinBorder;
        });
        r++;

        // Rows
        let totalQty = 0;
        items.forEach((item, idx) => {
            const row = ws.getRow(r); row.height = 24;
            row.values = [idx + 1, item.product_name, item.quantity];
            totalQty += item.quantity;
            const isEven = idx % 2 === 0;
            row.eachCell((cell, colNumber) => {
                cell.font = { name: 'Arial', size: 11 };
                cell.alignment = { vertical: 'middle', horizontal: colNumber === 2 ? 'left' : 'center', wrapText: true };
                cell.border = thinBorder;
                if (isEven) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.stripeBg } };
            });
            r++;
        });

        // Total row
        const totRow = ws.getRow(r); totRow.height = 28;
        totRow.getCell(1).value = ''; totRow.getCell(1).border = thickTop;
        totRow.getCell(2).value = 'TOTAL';
        totRow.getCell(2).font = { name: 'Arial', size: 12, bold: true, color: { argb: C.teal } };
        totRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
        totRow.getCell(2).border = thickTop;
        totRow.getCell(3).value = totalQty;
        totRow.getCell(3).font = { name: 'Arial', size: 12, bold: true, color: { argb: C.orange } };
        totRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
        totRow.getCell(3).border = thickTop;
        r++;

        ws.getRow(r).height = 20; r++;

        // Signature
        const sigLabelRow = ws.getRow(r); sigLabelRow.height = 22;
        sigLabelRow.getCell(1).value = 'Name / الاسم:';
        sigLabelRow.getCell(1).font = { name: 'Arial', size: 11, bold: true, color: { argb: C.teal } };
        sigLabelRow.getCell(3).value = 'Signature / التوقيع:';
        sigLabelRow.getCell(3).font = { name: 'Arial', size: 11, bold: true, color: { argb: C.teal } };
        sigLabelRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
        r++;

        for (let i = 0; i < 5; i++) ws.getRow(r + i).height = 20;
        r += 5;

        const lineRow = ws.getRow(r); lineRow.height = 4;
        ws.mergeCells(`A${r}:B${r}`);
        lineRow.getCell(1).border = { top: { style: 'thin', color: { argb: C.teal } } };
        lineRow.getCell(2).border = { top: { style: 'thin', color: { argb: C.teal } } };
        lineRow.getCell(3).border = { top: { style: 'thin', color: { argb: C.teal } } };
        r++;

        ws.getRow(r).height = 20; r++;

        // Bottom bar
        const bottomBar = ws.getRow(r); bottomBar.height = 6;
        for (let c = 1; c <= 3; c++) bottomBar.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.orange } };
        // ========== FOOTER ==========
        const footRow = ws.getRow(r);
        footRow.height = 18;
        ws.mergeCells(`A${r}:C${r}`);
        footRow.getCell(1).value = 'This document is electronically generated  •  Anwar Almajed United';
        footRow.getCell(1).font = { name: 'Arial', size: 9, italic: true, color: { argb: C.gray } };
        footRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

        // ========== GENERATE & DOWNLOAD ==========
        const fileName = `${type}_Receipt_${Date.now()}.xlsx`;
        
        workbook.xlsx.writeBuffer().then(function(buffer) {
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            if (typeof window.saveAs === 'function') {
                window.saveAs(blob, fileName);
            } else if (typeof saveAs === 'function') {
                saveAs(blob, fileName);
            } else {
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                    window.URL.revokeObjectURL(url);
                    a.remove();
                }, 1000);
            }
        });

    } catch (err) {
        console.error('Excel Generation Error:', err);
        showToast('Excel Error: ' + err.message, 'error');
    }
}
