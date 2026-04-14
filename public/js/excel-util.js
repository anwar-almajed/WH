/**
 * ExcelService — Professional Bilingual Report Generator
 * Anwar Almajed United Co. — Inventory Management System
 * =========================================================
 * Print-friendly palette: light backgrounds, crisp borders
 * Logo: loaded from local path or localStorage
 */

const ExcelService = {

    // ── Logo path (relative to your web root / public folder) ────────────
    // Since your project root is: Anwar Almajid - Subabase/
    // and the logo is in:         public/images/Logo
    // the browser will fetch it as: /images/Logo
    //
    // If your logo file has an extension (e.g. Logo.png), update accordingly:
    LOGO_PATH: '/images/Logo',          // ← change to '/images/Logo.png' if needed

    // ── Brand Palette (ARGB) ─────────────────────────────────────────────
    C: {
        teal: 'FF0D5C5A',
        tealAccent: 'FF1A7A77',
        orange: 'FFF05A28',
        white: 'FFFFFFFF',
        dark: 'FF222222',
        gray: 'FF888888',
        silver: 'FFD0D0D0',
        rowOdd: 'FFFFFFFF',
        rowEven: 'FFF5F5F5',
        headerBg: 'FF0D5C5A',
        metaLabel: 'FFF7F7F7',
        metaBg: 'FFFFFFFF',
        totalBg: 'FF0D5C5A',
        footerBg: 'FFFAFAFA',
        borderLight: 'FFE8E8E8',
        borderMed: 'FFD0D0D0',
        borderMeta: 'FFEBEBEB',
        stampBox: 'FFFFFFFF',
        badgeBg: 'FFEAF7F5',
        badgeFg: 'FF0D5C5A',
        badgeBorder: 'FFB0D8D6',
        recepBg: 'FFFFF8EE',
        recepFg: 'FFC07800',
        recepBorder: 'FFFFDDAA',
    },

    // ── Helper: load logo as base64 ──────────────────────────────────────
    // Priority: 1) localStorage  2) LOGO_PATH (fetch)
    async loadLogo() {
        // 1) أولاً: محاولة جلب الشعار من التخزين المحلي (إذا قام المستخدم بتغييره يدوياً)
        try {
            const stored = localStorage.getItem('Logo');
            if (stored && stored.startsWith('data:image')) return stored;
        } catch (e) { /* التصفح الخفي قد يعطل هذا */ }

        // 2) ثانياً: جلب الشعار من المسار الذي حددته
        // ملاحظة: في بيئة التطوير، نستخدم المسار النسبي للمجلد public
        const LOGO_PATH = '/images/AAMUlogo.png'; // تأكد من الامتداد .png أو .jpg

        try {
            const response = await fetch(LOGO_PATH);
            if (!response.ok) throw new Error('لم يتم العثور على الشعار في المسار المحدد');

            const blob = await response.blob();

            return await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result); // تحويله إلى Base64
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
        } catch (error) {
            console.error("خطأ في تحميل الشعار:", error);
            return null; // إرجاع فارغ لكي لا يتوقف البرنامج
        }
    },

    // ── Helpers ──────────────────────────────────────────────────────────
    fill(argb) {
        return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
    },

    border(style, argb) {
        const s = { style, color: { argb } };
        return { top: s, left: s, bottom: s, right: s };
    },

    borderSides(sides, style = 'thin', argb = 'FFE8E8E8') {
        const s = { style, color: { argb } };
        return Object.fromEntries(sides.map(k => [k, s]));
    },

    font(opts = {}) {
        return { name: 'Arial', size: 10, ...opts };
    },

    /**
     * Master report generator
     *
     * @param {Object} cfg
     *   title         {string}   — Document title (bilingual)
     *   filename      {string}   — Base filename (no extension)
     *   clientName    {string}
     *   clientCompany {string}
     *   metaId        {string}   — Reference / transaction number
     *   metadata      {Array}    — [{label, value}] extra info rows
     *   headers       {Array}    — Column header strings
     *   rows          {Array}    — Array of value arrays
     *   summaryLabel  {string}   — e.g. "TOTAL: 50 Units"
     *   notes         {string}   — Footer notes
     *   docType       {string}   — 'delivery' | 'reception'
     */
    async generateReport({
        title = 'Document',
        filename = 'Report',
        clientName = '',
        clientCompany = '',
        metaId = '',
        metadata = [],
        headers = [],
        rows = [],
        summaryLabel = '',
        notes = '',
        docType = 'delivery'
    }) {
        try {
            const C = this.C;
            const fill = this.fill.bind(this);
            const bdr = this.border.bind(this);

            const now = new Date();
            const dateStr = now.toLocaleDateString('en-GB');
            const timeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
            const refNum = metaId || ('TXN-' + now.getTime().toString().slice(-8));

            // Load logo (async — tries localStorage then fetch from path)
            const logoB64 = await this.loadLogo();

            // ── Fixed 8-column grid ──────────────────────────────────────
            const TOTAL_COLS = 8;

            const wb = new ExcelJS.Workbook();
            wb.creator = 'Anwar Almajed United';
            wb.created = now;
            wb.modified = now;

            const ws = wb.addWorksheet('Document', {
                views: [{ showGridLines: false, zoomScale: 100 }],
                pageSetup: {
                    paperSize: 9,
                    orientation: 'portrait',
                    fitToPage: true,
                    fitToWidth: 1,
                    fitToHeight: 0,
                    margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 }
                }
            });

            ws.columns = [
                { width: 6 },
                { width: 22 },
                { width: 20 },
                { width: 20 },
                { width: 16 },
                { width: 16 },
                { width: 14 },
                { width: 18 },
            ];

            let r = 1;

            // ═══════════════════════════════════════════════════════════
            // TOP TEAL BAR
            // ═══════════════════════════════════════════════════════════
            ws.getRow(r).height = 5;
            for (let ci = 1; ci <= TOTAL_COLS; ci++)
                ws.getRow(r).getCell(ci).fill = fill(C.teal);
            r++;

            // ═══════════════════════════════════════════════════════════
            // HEADER: Logo left | Company right
            // ═══════════════════════════════════════════════════════════
            for (let ri = r; ri <= r + 4; ri++) {
                ws.getRow(ri).height = 18;
                for (let ci = 1; ci <= TOTAL_COLS; ci++)
                    ws.getRow(ri).getCell(ci).fill = fill(C.white);
            }

            // Logo image — embedded from base64
            if (logoB64) {
                const m = logoB64.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,(.+)$/i);
                if (m) {
                    try {
                        const ext = m[1].toLowerCase().replace('jpg', 'jpeg');
                        const imgId = wb.addImage({ base64: m[2], extension: ext });
                        ws.addImage(imgId, {
                            tl: { col: 0.3, row: 1.2 },
                            ext: { width: 120, height: 64 }
                        });
                    } catch (_) { /* logo optional */ }
                }
            }

            // Company name — English
            ws.mergeCells(r, 6, r, TOTAL_COLS);
            const enCell = ws.getRow(r).getCell(6);
            enCell.value = 'Anwar Almajed United Co.';
            enCell.font = this.font({ size: 14, bold: true, color: { argb: C.teal } });
            enCell.alignment = { horizontal: 'right', vertical: 'middle' };
            r++;

            // Company name — Arabic
            ws.mergeCells(r, 6, r, TOTAL_COLS);
            const arCell = ws.getRow(r).getCell(6);
            arCell.value = 'شركة أنور الماجد المتحدة';
            arCell.font = this.font({ size: 10, italic: true, color: { argb: C.gray } });
            arCell.alignment = { horizontal: 'right', vertical: 'middle' };
            r++;

            // Document title
            ws.getRow(r).height = 20;
            ws.mergeCells(r, 5, r, TOTAL_COLS);
            const titleCell = ws.getRow(r).getCell(5);
            titleCell.value = title;
            titleCell.font = this.font({ size: 13, bold: true, color: { argb: C.dark } });
            titleCell.alignment = { horizontal: 'right', vertical: 'middle' };
            r++;

            // Doc-type badge
            const isDelivery = docType !== 'reception';
            const badgeText = isDelivery ? '📤  DELIVERY  /  تسليم' : '📥  RECEPTION  /  استلام';
            const badgeBg = isDelivery ? C.badgeBg : C.recepBg;
            const badgeFg = isDelivery ? C.badgeFg : C.recepFg;
            const badgeBrd = isDelivery ? C.badgeBorder : C.recepBorder;

            ws.getRow(r).height = 22;
            ws.mergeCells(r, 5, r, TOTAL_COLS);
            const badgeCell = ws.getRow(r).getCell(5);
            badgeCell.value = badgeText;
            badgeCell.font = this.font({ size: 10, bold: true, color: { argb: badgeFg } });
            badgeCell.fill = fill(badgeBg);
            badgeCell.alignment = { horizontal: 'right', vertical: 'middle' };
            badgeCell.border = bdr('thin', badgeBrd);
            r++;

            ws.getRow(r).height = 8;
            r++;

            // ═══════════════════════════════════════════════════════════
            // TEAL DIVIDER
            // ═══════════════════════════════════════════════════════════
            ws.getRow(r).height = 2;
            for (let ci = 1; ci <= TOTAL_COLS; ci++)
                ws.getRow(r).getCell(ci).fill = fill(C.teal);
            r++;

            // ═══════════════════════════════════════════════════════════
            // METADATA BLOCK
            // ═══════════════════════════════════════════════════════════
            const allMeta = [
                { label: 'Reference No. / رقم المرجع', value: refNum },
                { label: 'Date / التاريخ', value: `${dateStr}  ${timeStr}` },
                { label: 'Client / العميل', value: clientName || '—' },
                { label: 'Company / الشركة', value: clientCompany || clientName || '—' },
                ...metadata
            ];

            const metaRowCount = Math.ceil(allMeta.length / 2);
            const metaStartRow = r;

            for (let i = 0; i < allMeta.length; i++) {
                const isLeft = i % 2 === 0;
                const ri = metaStartRow + Math.floor(i / 2);
                const row = ws.getRow(ri);
                row.height = 22;

                if (isLeft) {
                    const lc = row.getCell(1);
                    lc.value = allMeta[i].label;
                    lc.font = this.font({ size: 9, bold: true, color: { argb: C.gray } });
                    lc.fill = fill(C.metaLabel);
                    lc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: false };
                    lc.border = this.borderSides(['bottom'], 'hair', C.borderMeta);

                    ws.mergeCells(ri, 2, ri, 4);
                    const vc = row.getCell(2);
                    vc.value = allMeta[i].value;
                    vc.font = this.font({ size: 10, color: { argb: C.dark } });
                    vc.fill = fill(C.metaBg);
                    vc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: false };
                    vc.border = this.borderSides(['bottom'], 'hair', C.borderMeta);
                } else {
                    const lc = row.getCell(5);
                    lc.value = allMeta[i].label;
                    lc.font = this.font({ size: 9, bold: true, color: { argb: C.gray } });
                    lc.fill = fill(C.metaLabel);
                    lc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: false };
                    lc.border = this.borderSides(['bottom'], 'hair', C.borderMeta);

                    ws.mergeCells(ri, 6, ri, TOTAL_COLS);
                    const vc = row.getCell(6);
                    vc.value = allMeta[i].value;
                    vc.font = this.font({ size: 10, color: { argb: C.dark } });
                    vc.fill = fill(C.metaBg);
                    vc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: false };
                    vc.border = this.borderSides(['bottom'], 'hair', C.borderMeta);
                }

                for (let ci = 1; ci <= TOTAL_COLS; ci++) {
                    const cell = row.getCell(ci);
                    if (!cell.fill || !cell.fill.fgColor) cell.fill = fill(C.metaBg);
                }
            }

            r += metaRowCount;

            ws.getRow(r).height = 4;
            r++;

            // Orange + teal double divider
            ws.getRow(r).height = 2;
            for (let ci = 1; ci <= TOTAL_COLS; ci++)
                ws.getRow(r).getCell(ci).fill = fill(C.orange);
            r++;
            ws.getRow(r).height = 2;
            for (let ci = 1; ci <= TOTAL_COLS; ci++)
                ws.getRow(r).getCell(ci).fill = fill(C.teal);
            r++;

            ws.getRow(r).height = 6;
            r++;

            // ═══════════════════════════════════════════════════════════
            // TABLE
            // ═══════════════════════════════════════════════════════════
            const userHeaders = headers.length > 0 ? headers : ['#', 'Description', 'Qty'];

            const colMap = (() => {
                const n = userHeaders.length;
                if (n === 1) return [{ s: 1, e: TOTAL_COLS }];
                if (n === 2) return [{ s: 1, e: 1 }, { s: 2, e: TOTAL_COLS }];

                const firstCol = { s: 1, e: 1 };
                const lastCol = { s: 7, e: TOTAL_COLS };
                const midCols = userHeaders.slice(1, n - 1);
                const midTotal = 5;
                const perMid = Math.floor(midTotal / midCols.length);
                const extra = midTotal - perMid * midCols.length;

                const map = [firstCol];
                let cur = 2;
                midCols.forEach((_, i) => {
                    const span = perMid + (i < extra ? 1 : 0);
                    map.push({ s: cur, e: cur + span - 1 });
                    cur += span;
                });
                map.push(lastCol);
                return map;
            })();

            // Table header
            const tHeadRow = ws.getRow(r);
            tHeadRow.height = 26;

            userHeaders.forEach((h, i) => {
                const { s, e } = colMap[i] || { s: i + 1, e: i + 1 };
                if (s < e) ws.mergeCells(r, s, r, e);
                const cell = tHeadRow.getCell(s);
                cell.value = h;
                cell.font = this.font({ size: 10, bold: true, color: { argb: C.white } });
                cell.fill = fill(C.headerBg);
                cell.alignment = { horizontal: i === 0 ? 'center' : 'left', vertical: 'middle' };
                cell.border = bdr('thin', C.tealAccent);
            });

            for (let ci = 1; ci <= TOTAL_COLS; ci++) {
                const cell = tHeadRow.getCell(ci);
                if (!cell.fill || !cell.fill.fgColor) cell.fill = fill(C.headerBg);
            }
            r++;

            // Data rows
            rows.forEach((data, idx) => {
                const row = ws.getRow(r);
                row.height = 22;
                const rowBg = idx % 2 === 0 ? C.rowOdd : C.rowEven;

                for (let ci = 1; ci <= TOTAL_COLS; ci++)
                    row.getCell(ci).fill = fill(rowBg);

                data.forEach((val, i) => {
                    const { s, e } = colMap[i] || { s: i + 1, e: i + 1 };
                    if (s < e) ws.mergeCells(r, s, r, e);
                    const cell = row.getCell(s);
                    cell.value = val;
                    cell.font = this.font({
                        size: 10,
                        bold: typeof val === 'number',
                        color: { argb: typeof val === 'number' ? C.teal : C.dark }
                    });
                    cell.fill = fill(rowBg);
                    cell.border = bdr('hair', C.borderLight);
                    cell.alignment = {
                        horizontal: i === 0 ? 'center' : (typeof val === 'number' ? 'right' : 'left'),
                        vertical: 'middle',
                        wrapText: false
                    };
                });
                r++;
            });

            // Total row
            if (summaryLabel) {
                const sumRow = ws.getRow(r);
                sumRow.height = 26;
                ws.mergeCells(r, 1, r, TOTAL_COLS);
                const sc = sumRow.getCell(1);
                sc.value = '   ' + summaryLabel;
                sc.font = this.font({ size: 11, bold: true, color: { argb: C.white } });
                sc.fill = fill(C.totalBg);
                sc.alignment = { horizontal: 'right', vertical: 'middle' };
                sc.border = bdr('thin', C.tealAccent);
                r++;
            }

            // Notes row
            if (notes) {
                ws.getRow(r).height = 6; r++;
                ws.mergeCells(r, 1, r, TOTAL_COLS);
                const notesRow = ws.getRow(r);
                notesRow.height = 22;
                const nc = notesRow.getCell(1);
                nc.value = '  📋  Notes / ملاحظات:   ' + notes;
                nc.font = this.font({ size: 9, italic: true, color: { argb: C.gray } });
                nc.fill = fill(C.footerBg);
                nc.alignment = { horizontal: 'left', vertical: 'middle', wrapText: false };
                nc.border = this.borderSides(['top', 'bottom'], 'hair', C.borderLight);
                r++;
            }

            ws.getRow(r).height = 14; r++;

            // ═══════════════════════════════════════════════════════════
            // SIGNATURE / RECEIVER BLOCK
            // ═══════════════════════════════════════════════════════════
            const sigFields = [
                { label: 'Receiver Name / اسم المستلم', height: 26 },
                { label: 'Phone / الهاتف', height: 22 },
                { label: 'ID No. / رقم الهوية', height: 22 },
                { label: 'Signature / التوقيع', height: 28 },
                { label: 'Date / التاريخ', height: 22 },
            ];

            ws.mergeCells(r, 1, r, 4);
            const stampHdr = ws.getRow(r).getCell(1);
            stampHdr.value = '  🔖  Official Stamp / الختم الرسمي';
            stampHdr.font = this.font({ size: 9, bold: true, color: { argb: C.gray } });
            stampHdr.fill = fill(C.footerBg);
            stampHdr.alignment = { horizontal: 'left', vertical: 'middle' };

            ws.mergeCells(r, 5, r, TOTAL_COLS);
            const rcvHdr = ws.getRow(r).getCell(5);
            rcvHdr.value = 'Receiver Details / معلومات المستلم  ';
            rcvHdr.font = this.font({ size: 9, bold: true, color: { argb: C.gray } });
            rcvHdr.fill = fill(C.footerBg);
            rcvHdr.alignment = { horizontal: 'right', vertical: 'middle' };
            ws.getRow(r).height = 20;
            r++;

            const stampStart = r;
            const stampEnd = r + sigFields.length - 1;

            ws.mergeCells(stampStart, 1, stampEnd, 4);
            const stampBox = ws.getRow(stampStart).getCell(1);
            stampBox.value = '';
            stampBox.fill = fill(C.stampBox);
            stampBox.border = bdr('medium', C.silver);

            sigFields.forEach((sf, i) => {
                const ri = stampStart + i;
                const row = ws.getRow(ri);
                row.height = sf.height;

                ws.mergeCells(ri, 5, ri, 6);
                const lc = row.getCell(5);
                lc.value = sf.label + ':';
                lc.font = this.font({ size: 9, bold: true, color: { argb: C.gray } });
                lc.fill = fill(C.footerBg);
                lc.alignment = { horizontal: 'right', vertical: 'bottom' };

                ws.mergeCells(ri, 7, ri, TOTAL_COLS);
                const vc = row.getCell(7);
                vc.value = '';
                vc.fill = fill(C.white);
                vc.border = this.borderSides(['bottom'], 'medium', C.teal);
            });

            r = stampEnd + 2;

            // ═══════════════════════════════════════════════════════════
            // BOTTOM BARS
            // ═══════════════════════════════════════════════════════════
            ws.getRow(r).height = 3;
            for (let ci = 1; ci <= TOTAL_COLS; ci++)
                ws.getRow(r).getCell(ci).fill = fill(C.orange);
            r++;
            ws.getRow(r).height = 2;
            for (let ci = 1; ci <= TOTAL_COLS; ci++)
                ws.getRow(r).getCell(ci).fill = fill(C.teal);

            // ═══════════════════════════════════════════════════════════
            // EXPORT
            // ═══════════════════════════════════════════════════════════
            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${filename}_${now.toISOString().split('T')[0]}_${refNum}.xlsx`;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { window.URL.revokeObjectURL(url); a.remove(); }, 1500);

        } catch (err) {
            console.error('ExcelService Error:', err);
            if (typeof showToast === 'function') showToast('Excel Export Error: ' + err.message, 'error');
        }
    }
};

window.ExcelService = ExcelService;