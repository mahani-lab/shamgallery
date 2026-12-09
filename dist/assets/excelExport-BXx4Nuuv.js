function e(e){return e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`).replace(/'/g,`&apos;`)}function t(e,t){return String(e||`Sheet${t}`).replace(/[:\\/?*[\]]/g,` `).trim().slice(0,31)||`Sheet${t}`}function n(e,t){return e.map((e,n)=>{let r=String(e||``).length;for(let e of t){let t=String(e[n]??``);t.length>r&&(r=t.length)}return Math.min(Math.max(r*8.5+28,95),290)})}function r(t,n){return t==null||t===``?`<Cell ss:StyleID="${n}"><Data ss:Type="String">—</Data></Cell>`:typeof t==`number`&&Number.isFinite(t)?`<Cell ss:StyleID="${n}Num"><Data ss:Type="Number">${t}</Data></Cell>`:typeof t==`boolean`?`<Cell ss:StyleID="${n}"><Data ss:Type="String">${t?`بله`:`خیر`}</Data></Cell>`:`<Cell ss:StyleID="${n}"><Data ss:Type="String">${e(String(t))}</Data></Cell>`}function i(i,a=`SHĀM GALLERY Report`){return`<?xml version="1.0" encoding="UTF-8"?>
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
  ${(i.length>0?i:[{name:`Report`,headers:[`اطلاعات`],rows:[]}]).map((i,o)=>{let s=e(t(i.name,o+1)),c=[...i.rows,...i.summaryRows||[]];return`<Worksheet ss:Name="${s}" ss:RightToLeft="1">
    <Table ss:DefaultRowHeight="20">
      ${n(i.headers,c).map(e=>`<Column ss:AutoFitWidth="0" ss:Width="${e.toFixed(1)}"/>`).join(`
`)}
      ${i.headers.length>0?`<Row ss:Height="28">
        <Cell ss:MergeAcross="${i.headers.length-1}" ss:StyleID="sBanner"><Data ss:Type="String">${e(`${a} — ${i.name}`)}</Data></Cell>
      </Row>`:``}
      <Row ss:Height="24">
        ${i.headers.map(t=>`<Cell ss:StyleID="sHeader"><Data ss:Type="String">${e(String(t))}</Data></Cell>`).join(``)}
      </Row>
      ${i.rows.map((e,t)=>{let n=t%2==1?`sRowAlt`:`sRow`;return`<Row ss:Height="21">
            ${i.headers.map((t,i)=>r(e[i],n)).join(``)}
          </Row>`}).join(`
`)}
      ${(i.summaryRows||[]).map(e=>`<Row ss:Height="23">
            ${i.headers.map((t,n)=>r(e[n],`sSummary`)).join(``)}
          </Row>`).join(`
`)}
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
  </Worksheet>`}).join(`
`)}
</Workbook>`}function a(e,t){let n=i(e,t);return new Blob([`﻿`+n],{type:`application/vnd.ms-excel;charset=utf-8;`})}function o(e,t,n=`SHĀM GALLERY`){let r=e.endsWith(`.xls`)?e:`${e.replace(/\.csv$/i,``)}.xls`,i=a(t,n),o=URL.createObjectURL(i),s=document.createElement(`a`);s.href=o,s.download=r,s.click(),setTimeout(()=>URL.revokeObjectURL(o),1e3)}export{o as t};