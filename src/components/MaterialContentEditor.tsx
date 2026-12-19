import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Check, ChevronDown, Columns3, Ellipsis, Eraser, Highlighter, Italic, List, ListOrdered, Minus, Pilcrow, Plus, Quote, Rows3, Strikethrough, Subscript, Superscript, Table2, Trash2, Underline } from 'lucide-react';
import { MATERIAL_HIGHLIGHT_COLORS, MATERIAL_TEXT_COLORS, parseMaterialContent, sanitizeMaterialHtml, serializeMaterialContent, type MaterialContentBlock } from '@/lib/material-content';

type MaterialContentEditorProps = {
  value: string;
  onChange: (value: string) => void;
  toolbarScrollContext?: 'page' | 'modal';
  theme?: 'light' | 'dark';
};

type MaterialContentSurfaceProps = {
  value: string;
  editorRef: RefObject<HTMLDivElement>;
  onInput: (event: FormEvent<HTMLDivElement>) => void;
  theme: 'light' | 'dark';
};

interface ToolbarState {
  hasEditorSelection: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  subscript: boolean;
  superscript: boolean;
  block: string;
  alignment: 'left' | 'center' | 'right' | 'justify';
  list: 'bullet' | 'numbered' | null;
  textColor: string;
  highlightColor: string;
  highlightActive: boolean;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function textToHtml(value: string) {
  return escapeHtml(value).replace(/\n/g, '<br>');
}

function colorInputValue(value: string) {
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  const rgb = value.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (!rgb) return '#0f172a';
  return `#${rgb.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
}

function editorHtml(content: string) {
  const blocks = parseMaterialContent(content);
  if (!blocks.length) return '<p data-material-text="true" data-placeholder="Tulis materi kamu..."><br></p>';
  return blocks.map((block) => {
    if (block.type === 'text') {
      if (!block.html) return `<p data-material-text="true" data-placeholder="Tulis materi kamu...">${textToHtml(block.text) || '<br>'}</p>`;
      return `<div data-material-text="true" data-placeholder="Tulis materi kamu...">${sanitizeMaterialHtml(block.html) || '<p><br></p>'}</div>`;
    }
    const columnCount = Math.max(1, ...block.rows.map((row) => row.length));
    const rows = block.rows.length ? block.rows : [Array(columnCount).fill('')];
    const tableRows = rows.map((row, rowIndex) => `<tr>${Array.from({ length: columnCount }, (_, columnIndex) => {
      const savedHtml = block.htmlRows?.[rowIndex]?.[columnIndex];
      const cellContent = savedHtml ? sanitizeMaterialHtml(savedHtml) : textToHtml(row[columnIndex] ?? '');
      const defaultAlignment = rowIndex === 0 ? ' style="text-align:center"' : '';
      return `<td data-material-cell="true" data-placeholder="Tulis"${defaultAlignment}>${cellContent || '<br>'}</td>`;
    }).join('')}</tr>`).join('');
    return `<div data-material-table-object="true" class="my-3 w-full min-w-0 rounded-lg border border-slate-300 bg-white">
      <table class="w-full min-w-0 table-fixed border-collapse text-left text-base leading-6"><tbody>${tableRows}</tbody></table>
    </div>`;
  }).join('');
}

const MaterialContentSurface = memo(function MaterialContentSurface({ value, editorRef, onInput, theme }: MaterialContentSurfaceProps) {
  const dark = theme === 'dark';
  return (
    <div
      ref={editorRef}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label="Tulis materi kamu"
      spellCheck
      onInput={onInput}
      data-theme={theme}
      className={`material-note-editor w-full max-w-full overflow-hidden rounded-b-2xl border-x border-b px-4 py-4 text-base leading-7 outline-none focus:ring-2 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_blockquote]:mx-0 [&_blockquote]:my-3 [&_blockquote]:rounded-r-lg [&_blockquote]:border-l-4 [&_blockquote]:py-1 [&_blockquote]:pl-4 [&_blockquote]:italic [&_table]:w-full [&_table]:min-w-0 [&_table]:table-fixed [&_td]:min-w-0 [&_td]:whitespace-normal [&_td]:break-words [&_td]:min-h-14 [&_td]:border-b [&_td]:border-r [&_td]:px-3.5 [&_td]:py-3 [&_td]:align-top [&_td]:[overflow-wrap:anywhere] [&_td:last-child]:border-r-0 ${dark ? 'border-slate-700 bg-slate-900 text-slate-100 focus:border-blue-400 focus:ring-blue-950 [&_blockquote]:border-blue-400 [&_blockquote]:text-slate-300' : 'border-slate-300 bg-white text-slate-900 focus:border-blue-400 focus:ring-blue-100 [&_blockquote]:border-blue-600 [&_blockquote]:text-slate-700'}`}
      dangerouslySetInnerHTML={{ __html: editorHtml(value) }}
    />
  );
}, (previous, next) => previous.theme === next.theme);

const TEXT_ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;

function getTextAlignment(element?: HTMLElement | null) {
  const alignment = element?.style.textAlign || element?.getAttribute('align')?.toLowerCase() || '';
  return TEXT_ALIGNMENTS.find((value) => value === alignment) ?? null;
}

function plainText(element: HTMLElement) {
  return (element.innerText ?? element.textContent ?? '').replace(/\r/g, '').replace(/\n$/, '');
}

function createTextParagraph(text = '') {
  const paragraph = document.createElement('p');
  paragraph.dataset.materialText = 'true';
  paragraph.dataset.placeholder = 'Tulis materi kamu...';
  if (text) paragraph.textContent = text;
  else paragraph.append(document.createElement('br'));
  return paragraph;
}

function createTableObject() {
  const object = document.createElement('div');
  object.dataset.materialTableObject = 'true';
  object.className = 'my-3 w-full min-w-0 rounded-lg border border-slate-300 bg-white';
  const table = document.createElement('table');
  table.className = 'w-full min-w-0 table-fixed border-collapse text-left text-base leading-6';
  const body = table.createTBody();
  for (let rowIndex = 0; rowIndex < 2; rowIndex += 1) {
    const row = body.insertRow();
    for (let columnIndex = 0; columnIndex < 2; columnIndex += 1) {
      const cell = row.insertCell();
      cell.dataset.materialCell = 'true';
      cell.dataset.placeholder = 'Tulis';
      cell.className = 'min-w-0 min-h-14 whitespace-normal break-words border-b border-r border-slate-200 px-3.5 py-3 align-top [overflow-wrap:anywhere] last:border-r-0';
      if (rowIndex === 0) cell.style.textAlign = 'center';
      cell.append(document.createElement('br'));
    }
  }
  object.append(table);
  return object;
}

function MaterialContentEditorView({ value, onChange, toolbarScrollContext = 'page', theme = 'light' }: MaterialContentEditorProps) {
  const dark = theme === 'dark';
  const wrapperRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const selectionRangeRef = useRef<Range | null>(null);
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);
  const activeTableRef = useRef<HTMLElement | null>(null);
  const [activeTable, setActiveTable] = useState<HTMLElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolbarMenu, setToolbarMenu] = useState<'block' | 'align' | 'list' | 'more' | null>(null);
  const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0 });
  const [toolbarState, setToolbarState] = useState<ToolbarState>({
    hasEditorSelection: false,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    subscript: false,
    superscript: false,
    block: 'p',
    alignment: 'left',
    list: null,
    textColor: '#0f172a',
    highlightColor: MATERIAL_HIGHLIGHT_COLORS[0],
    highlightActive: false,
  });

  const updateToolbarState = useCallback(() => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    const anchorNode = selection?.anchorNode;
    if (!editor || !anchorNode || (anchorNode !== editor && !editor.contains(anchorNode))) return;
    if (selection.rangeCount) selectionRangeRef.current = selection.getRangeAt(0).cloneRange();

    const anchorElement = anchorNode instanceof Element ? anchorNode : anchorNode.parentElement;
    const blockElement = anchorElement?.closest<HTMLElement>('h1, h2, h3, blockquote, p, li, div');
    const tableCell = anchorElement?.closest<HTMLTableCellElement>('[data-material-cell]');
    const commandBlock = document.queryCommandValue('formatBlock').replace(/[<>]/g, '').toLowerCase();
    const block = anchorElement?.closest('blockquote') ? 'blockquote'
      : ['h1', 'h2', 'h3'].includes(commandBlock) ? commandBlock
        : blockElement && ['h1', 'h2', 'h3'].includes(blockElement.tagName.toLowerCase()) ? blockElement.tagName.toLowerCase()
          : 'p';
    const alignment = document.queryCommandState('justifyCenter') ? 'center'
      : document.queryCommandState('justifyRight') ? 'right'
        : document.queryCommandState('justifyFull') ? 'justify'
          : getTextAlignment(blockElement) || getTextAlignment(tableCell) || 'left';
    const list = document.queryCommandState('insertUnorderedList') ? 'bullet'
      : document.queryCommandState('insertOrderedList') ? 'numbered'
        : null;
    const textColor = colorInputValue(document.queryCommandValue('foreColor') || '#0f172a');
    const rawHighlight = document.queryCommandValue('hiliteColor') || document.queryCommandValue('backColor');
    const highlightActive = document.queryCommandState('hiliteColor') || document.queryCommandState('backColor')
      || Boolean(anchorElement?.closest('span[style*="background-color"]'));

    setToolbarState({
      hasEditorSelection: true,
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strike: document.queryCommandState('strikeThrough'),
      subscript: document.queryCommandState('subscript'),
      superscript: document.queryCommandState('superscript'),
      block,
      alignment,
      list,
      textColor,
      highlightColor: rawHighlight ? colorInputValue(rawHighlight) : MATERIAL_HIGHLIGHT_COLORS[0],
      highlightActive,
    });
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', updateToolbarState);
    return () => document.removeEventListener('selectionchange', updateToolbarState);
  }, [updateToolbarState]);

  function readEditor(editor: HTMLDivElement) {
    const blocks = Array.from(editor.childNodes).flatMap<MaterialContentBlock>((node) => {
      if (!(node instanceof HTMLElement)) {
        const text = node.textContent ?? '';
        if (!text) return [];
        const alignment = getTextAlignment(editor);
        const html = alignment
          ? sanitizeMaterialHtml(`<div style="text-align:${alignment}">${textToHtml(text)}</div>`)
          : undefined;
        return [{ type: 'text' as const, text, ...(html ? { html } : {}) }];
      }
      const tableObject = node.matches('[data-material-table-object]') ? node : node.querySelector<HTMLElement>('[data-material-table-object]');
      if (tableObject) {
        const tableRows = Array.from(tableObject.querySelectorAll('tr'));
        const rows = tableRows.map((row) => Array.from(row.cells).map(plainText));
        const htmlRows = tableRows.map((row) => Array.from(row.cells).map((cell) => {
          const alignment = getTextAlignment(cell);
          const cellHtml = alignment ? `<div style="text-align:${alignment}">${cell.innerHTML}</div>` : cell.innerHTML;
          return sanitizeMaterialHtml(cellHtml);
        }));
        return rows.length ? [{ type: 'table' as const, rows, htmlRows }] : [];
      }
      const isMaterialText = node.matches('div[data-material-text]');
      const nodeHtml = isMaterialText ? node.innerHTML : node.outerHTML;
      const alignment = getTextAlignment(node) || getTextAlignment(editor);
      const htmlSource = alignment
        ? `<div style="text-align:${alignment}">${nodeHtml}</div>`
        : nodeHtml;
      return [{ type: 'text' as const, text: plainText(node), html: sanitizeMaterialHtml(htmlSource) }];
    });
    onChange(serializeMaterialContent(blocks));
  }

  function runEditorCommand(command: string, value?: string) {
    const editor = editorRef.current;
    if (!editor) return;
    const selection = window.getSelection();
    const selectionIsInEditor = Boolean(selection?.anchorNode && (selection.anchorNode === editor || editor.contains(selection.anchorNode)));
    if (!selectionIsInEditor && selectionRangeRef.current && editor.contains(selectionRangeRef.current.startContainer)) {
      selection?.removeAllRanges();
      selection?.addRange(selectionRangeRef.current);
    }
    editor.focus();
    if (command === 'clearHighlight') {
      document.execCommand('hiliteColor', false, 'transparent');
      document.execCommand('backColor', false, 'transparent');
    } else {
      const commandValue = command === 'formatBlock' && value === 'blockquote' && toolbarState.block === 'blockquote' ? 'p' : value;
      document.execCommand(command, false, commandValue);
    }
    readEditor(editor);
    updateToolbarState();
    setToolbarMenu(null);
  }

  function focusCell(cell: HTMLTableCellElement) {
    const editor = editorRef.current;
    if (!editor) return;
    activeCellRef.current = cell;
    editor.focus();
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(false);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  function selectTable(tableObject: HTMLElement, openMenu = false) {
    activeTableRef.current = tableObject;
    setActiveTable(tableObject);
    setMenuOpen(openMenu);
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const wrapperRect = wrapper.getBoundingClientRect();
    const tableRect = tableObject.getBoundingClientRect();
    setMenuPosition({
      left: Math.max(0, Math.min(wrapperRect.width - 44, tableRect.right - wrapperRect.left - 44)),
      top: Math.max(0, tableRect.top - wrapperRect.top + 4),
    });
  }

  function insertTable() {
    const editor = editorRef.current;
    if (!editor) return;
    const object = createTableObject();
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const anchor = range?.commonAncestorContainer;
    const anchorElement = anchor instanceof HTMLElement ? anchor : anchor?.parentElement;
    const activeCell = anchorElement?.closest<HTMLTableCellElement>('[data-material-cell]');
    const paragraph = anchorElement?.closest<HTMLElement>('[data-material-text], p');

    if (activeCell && editor.contains(activeCell)) {
      const currentObject = activeCell.closest<HTMLElement>('[data-material-table-object]');
      currentObject?.after(object, createTextParagraph());
    } else if (range && editor.contains(range.commonAncestorContainer) && paragraph && editor.contains(paragraph)) {
      const beforeRange = range.cloneRange();
      beforeRange.selectNodeContents(paragraph);
      beforeRange.setEnd(range.startContainer, range.startOffset);
      const afterRange = range.cloneRange();
      afterRange.selectNodeContents(paragraph);
      afterRange.setStart(range.startContainer, range.startOffset);
      const beforeFragment = beforeRange.cloneContents();
      const afterFragment = afterRange.cloneContents();
      const beforeText = beforeFragment.textContent ?? '';
      const before = createTextParagraph();
      before.replaceChildren(beforeFragment);
      const after = createTextParagraph();
      after.replaceChildren(afterFragment);
      if (beforeText.trim()) paragraph.before(before);
      paragraph.replaceWith(object);
      object.after(after);
    } else if (range && editor.contains(range.commonAncestorContainer)) {
      range.deleteContents();
      range.insertNode(object);
      object.after(createTextParagraph());
    } else {
      editor.append(object, createTextParagraph());
    }

    selectTable(object);
    const firstCell = object.querySelector<HTMLTableCellElement>('[data-material-cell]');
    if (firstCell) focusCell(firstCell);
    readEditor(editor);
  }

  function updateTable(action: string, tableObject: HTMLElement) {
    const table = tableObject.querySelector('table');
    if (!table) return;

    if (action === 'remove-table') {
      const editor = editorRef.current;
      const nextParagraph = tableObject.nextElementSibling?.matches('[data-material-text]')
        ? tableObject.nextElementSibling as HTMLElement
        : createTextParagraph();
      if (!nextParagraph.isConnected) tableObject.after(nextParagraph);
      tableObject.remove();
      activeCellRef.current = null;
      activeTableRef.current = null;
      setActiveTable(null);
      setMenuOpen(false);
      editor?.focus();
      const range = document.createRange();
      range.selectNodeContents(nextParagraph);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      if (editor) readEditor(editor);
      return;
    }

    const activeCell = activeCellRef.current && tableObject.contains(activeCellRef.current)
      ? activeCellRef.current
      : table?.querySelector<HTMLTableCellElement>('[data-material-cell]') ?? null;
    if (!activeCell) return;
    const row = activeCell.parentElement as HTMLTableRowElement;
    const columnIndex = activeCell.cellIndex;
    let nextCell: HTMLTableCellElement | null = activeCell;

    if (action === 'add-row') {
      const newRow = table.tBodies[0].insertRow(row.rowIndex + 1);
      for (let index = 0; index < row.cells.length; index += 1) {
        const cell = newRow.insertCell();
        cell.dataset.materialCell = 'true';
        cell.dataset.placeholder = 'Tulis';
        cell.className = 'min-w-0 min-h-14 whitespace-normal break-words border-b border-r border-slate-200 px-3.5 py-3 align-top [overflow-wrap:anywhere] last:border-r-0';
        if (row.rowIndex === 0) cell.style.textAlign = 'center';
        cell.append(document.createElement('br'));
      }
      nextCell = newRow.cells[Math.min(columnIndex, newRow.cells.length - 1)];
    } else if (action === 'add-column') {
      Array.from(table.rows).forEach((currentRow) => {
        const cell = currentRow.insertCell(columnIndex + 1);
        cell.dataset.materialCell = 'true';
        cell.dataset.placeholder = 'Tulis';
        cell.className = 'min-w-0 min-h-14 whitespace-normal break-words border-b border-r border-slate-200 px-3.5 py-3 align-top [overflow-wrap:anywhere] last:border-r-0';
        cell.append(document.createElement('br'));
      });
      nextCell = row.cells[columnIndex + 1];
    } else if (action === 'remove-row' && table.rows.length > 1) {
      const nextRowIndex = Math.min(row.rowIndex, table.rows.length - 2);
      table.deleteRow(row.rowIndex);
      nextCell = table.rows[nextRowIndex]?.cells[Math.min(columnIndex, table.rows[nextRowIndex].cells.length - 1)] ?? null;
    } else if (action === 'remove-column' && row.cells.length > 1) {
      Array.from(table.rows).forEach((currentRow) => currentRow.deleteCell(columnIndex));
      nextCell = row.cells[Math.min(columnIndex, row.cells.length - 1)] ?? null;
    }

    if (nextCell) focusCell(nextCell);
    const editor = editorRef.current;
    if (editor) readEditor(editor);
  }

  function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const editor = editorRef.current;
    const commandButton = target.closest<HTMLButtonElement>('[data-editor-command]');
    if (commandButton?.dataset.editorCommand) {
      runEditorCommand(commandButton.dataset.editorCommand, commandButton.dataset.editorValue);
      return;
    }
    if (target.closest('[data-insert-table]')) {
      insertTable();
      return;
    }
    const tableObject = target.closest<HTMLElement>('[data-material-table-object]');
    if (tableObject && editor?.contains(tableObject)) {
      const cell = target.closest<HTMLTableCellElement>('[data-material-cell]');
      if (cell) activeCellRef.current = cell;
      selectTable(tableObject);
      return;
    }
    if (editor?.contains(target)) {
      activeTableRef.current = null;
      setActiveTable(null);
      setMenuOpen(false);
    }
  }

  function handleMouseDown(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-editor-toolbar]') && !target.closest('input[type="color"]')) event.preventDefault();
  }

  function runTableAction(action: string, event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (activeTableRef.current) updateTable(action, activeTableRef.current);
    setMenuOpen(false);
  }

  const toolbarButtonClass = (active = false) => `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${dark ? 'focus-visible:ring-offset-slate-900' : 'focus-visible:ring-offset-white'} ${active ? 'bg-blue-700 text-white shadow-sm hover:bg-blue-800' : dark ? 'text-slate-200 hover:bg-slate-700 hover:text-white' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-800'}`;
  const toolbarPanelClass = `absolute left-0 top-full z-50 mt-2 max-h-[min(70dvh,34rem)] w-full max-w-[420px] overflow-y-auto overscroll-contain rounded-2xl border p-3 shadow-[0_14px_36px_rgba(15,23,42,0.2)] sm:p-4 ${dark ? 'border-slate-700 bg-slate-900 text-slate-100' : 'border-blue-100 bg-white text-slate-900'}`;
  const toolbarMenuItemClass = `flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold transition ${dark ? 'text-slate-200 hover:bg-slate-700 hover:text-white' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-800'}`;
  const blockChoiceClass = (active: boolean) => `flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${active ? dark ? 'border-blue-500 bg-blue-950 text-blue-100 shadow-sm' : 'border-blue-300 bg-blue-50 text-blue-900 shadow-sm' : dark ? 'border-transparent text-slate-200 hover:bg-slate-800' : 'border-transparent text-slate-700 hover:bg-blue-50'}`;
  const toolbarSectionHeadingClass = dark ? 'text-sky-300' : 'text-blue-800';
  const toolbarMutedHeadingClass = dark ? 'text-slate-200' : 'text-slate-700';
  const toolbarCheckClass = dark ? 'text-sky-300' : 'text-blue-700';
  const toolbarSeparatorClass = dark ? 'bg-slate-700' : 'bg-blue-100';
  const toolbarMenuItemActiveClass = dark ? 'bg-blue-950 text-blue-200' : 'bg-blue-50 text-blue-800';
  const toolbarRingOffsetClass = dark ? 'ring-offset-slate-900' : 'ring-offset-white';
  const listChoiceClass = (active: boolean) => `flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left transition ${active ? dark ? 'border-blue-500 bg-blue-950 text-blue-100 shadow-sm' : 'border-blue-300 bg-blue-50 text-blue-900 shadow-sm' : dark ? 'border-slate-700 text-slate-200 hover:border-blue-700 hover:bg-slate-800' : 'border-slate-200 text-slate-700 hover:border-blue-200 hover:bg-blue-50'}`;
  const isPresetTextColor = !toolbarState.hasEditorSelection || MATERIAL_TEXT_COLORS.some((color) => color.toLowerCase() === toolbarState.textColor.toLowerCase());
  const toolbarStickyPositionClass = toolbarScrollContext === 'modal' ? 'top-0' : 'top-14 md:top-16';

  return (
    <div ref={wrapperRef} className="material-content-editor relative space-y-2" onClick={handleClick} onMouseDown={handleMouseDown}>
      <div>
        <label className={`block text-xs font-extrabold uppercase tracking-[0.12em] ${dark ? 'text-slate-200' : 'text-slate-700'}`}>Tulis materi kamu</label>
      </div>
      <div className="rounded-2xl">
        <div data-editor-toolbar="true" className={`sticky ${toolbarStickyPositionClass} z-30 -mx-1 rounded-t-2xl shadow-[0_6px_18px_rgba(15,23,42,0.12)] backdrop-blur-md ${dark ? 'bg-slate-900/95' : 'bg-white/95'}`}>
          <div className="relative">
          <div className="material-content-editor__toolbar-scroll overflow-x-auto overscroll-x-contain">
          <div role="toolbar" aria-label="Format materi" className={`flex min-h-[3.5rem] w-max min-w-full flex-nowrap items-center gap-1 rounded-t-2xl border p-1.5 ${dark ? 'border-slate-700 bg-slate-900' : 'border-blue-200 bg-white'}`}>
            <button type="button" className={`${toolbarButtonClass(toolbarMenu === 'block' || (toolbarState.hasEditorSelection && toolbarState.block !== 'p'))} w-11`} aria-label="Format paragraf" title="Format paragraf" aria-expanded={toolbarMenu === 'block'} onClick={() => setToolbarMenu((current) => current === 'block' ? null : 'block')}><Pilcrow className="h-4 w-4" /><ChevronDown className="h-3 w-3" /></button>
            <span aria-hidden="true" className={`mx-1 hidden h-6 w-px shrink-0 sm:block ${toolbarSeparatorClass}`} />
            <button type="button" data-editor-command="bold" className={toolbarButtonClass(toolbarState.hasEditorSelection && toolbarState.bold)} aria-label="Tebal" title="Tebal" aria-pressed={toolbarState.hasEditorSelection && toolbarState.bold}><Bold className="h-4 w-4" /></button>
            <button type="button" data-editor-command="italic" className={toolbarButtonClass(toolbarState.hasEditorSelection && toolbarState.italic)} aria-label="Miring" title="Miring" aria-pressed={toolbarState.hasEditorSelection && toolbarState.italic}><Italic className="h-4 w-4" /></button>
            <button type="button" data-editor-command="formatBlock" data-editor-value="blockquote" className={toolbarButtonClass(toolbarState.hasEditorSelection && toolbarState.block === 'blockquote')} aria-label="Kutipan" title="Kutipan" aria-pressed={toolbarState.hasEditorSelection && toolbarState.block === 'blockquote'}><Quote className="h-4 w-4" /></button>
            <span aria-hidden="true" className={`mx-1 hidden h-6 w-px shrink-0 sm:block ${toolbarSeparatorClass}`} />
            <button type="button" className={`${toolbarButtonClass(toolbarMenu === 'align' || (toolbarState.hasEditorSelection && toolbarState.alignment !== 'left'))} w-11`} aria-label="Perataan teks" title="Perataan teks" aria-expanded={toolbarMenu === 'align'} onClick={() => setToolbarMenu((current) => current === 'align' ? null : 'align')}>
              {toolbarState.alignment === 'center' ? <AlignCenter className="h-4 w-4" /> : toolbarState.alignment === 'right' ? <AlignRight className="h-4 w-4" /> : toolbarState.alignment === 'justify' ? <AlignJustify className="h-4 w-4" /> : <AlignLeft className="h-4 w-4" />}
              <ChevronDown className="h-3 w-3" />
            </button>
            <button type="button" className={`${toolbarButtonClass(toolbarMenu === 'list' || (toolbarState.hasEditorSelection && toolbarState.list !== null))} w-11`} aria-label="Daftar" title="Daftar" aria-expanded={toolbarMenu === 'list'} onClick={() => setToolbarMenu((current) => current === 'list' ? null : 'list')}>
              {toolbarState.list === 'numbered' ? <ListOrdered className="h-4 w-4" /> : <List className="h-4 w-4" />}
              <ChevronDown className="h-3 w-3" />
            </button>
            <span aria-hidden="true" className={`mx-1 hidden h-6 w-px shrink-0 sm:block ${toolbarSeparatorClass}`} />
            <button type="button" data-insert-table="true" className={toolbarButtonClass()} aria-label="Sisipkan tabel" title="Sisipkan tabel"><Table2 className="h-4 w-4" /></button>
            <button type="button" className={toolbarButtonClass(toolbarMenu === 'more')} aria-label="Format lainnya" title="Format lainnya" aria-expanded={toolbarMenu === 'more'} onClick={() => setToolbarMenu((current) => current === 'more' ? null : 'more')}><Ellipsis className="h-5 w-5" /></button>
          </div>
          </div>
          {toolbarMenu === 'block' && <div className={toolbarPanelClass} role="group" aria-label="Gaya teks">
            <div className={`mb-2 px-1 text-xs font-bold uppercase tracking-wide ${toolbarSectionHeadingClass}`}>Gaya teks</div>
            <div className="grid grid-cols-2 gap-1">
              <button type="button" data-editor-command="formatBlock" data-editor-value="p" className={blockChoiceClass(toolbarState.hasEditorSelection && toolbarState.block === 'p')}><Pilcrow className="h-4 w-4" /><span className="flex-1 text-sm">Paragraf</span>{toolbarState.hasEditorSelection && toolbarState.block === 'p' && <Check className={`h-4 w-4 ${toolbarCheckClass}`} />}</button>
              <button type="button" data-editor-command="formatBlock" data-editor-value="h1" className={blockChoiceClass(toolbarState.hasEditorSelection && toolbarState.block === 'h1')}><span className="w-4 text-[10px] font-black">H1</span><span className="flex-1 text-base font-bold">Heading 1</span>{toolbarState.hasEditorSelection && toolbarState.block === 'h1' && <Check className={`h-4 w-4 ${toolbarCheckClass}`} />}</button>
              <button type="button" data-editor-command="formatBlock" data-editor-value="h2" className={blockChoiceClass(toolbarState.hasEditorSelection && toolbarState.block === 'h2')}><span className="w-4 text-[10px] font-black">H2</span><span className="flex-1 text-sm font-bold">Heading 2</span>{toolbarState.hasEditorSelection && toolbarState.block === 'h2' && <Check className={`h-4 w-4 ${toolbarCheckClass}`} />}</button>
              <button type="button" data-editor-command="formatBlock" data-editor-value="h3" className={blockChoiceClass(toolbarState.hasEditorSelection && toolbarState.block === 'h3')}><span className="w-4 text-[10px] font-black">H3</span><span className="flex-1 text-sm font-semibold">Heading 3</span>{toolbarState.hasEditorSelection && toolbarState.block === 'h3' && <Check className={`h-4 w-4 ${toolbarCheckClass}`} />}</button>
            </div>
          </div>}
          {toolbarMenu === 'align' && <div className={toolbarPanelClass} role="group" aria-label="Perataan paragraf">
            <div className={`mb-2 px-1 text-xs font-bold uppercase tracking-wide ${toolbarSectionHeadingClass}`}>Perataan</div>
            <div className="grid grid-cols-2 gap-1">
              <button type="button" data-editor-command="justifyLeft" className={`${toolbarMenuItemClass} ${toolbarState.hasEditorSelection && toolbarState.alignment === 'left' ? toolbarMenuItemActiveClass : ''}`}><AlignLeft className="h-4 w-4" /> Rata kiri {toolbarState.hasEditorSelection && toolbarState.alignment === 'left' && <Check className="ml-auto h-4 w-4" />}</button>
              <button type="button" data-editor-command="justifyCenter" className={`${toolbarMenuItemClass} ${toolbarState.hasEditorSelection && toolbarState.alignment === 'center' ? toolbarMenuItemActiveClass : ''}`}><AlignCenter className="h-4 w-4" /> Rata tengah {toolbarState.hasEditorSelection && toolbarState.alignment === 'center' && <Check className="ml-auto h-4 w-4" />}</button>
              <button type="button" data-editor-command="justifyRight" className={`${toolbarMenuItemClass} ${toolbarState.hasEditorSelection && toolbarState.alignment === 'right' ? toolbarMenuItemActiveClass : ''}`}><AlignRight className="h-4 w-4" /> Rata kanan {toolbarState.hasEditorSelection && toolbarState.alignment === 'right' && <Check className="ml-auto h-4 w-4" />}</button>
              <button type="button" data-editor-command="justifyFull" className={`${toolbarMenuItemClass} ${toolbarState.hasEditorSelection && toolbarState.alignment === 'justify' ? toolbarMenuItemActiveClass : ''}`}><AlignJustify className="h-4 w-4" /> Rata kiri-kanan {toolbarState.hasEditorSelection && toolbarState.alignment === 'justify' && <Check className="ml-auto h-4 w-4" />}</button>
            </div>
          </div>}
          {toolbarMenu === 'list' && <div className={toolbarPanelClass} role="group" aria-label="Jenis daftar">
            <div className={`mb-2 px-1 text-xs font-bold uppercase tracking-wide ${toolbarSectionHeadingClass}`}>Daftar</div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" data-editor-command="insertUnorderedList" className={listChoiceClass(toolbarState.hasEditorSelection && toolbarState.list === 'bullet')}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${dark ? 'bg-blue-950 text-sky-300' : 'bg-blue-50 text-blue-800'}`}><List className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold">Daftar poin</span><span className={`mt-0.5 block text-xs ${dark ? 'text-slate-300' : 'text-slate-600'}`}>• Tiap baris punya poin</span></span>
                {toolbarState.hasEditorSelection && toolbarState.list === 'bullet' && <Check className={`h-4 w-4 shrink-0 ${toolbarCheckClass}`} />}
              </button>
              <button type="button" data-editor-command="insertOrderedList" className={listChoiceClass(toolbarState.hasEditorSelection && toolbarState.list === 'numbered')}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${dark ? 'bg-blue-950 text-sky-300' : 'bg-blue-50 text-blue-800'}`}><ListOrdered className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold">Daftar bernomor</span><span className={`mt-0.5 block text-xs ${dark ? 'text-slate-300' : 'text-slate-600'}`}>1, 2, 3 untuk tiap baris</span></span>
                {toolbarState.hasEditorSelection && toolbarState.list === 'numbered' && <Check className={`h-4 w-4 shrink-0 ${toolbarCheckClass}`} />}
              </button>
            </div>
          </div>}
          {toolbarMenu === 'more' && <div className={toolbarPanelClass} aria-label="Format teks lanjutan">
            <div className={`mb-2 px-1 text-xs font-bold uppercase tracking-wide ${toolbarSectionHeadingClass}`}>Format teks</div>
            <div className="flex flex-wrap gap-1">
              <button type="button" data-editor-command="underline" className={toolbarButtonClass(toolbarState.hasEditorSelection && toolbarState.underline)} aria-label="Garis bawah" title="Garis bawah" aria-pressed={toolbarState.hasEditorSelection && toolbarState.underline}><Underline className="h-4 w-4" /></button>
              <button type="button" data-editor-command="strikeThrough" className={toolbarButtonClass(toolbarState.hasEditorSelection && toolbarState.strike)} aria-label="Coret" title="Coret" aria-pressed={toolbarState.hasEditorSelection && toolbarState.strike}><Strikethrough className="h-4 w-4" /></button>
              <button type="button" data-editor-command="subscript" className={toolbarButtonClass(toolbarState.hasEditorSelection && toolbarState.subscript)} aria-label="Subskrip" title="Subskrip" aria-pressed={toolbarState.hasEditorSelection && toolbarState.subscript}><Subscript className="h-4 w-4" /></button>
              <button type="button" data-editor-command="superscript" className={toolbarButtonClass(toolbarState.hasEditorSelection && toolbarState.superscript)} aria-label="Superskrip" title="Superskrip" aria-pressed={toolbarState.hasEditorSelection && toolbarState.superscript}><Superscript className="h-4 w-4" /></button>
              <button type="button" data-editor-command="insertHorizontalRule" className={toolbarButtonClass()} aria-label="Sisipkan garis" title="Sisipkan garis"><Minus className="h-4 w-4" /></button>
            </div>
            <div className={`my-3 h-px ${dark ? 'bg-slate-700' : 'bg-slate-200'}`} />
            <div className={`mb-2 px-1 text-xs font-bold uppercase tracking-wide ${toolbarMutedHeadingClass}`}>Warna teks</div>
            <div className="mb-3 flex flex-wrap items-center gap-1">
              {MATERIAL_TEXT_COLORS.map((color) => <button key={color} type="button" data-editor-command="foreColor" data-editor-value={color} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${dark ? 'hover:bg-slate-700' : 'hover:bg-blue-50'}`} aria-label={`Warna teks ${color}`} aria-pressed={toolbarState.hasEditorSelection && toolbarState.textColor.toLowerCase() === color.toLowerCase()} title={`Warna teks ${color}`}><span className={`h-7 w-7 rounded-full border ${dark ? 'border-slate-600' : 'border-slate-300'} ${toolbarState.hasEditorSelection && toolbarState.textColor.toLowerCase() === color.toLowerCase() ? `ring-2 ring-blue-600 ring-offset-2 ${toolbarRingOffsetClass}` : ''}`} style={{ backgroundColor: color }} /></button>)}
              <label className={`relative flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-xl border text-sm font-bold transition ${dark ? 'border-slate-600 hover:bg-slate-700' : 'border-slate-300 hover:bg-blue-50'} ${isPresetTextColor ? dark ? 'text-slate-200' : 'text-slate-700' : `ring-2 ring-blue-600 ring-offset-2 ${toolbarRingOffsetClass}`}`} style={{ color: toolbarState.textColor }} title="Warna teks kustom">
                A
                <input type="color" aria-label="Pilih warna teks kustom" value={toolbarState.textColor} onChange={(event) => runEditorCommand('foreColor', event.currentTarget.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
              </label>
            </div>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className={`text-xs font-bold uppercase tracking-wide ${toolbarMutedHeadingClass}`}>Warna sorot</span>
              {toolbarState.hasEditorSelection && toolbarState.highlightActive && <button type="button" data-editor-command="clearHighlight" className={`min-h-11 px-2 text-xs font-semibold ${dark ? 'text-sky-300 hover:text-sky-200' : 'text-blue-700 hover:text-blue-900'}`}>Hapus sorotan</button>}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {MATERIAL_HIGHLIGHT_COLORS.map((color) => <button key={color} type="button" data-editor-command="hiliteColor" data-editor-value={color} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${dark ? 'hover:bg-slate-700' : 'hover:bg-blue-50'}`} aria-label={`Sorot dengan warna ${color}`} aria-pressed={toolbarState.hasEditorSelection && toolbarState.highlightActive && toolbarState.highlightColor.toLowerCase() === color.toLowerCase()} title={`Sorot ${color}`}><span className={`flex h-7 w-7 items-center justify-center rounded-full border ${dark ? 'border-slate-600' : 'border-slate-300'} ${toolbarState.hasEditorSelection && toolbarState.highlightActive && toolbarState.highlightColor.toLowerCase() === color.toLowerCase() ? `ring-2 ring-blue-600 ring-offset-2 ${toolbarRingOffsetClass}` : ''}`} style={{ backgroundColor: color }}><Highlighter className="h-3.5 w-3.5 text-slate-700" /></span></button>)}
            </div>
            <div className={`my-3 h-px ${dark ? 'bg-slate-700' : 'bg-slate-200'}`} />
            <button type="button" data-editor-command="removeFormat" className={toolbarMenuItemClass}><Eraser className="h-4 w-4" /> Hapus semua format</button>
          </div>}
          </div>
        </div>
        <MaterialContentSurface value={value} editorRef={editorRef} theme={theme} onInput={(event) => { readEditor(event.currentTarget); updateToolbarState(); }} />
      </div>
      {activeTable && editorRef.current?.contains(activeTable) && <div className="absolute z-30" style={{ left: menuPosition.left, top: menuPosition.top }}>
        <button type="button" data-table-menu-toggle="true" onClick={(event) => { event.stopPropagation(); setMenuOpen((isOpen) => !isOpen); }} className={`flex h-11 w-11 items-center justify-center rounded-xl border shadow-sm ${dark ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`} aria-label="Aksi tabel" title="Aksi tabel"><Ellipsis className="h-5 w-5" /></button>
        {menuOpen && <div className={`absolute right-0 top-full mt-1 grid w-40 grid-cols-2 gap-1 rounded-xl border p-2 shadow-lg ${dark ? 'border-slate-700 bg-slate-900' : 'border-slate-300 bg-white'}`}>
          <button type="button" data-table-action="add-row" onClick={(event) => runTableAction('add-row', event)} className={`flex h-11 items-center justify-center rounded-lg ${dark ? 'text-slate-200 hover:bg-slate-700' : 'text-slate-700 hover:bg-blue-50'}`} aria-label="Tambah baris" title="Tambah baris"><Rows3 className="h-5 w-5" /><Plus className="-ml-1 h-3.5 w-3.5" /></button>
          <button type="button" data-table-action="add-column" onClick={(event) => runTableAction('add-column', event)} className={`flex h-11 items-center justify-center rounded-lg ${dark ? 'text-slate-200 hover:bg-slate-700' : 'text-slate-700 hover:bg-blue-50'}`} aria-label="Tambah kolom" title="Tambah kolom"><Columns3 className="h-5 w-5" /><Plus className="-ml-1 h-3.5 w-3.5" /></button>
          <button type="button" data-table-action="remove-row" onClick={(event) => runTableAction('remove-row', event)} className={`flex h-11 items-center justify-center rounded-lg ${dark ? 'text-slate-200 hover:bg-red-950' : 'text-slate-700 hover:bg-red-50'}`} aria-label="Hapus baris" title="Hapus baris"><Rows3 className="h-5 w-5" /><Minus className="-ml-1 h-3.5 w-3.5" /></button>
          <button type="button" data-table-action="remove-column" onClick={(event) => runTableAction('remove-column', event)} className={`flex h-11 items-center justify-center rounded-lg ${dark ? 'text-slate-200 hover:bg-red-950' : 'text-slate-700 hover:bg-red-50'}`} aria-label="Hapus kolom" title="Hapus kolom"><Columns3 className="h-5 w-5" /><Minus className="-ml-1 h-3.5 w-3.5" /></button>
          <button type="button" data-table-action="remove-table" onClick={(event) => runTableAction('remove-table', event)} className="col-span-2 flex h-11 items-center justify-center rounded-lg text-red-700 hover:bg-red-50" aria-label="Hapus tabel" title="Hapus tabel"><Trash2 className="h-5 w-5" /></button>
        </div>}
      </div>}
    </div>
  );
}

// Keep React from reconciling the live editable DOM and moving the user's caret.
export const MaterialContentEditor = memo(
  MaterialContentEditorView,
  (previous, next) => previous.toolbarScrollContext === next.toolbarScrollContext && previous.theme === next.theme,
);