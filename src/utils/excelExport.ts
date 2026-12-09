export interface ExcelSheetDefinition {
  name: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  summaryRows?: (string | number | boolean | null | undefined)[][];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(raw: string, fallbackIndex: number): string {
  const cleaned = String(raw || `Sheet${fallbackIndex}`)
    .replace(/[:\\/?*[\]]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || `Sheet${fallbackIndex}`;
}

function estimateColumnWidths(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): number[] {
  return headers.map((h, colIdx) => {
    let maxLen = String(h || '').length;
    for (const row of rows) {
      const cellStr = String(row[colIdx] ?? '');
      if (cellStr.length > maxLen) maxLen = cellStr.length;
    }
    return Math.min(Math.max(maxLen * 8.5 + 28, 95), 290);
  });
}

function renderCellXml(
  raw: string | number | boolean | null | undefined,
  styleId: string
): string {
  if (raw === null || raw === undefined || raw === '') {
    return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">—</Data></Cell>`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return `<Cell ss:StyleID="${styleId}Num"><Data ss:Type="Number">${raw}</Data></Cell>`;
  }
  if (typeof raw === 'boolean') {
    return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${raw ? 'بله' : 'خیر'}</Data></Cell>`;
  }
  return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${escapeXml(String(raw))}</Data></Cell>`;
}

export function buildRtlExcelXml(
  sheets: ExcelSheetDefinition[],
  workbookTitle = 'SHĀM GALLERY Report'
): string {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'Report', headers: ['اطلاعات'], rows: [] }];

  const worksheetsXml = safeSheets
    .map((sheet, index) => {
      const sheetName = escapeXml(sanitizeSheetName(sheet.name, index + 1));
      const allRows = [...sheet.rows, ...(sheet.summaryRows || [])];
      const widths = estimateColumnWidths(sheet.headers, allRows);
      const colsXml = widths
        .map((w) => `<Column ss:AutoFitWidth="0" ss:Width="${w.toFixed(1)}"/>`)
        .join('\n');

      const titleBannerXml =
        sheet.headers.length > 0
          ? `<Row ss:Height="28">
        <Cell ss:MergeAcross="${sheet.headers.length - 1}" ss:StyleID="sBanner"><Data ss:Type="String">${escapeXml(`${workbookTitle} — ${sheet.name}`)}</Data></Cell>
      </Row>`
          : '';

      const headerRowXml = `<Row ss:Height="24">
        ${sheet.headers
          .map(
            (h) =>
              `<Cell ss:StyleID="sHeader"><Data ss:Type="String">${escapeXml(String(h))}</Data></Cell>`
          )
          .join('')}
      </Row>`;

      const dataRowsXml = sheet.rows
        .map((row, rowIdx) => {
          const stylePrefix = rowIdx % 2 === 1 ? 'sRowAlt' : 'sRow';
          return `<Row ss:Height="21">
            ${sheet.headers.map((_, colIdx) => renderCellXml(row[colIdx], stylePrefix)).join('')}
          </Row>`;
        })
        .join('\n');

      const summaryRowsXml = (sheet.summaryRows || [])
        .map(
          (row) => `<Row ss:Height="23">
            ${sheet.headers.map((_, colIdx) => renderCellXml(row[colIdx], 'sSummary')).join('')}
          </Row>`
        )
        .join('\n');

      return `<Worksheet ss:Name="${sheetName}" ss:RightToLeft="1">
    <Table ss:DefaultRowHeight="20">
      ${colsXml}
      ${titleBannerXml}
      ${headerRowXml}
      ${dataRowsXml}
      ${summaryRowsXml}
    </Table>
    <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
      <DisplayRightToLeft/>
      <PageSetup>
        <Layout x:Orientation="Landscape"/>
      </PageSetup>
      <FreezePanes/>
      <FrozenNoSplit/>
      <SplitHorizontal>2</SplitHorizontal>
      <TopRowBottomPane>2</TopRowBottomPane>
      <ActivePane>2</ActivePane>
    </WorksheetOptions>
  </Worksheet>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:ReadingOrder="RightToLeft"/>
      <Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#142542"/>
    </Style>
    <Style ss:ID="sBanner">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:ReadingOrder="RightToLeft"/>
      <Font ss:FontName="Tahoma" ss:Size="11" ss:Bold="1" ss:Color="#FAF5EC"/>
      <Interior ss:Color="#0A1830" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#C99E67"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
      </Borders>
    </Style>
    <Style ss:ID="sHeader">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1" ss:ReadingOrder="RightToLeft"/>
      <Font ss:FontName="Tahoma" ss:Size="10" ss:Bold="1" ss:Color="#0A1830"/>
      <Interior ss:Color="#F4ECE0" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#C99E67"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
      </Borders>
    </Style>
    <Style ss:ID="sRow">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1" ss:ReadingOrder="RightToLeft"/>
      <Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#142542"/>
      <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
      </Borders>
    </Style>
    <Style ss:ID="sRowNum" ss:Parent="sRow">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:ReadingOrder="RightToLeft"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="sRowAlt">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1" ss:ReadingOrder="RightToLeft"/>
      <Font ss:FontName="Tahoma" ss:Size="10" ss:Color="#142542"/>
      <Interior ss:Color="#FAF5EC" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E6DCCB"/>
      </Borders>
    </Style>
    <Style ss:ID="sRowAltNum" ss:Parent="sRowAlt">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:ReadingOrder="RightToLeft"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="sSummary">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center" ss:WrapText="1" ss:ReadingOrder="RightToLeft"/>
      <Font ss:FontName="Tahoma" ss:Size="10" ss:Bold="1" ss:Color="#0A1830"/>
      <Interior ss:Color="#EFE2CD" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#C99E67"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C99E67"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#C99E67"/>
      </Borders>
    </Style>
    <Style ss:ID="sSummaryNum" ss:Parent="sSummary">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:ReadingOrder="RightToLeft"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
  </Styles>
  ${worksheetsXml}
</Workbook>`;
}

export function createRtlExcelBlob(
  sheets: ExcelSheetDefinition[],
  workbookTitle?: string
): Blob {
  const xml = buildRtlExcelXml(sheets, workbookTitle);
  return new Blob(['\uFEFF' + xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
}

export function downloadStyledRtlExcel(
  fileName: string,
  sheets: ExcelSheetDefinition[],
  workbookTitle = 'SHĀM GALLERY'
): void {
  const safeName = fileName.endsWith('.xls') ? fileName : `${fileName.replace(/\.csv$/i, '')}.xls`;
  const blob = createRtlExcelBlob(sheets, workbookTitle);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
