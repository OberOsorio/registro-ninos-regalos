/**
 * Generador liviano de archivos Excel (.xlsx OOXML válido) sin dependencias externas.
 * Se utiliza cuando el panel administrativo opera conectado directamente a Google Apps Script.
 */
(function (root) {
  function xmlEscape(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetter(index) {
    let n = index + 1;
    let col = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      col = String.fromCharCode(65 + rem) + col;
      n = Math.floor((n - 1) / 26);
    }
    return col;
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(str, 'utf8'));
    }
    const utf8 = unescape(encodeURIComponent(str));
    const arr = new Uint8Array(utf8.length);
    for (let i = 0; i < utf8.length; i += 1) arr[i] = utf8.charCodeAt(i);
    return arr;
  }

  // CRC32 estándar para encabezados ZIP
  const crcTable = (function () {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encodeUtf8(entry.name);
      const dataBytes = typeof entry.content === 'string' ? encodeUtf8(entry.content) : entry.content;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); // Store (sin compresión)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x21, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    let centralSize = 0;
    for (const c of centralParts) centralSize += c.length;

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const part of localParts) {
      out.set(part, pos);
      pos += part.length;
    }
    for (const part of centralParts) {
      out.set(part, pos);
      pos += part.length;
    }
    out.set(eocd, pos);
    return out;
  }

  function formatDisplayDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('es-CO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function makeCell(ref, value, styleIdx, isNumber) {
    if (isNumber && Number.isFinite(Number(value))) {
      return `<c r="${ref}" s="${styleIdx}"><v>${Number(value)}</v></c>`;
    }
    return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t>${xmlEscape(value)}</t></is></c>`;
  }

  function buildNinosXlsxBytes(registros, stats) {
    const safeRows = Array.isArray(registros) ? registros : [];
    const s = stats || {
      total: safeRows.length,
      de0a5: safeRows.filter((r) => r.edad >= 0 && r.edad <= 5).length,
      de6a12: safeRows.filter((r) => r.edad >= 6 && r.edad <= 12).length,
      entregados: safeRows.filter((r) => r.estado_entrega === 'Entregado').length,
      pendientes: safeRows.filter((r) => r.estado_entrega !== 'Entregado').length,
    };

    const headers = [
      'N.°',
      'ID Registro',
      'Tipo Documento',
      'Número Documento',
      'Nombre Completo del Niño',
      'Fecha de Nacimiento',
      'Edad',
      'Sexo',
      'Departamento',
      'Municipio',
      'Barrio / Corregimiento / Vereda',
      'Nombre del Acudiente',
      'Teléfono',
      'Observaciones',
      'Estado de Entrega',
      'Fecha de Entrega',
      'Responsable de Entrega',
    ];

    const colWidths = [6, 18, 12, 18, 28, 16, 8, 10, 16, 18, 26, 26, 16, 28, 16, 20, 22];
    const colsXml = colWidths
      .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
      .join('');

    const rowsXml = [];
    rowsXml.push(
      `<row r="1" ht="28" customHeight="1">${makeCell(
        'A1',
        '🎄 REGISTRO NAVIDEÑO DE NIÑOS — LISTADO DE REGALOS',
        1,
        false
      )}</row>`
    );

    const resumen =
      `Registros exportados: ${safeRows.length} | Total general: ${s.total} | ` +
      `0-5 años: ${s.de0a5} | 6-12 años: ${s.de6a12} | Entregados: ${s.entregados} | ` +
      `Pendientes: ${s.pendientes} | Generado: ${formatDisplayDate(new Date().toISOString())}`;
    rowsXml.push(
      `<row r="2" ht="20" customHeight="1">${makeCell('A2', resumen, 2, false)}</row>`
    );

    const headerCells = headers
      .map((h, idx) => makeCell(`${colLetter(idx)}4`, h, 3, false))
      .join('');
    rowsXml.push(`<row r="4" ht="24" customHeight="1">${headerCells}</row>`);

    safeRows.forEach((r, i) => {
      const rowNum = 5 + i;
      const isDelivered = r.estado_entrega === 'Entregado';
      const cells = [
        makeCell(`A${rowNum}`, i + 1, 4, true),
        makeCell(`B${rowNum}`, r.id || '', 4, false),
        makeCell(`C${rowNum}`, r.tipo_documento || '', 4, false),
        makeCell(`D${rowNum}`, r.numero_documento || '', 4, false),
        makeCell(`E${rowNum}`, r.nombre_nino || '', 4, false),
        makeCell(`F${rowNum}`, r.fecha_nacimiento || '', 4, false),
        makeCell(`G${rowNum}`, Number(r.edad ?? 0), 4, true),
        makeCell(`H${rowNum}`, r.sexo || '', 4, false),
        makeCell(`I${rowNum}`, r.departamento || '', 4, false),
        makeCell(`J${rowNum}`, r.municipio || '', 4, false),
        makeCell(`K${rowNum}`, r.barrio_vereda || '', 4, false),
        makeCell(`L${rowNum}`, r.nombre_acudiente || '', 4, false),
        makeCell(`M${rowNum}`, r.telefono || '', 4, false),
        makeCell(`N${rowNum}`, r.observaciones || '', 4, false),
        makeCell(`O${rowNum}`, isDelivered ? 'Entregado' : 'Pendiente', isDelivered ? 5 : 6, false),
        makeCell(`P${rowNum}`, formatDisplayDate(r.fecha_entrega), 4, false),
        makeCell(`Q${rowNum}`, r.responsable_entrega || '', 4, false),
      ].join('');
      rowsXml.push(`<row r="${rowNum}">${cells}</row>`);
    });

    const sheetXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      `<cols>${colsXml}</cols>` +
      `<sheetData>${rowsXml.join('')}</sheetData>` +
      '<mergeCells count="2"><mergeCell ref="A1:Q1"/><mergeCell ref="A2:Q2"/></mergeCells>' +
      '</worksheet>';

    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="5">' +
      '<font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      '<font><i/><sz val="10"/><color rgb="FF14532D"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF14532D"/><name val="Calibri"/></font>' +
      '</fonts>' +
      '<fills count="6">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFB91C1C"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFEF9E7"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF14532D"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFE5E7EB"/></left><right style="thin"><color rgb="FFE5E7EB"/></right><top style="thin"><color rgb="FFE5E7EB"/></top><bottom style="thin"><color rgb="FFE5E7EB"/></bottom></border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="7">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
      '</cellXfs>' +
      '</styleSheet>';

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="REGISTRO_NAVIDAD" sheetId="1" r:id="rId1"/></sheets>' +
      '</workbook>';

    const workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    return buildZip([
      { name: '[Content_Types].xml', content: contentTypesXml },
      { name: '_rels/.rels', content: rootRelsXml },
      { name: 'xl/workbook.xml', content: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
      { name: 'xl/styles.xml', content: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
    ]);
  }

  function downloadNinosXlsx(registros, stats) {
    const bytes = buildNinosXlsxBytes(registros, stats);
    const blob = new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const dateSlug = new Date().toISOString().slice(0, 10);
    const filename = `Registro_Navideno_Ninos_${dateSlug}.xlsx`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const exported = {
    buildNinosXlsxBytes,
    downloadNinosXlsx,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else if (root) {
    root.NavidadXlsx = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
