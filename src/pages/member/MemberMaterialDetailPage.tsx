import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, BookOpen, CalendarDays, ChevronDown, ChevronUp, Clock3, Expand, LocateFixed, Moon, Minus, Pencil, Plus, RotateCcw, Save, Shrink, Star, Sun, Trash2, ZoomIn } from 'lucide-react';
import type { Router } from '@/lib/router';
import type { Material, MaterialNode } from '@/lib/types';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/format';
import { MaterialContentEditor } from '@/components/MaterialContentEditor';
import { parseMaterialContent, sanitizeMaterialHtml, type MaterialContentBlock } from '@/lib/material-content';
import { MemberModal } from '@/components/member/MemberModal';
import { SlidingTabIndicator } from '@/components/ui/SlidingTabIndicator';
import { MaterialDurationInput } from '@/components/MaterialDurationInput';
import { formatEstimatedDuration, isEstimatedDurationInputValid, parseEstimatedDuration } from '@/lib/material-duration';
import { acquireBodyScrollLock } from '@/lib/body-scroll-lock';
import { useAppDialog } from '@/components/ui/AppDialogProvider';

type DetailTab = 'current' | 'previous';
type ReadingTheme = 'light' | 'dark';
type CanvasOffset = { x: number; y: number };
type CanvasPointer = { x: number; y: number; pointerType: string };
type CanvasGesture =
  | { type: 'pan'; pointerId: number; startX: number; startY: number; startOffset: CanvasOffset }
  | { type: 'pinch'; pointerIds: [number, number]; startDistance: number; startScale: number; startOffset: CanvasOffset; startMidpoint: CanvasOffset };

const RATING_LABELS = ['Cuma Niat', 'Maksa Lucu', 'Berpotensi', 'Mulai Kena', 'Lumayan Pecah', 'Solid Ini'];
const MATERIAL_RICH_TEXT_CLASS = 'break-words [&_p]:mb-2 [&_p:last-child]:mb-0 [&_h1]:mb-4 [&_h1]:text-2xl [&_h1]:font-black [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_blockquote]:mx-0 [&_blockquote]:my-3 [&_blockquote]:rounded-r-lg [&_blockquote]:border-l-4 [&_blockquote]:border-blue-500 [&_blockquote]:py-1 [&_blockquote]:pl-4 [&_blockquote]:italic [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1';

function renderMaterialBlocks(blocks: MaterialContentBlock[], readingTheme?: ReadingTheme) {
  const isNight = readingTheme === 'dark';
  return blocks.map((block, blockIndex) => block.type === 'text' ? (
    block.html
      ? <div key={`text-${blockIndex}`} className={MATERIAL_RICH_TEXT_CLASS} dangerouslySetInnerHTML={{ __html: sanitizeMaterialHtml(block.html) }} />
      : <p key={`text-${blockIndex}`} className="whitespace-pre-line break-words">{block.text}</p>
  ) : (
    <div key={`table-${blockIndex}`} className={`my-4 w-full min-w-0 max-w-full overflow-hidden rounded-lg border ${isNight ? 'border-slate-700' : 'border-slate-300'}`}>
      <table className="w-full min-w-0 table-fixed border-collapse text-left text-[13px] leading-6 sm:text-sm">
        <tbody>{block.rows.map((row, rowIndex) => <tr key={`row-${rowIndex}`} className={isNight ? 'border-b border-slate-700 last:border-b-0' : 'border-b border-slate-200 last:border-b-0'}>{row.map((cell, cellIndex) => {
          const cellHtml = block.htmlRows?.[rowIndex]?.[cellIndex];
          return <td key={`cell-${cellIndex}`} className={`min-w-0 whitespace-normal break-words [overflow-wrap:anywhere] border-r p-2 align-top last:border-r-0 sm:p-3 ${rowIndex === 0 ? 'text-center' : ''} ${isNight ? 'border-slate-700' : 'border-slate-200'}`}>
            {cellHtml
              ? <div className={MATERIAL_RICH_TEXT_CLASS} dangerouslySetInnerHTML={{ __html: sanitizeMaterialHtml(cellHtml) }} />
              : cell || '\u00a0'}
          </td>;
        })}</tr>)}</tbody>
      </table>
    </div>
  ));
}

export function MemberMaterialDetailPage({ router, id }: { router: Router; id: string }) {
  const { user } = useAuth();
  const { confirm } = useAppDialog();
  const [material, setMaterial] = useState<Material | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<DetailTab>('current');
  const versionTabsRef = useRef<HTMLDivElement>(null);
  const [readingMode, setReadingMode] = useState(false);
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>('light');
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [saveConfirmationOpen, setSaveConfirmationOpen] = useState(false);
  const [leaveConfirmationOpen, setLeaveConfirmationOpen] = useState(false);
  const [rewriteDraftRecovered, setRewriteDraftRecovered] = useState(false);
  const [materialContentCollapsed, setMaterialContentCollapsed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ title: '', theme: '', premis: '', estimated_duration: '', content: '', rating: '', personal_note: '' });
  const [nodes, setNodes] = useState<MaterialNode[]>([]);
  const [nodeForm, setNodeForm] = useState({ title: '', type: 'Ide', content: '' });
  const [nodeParentId, setNodeParentId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [showNodeForm, setShowNodeForm] = useState(false);
  const [canvasScale, setCanvasScale] = useState(1);
  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 });
  const [draggingCanvas, setDraggingCanvas] = useState(false);
  const [mappingFullscreen, setMappingFullscreen] = useState(false);
  const editFormRef = useRef<HTMLFormElement>(null);
  const mappingSectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const canvasOffsetRef = useRef(canvasOffset);
  const canvasScaleRef = useRef(canvasScale);
  const canvasPointersRef = useRef(new Map<number, CanvasPointer>());
  const canvasGestureRef = useRef<CanvasGesture | null>(null);
  const pendingLeaveRef = useRef<(() => void) | null>(null);
  const allowBrowserBackRef = useRef(false);
  const rewriteDraftKey = `member-material-rewrite:${user?.id ?? ''}:${id}`;
  const hasUnsavedRewrite = Boolean(editing && material && (
    form.title !== material.title
    || form.theme !== material.theme
    || form.premis !== (material.premis ?? '')
    || form.estimated_duration !== (material.estimated_duration == null ? '' : String(material.estimated_duration))
    || form.content !== material.content
    || form.rating !== (material.rating ? String(material.rating) : '')
    || form.personal_note !== (material.personal_note ?? '')
  ));

  useEffect(() => {
    if (!mappingFullscreen) return;
    return acquireBodyScrollLock();
  }, [mappingFullscreen]);

  useEffect(() => {
    if (!editing || readingMode) return;
    const frame = window.requestAnimationFrame(() => editFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    return () => window.cancelAnimationFrame(frame);
  }, [editing, readingMode]);

  useEffect(() => {
    const keyboardOpenClass = 'material-editor-keyboard-open';
    const visualViewport = window.visualViewport;
    let frame = 0;
    const updateKeyboardState = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const activeElement = document.activeElement;
        const editingText = activeElement instanceof HTMLElement
          && Boolean(editFormRef.current?.contains(activeElement))
          && (activeElement.isContentEditable || activeElement.matches('input, textarea, [contenteditable="true"]'));
        const visibleBottom = visualViewport
          ? visualViewport.offsetTop + visualViewport.height
          : window.innerHeight;
        const keyboardVisible = window.innerHeight - visibleBottom > 120;
        document.body.classList.toggle(keyboardOpenClass, Boolean(editing && editingText && keyboardVisible));
      });
    };

    window.addEventListener('focusin', updateKeyboardState);
    window.addEventListener('focusout', updateKeyboardState);
    window.addEventListener('resize', updateKeyboardState);
    visualViewport?.addEventListener('resize', updateKeyboardState);
    visualViewport?.addEventListener('scroll', updateKeyboardState);
    updateKeyboardState();

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.classList.remove(keyboardOpenClass);
      window.removeEventListener('focusin', updateKeyboardState);
      window.removeEventListener('focusout', updateKeyboardState);
      window.removeEventListener('resize', updateKeyboardState);
      visualViewport?.removeEventListener('resize', updateKeyboardState);
      visualViewport?.removeEventListener('scroll', updateKeyboardState);
    };
  }, [editing]);

  const loadMaterial = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    const { data, error: loadError } = await supabase.from('materials').select('*').eq('id', id).eq('user_id', user.id).maybeSingle();
    if (loadError || !data) setError('Materi tidak ditemukan atau tidak dapat diakses.');
    const row = data as Material | null;
    setMaterial(row);
    if (row) {
      const originalForm = { title: row.title, theme: row.theme, premis: row.premis ?? '', estimated_duration: row.estimated_duration == null ? '' : String(row.estimated_duration), content: row.content, rating: row.rating ? String(row.rating) : '', personal_note: row.personal_note ?? '' };
      let restoredForm = originalForm;
      try {
        const savedDraft = window.sessionStorage.getItem(rewriteDraftKey);
        if (savedDraft) {
          const parsed: unknown = JSON.parse(savedDraft);
          const draftFields = ['title', 'theme', 'premis', 'estimated_duration', 'content', 'rating', 'personal_note'];
          if (parsed && typeof parsed === 'object' && draftFields.every((key) => typeof (parsed as Record<string, unknown>)[key] === 'string')) {
            restoredForm = parsed as typeof originalForm;
            if (draftFields.some((key) => restoredForm[key as keyof typeof originalForm] !== originalForm[key as keyof typeof originalForm])) {
              setEditing(true);
              setRewriteDraftRecovered(true);
            }
          }
        }
      } catch (draftError) {
        console.error('Draft rewrite materi gagal dipulihkan.', draftError);
      }
      setForm(restoredForm);
    }
    const { data: nodeData } = await supabase.from('material_nodes').select('*').eq('material_id', id).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    setNodes((nodeData as MaterialNode[]) ?? []);
    setLoading(false);
  }, [id, rewriteDraftKey, user?.id]);

  useEffect(() => { void loadMaterial(); }, [loadMaterial]);

  useEffect(() => {
    if (!hasUnsavedRewrite || !material || !user?.id) return;
    try {
      window.sessionStorage.setItem(rewriteDraftKey, JSON.stringify(form));
    } catch (draftError) {
      console.error('Draft rewrite materi gagal disimpan di sesi ini.', draftError);
    }
  }, [form, hasUnsavedRewrite, material, rewriteDraftKey, user?.id]);

  useEffect(() => {
    if (!hasUnsavedRewrite) return;
    const editorUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const onPopState = () => {
      if (allowBrowserBackRef.current) {
        allowBrowserBackRef.current = false;
        return;
      }
      window.history.pushState({ materialEditorGuard: true }, '', editorUrl);
      pendingLeaveRef.current = () => {
        allowBrowserBackRef.current = true;
        window.history.back();
      };
      setLeaveConfirmationOpen(true);
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('popstate', onPopState, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('popstate', onPopState, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [hasUnsavedRewrite]);

  function requestLeave(action: () => void) {
    if (!hasUnsavedRewrite) {
      action();
      return;
    }
    pendingLeaveRef.current = action;
    setLeaveConfirmationOpen(true);
  }

  function toggleReadingRewrite() {
    setEditing(true);
  }

  function closeReadingMode() {
    if (!editing) {
      setReadingMode(false);
      return;
    }
    requestLeave(() => {
      setReadingMode(false);
      setEditing(false);
    });
  }

  function dismissLeaveConfirmation() {
    pendingLeaveRef.current = null;
    setLeaveConfirmationOpen(false);
  }

  function discardRewriteAndLeave() {
    try {
      window.sessionStorage.removeItem(rewriteDraftKey);
    } catch (draftError) {
      console.error('Draft rewrite materi gagal dihapus dari sesi ini.', draftError);
    }
    if (material) {
      setForm({
        title: material.title,
        theme: material.theme,
        premis: material.premis ?? '',
        estimated_duration: material.estimated_duration == null ? '' : String(material.estimated_duration),
        content: material.content,
        rating: material.rating ? String(material.rating) : '',
        personal_note: material.personal_note ?? '',
      });
    }
    setEditing(false);
    setLeaveConfirmationOpen(false);
    pendingLeaveRef.current?.();
    pendingLeaveRef.current = null;
  }

  async function saveRewriteAndLeave() {
    if (!await saveChanges()) return;
    setLeaveConfirmationOpen(false);
    pendingLeaveRef.current?.();
    pendingLeaveRef.current = null;
  }

  async function saveChanges(): Promise<boolean> {
    if (!user?.id || !material) return false;
    if (!form.title.trim() || !form.theme.trim() || !form.content.trim()) {
      setError('Judul, tema, dan materi wajib diisi.');
      return false;
    }
    if (!isEstimatedDurationInputValid(form.estimated_duration)) {
      setError('Estimasi durasi harus berupa angka menit lebih besar dari 0.');
      return false;
    }
    setSaving(true);
    setError('');
    const contentChanged = form.content.trim() !== material.content;
    const payload = {
      title: form.title.trim(),
      theme: form.theme.trim(),
      premis: form.premis.trim() || null,
      estimated_duration: parseEstimatedDuration(form.estimated_duration),
      content: form.content.trim(),
      previous_content: contentChanged ? material.content : material.previous_content,
      previous_updated_at: contentChanged ? material.updated_at : material.previous_updated_at,
      rating: form.rating ? Number(form.rating) : null,
      personal_note: form.personal_note.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error: saveError } = await supabase.from('materials').update(payload).eq('id', material.id).eq('user_id', user.id);
    setSaving(false);
    if (saveError) {
      setError(`Materi gagal disimpan: ${saveError.message}`);
      return false;
    }
    try {
      window.sessionStorage.removeItem(rewriteDraftKey);
    } catch (draftError) {
      console.error('Draft rewrite materi gagal dihapus dari sesi ini.', draftError);
    }
    setRewriteDraftRecovered(false);
    setEditing(false);
    await loadMaterial();
    return true;
  }

  function confirmRewriteSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaveConfirmationOpen(true);
  }

  async function deleteMaterial() {
    if (!user?.id || !material) return;
    const { error: deleteError } = await supabase.from('materials').delete().eq('id', material.id).eq('user_id', user.id);
    if (deleteError) {
      setError(`Materi gagal dihapus: ${deleteError.message}`);
      return;
    }
    router.navigate('/member/materials');
  }

  async function restorePrevious() {
    if (!user?.id || !material?.previous_content || !await confirm('Pulihkan versi sebelumnya menjadi versi sekarang?', { title: 'Pulihkan Versi Sebelumnya?', confirmLabel: 'Ya, Pulihkan' })) return;
    setSaving(true);
    const { error: restoreError } = await supabase.from('materials').update({
      content: material.previous_content,
      previous_content: material.content,
      previous_updated_at: material.updated_at,
      updated_at: new Date().toISOString(),
    }).eq('id', material.id).eq('user_id', user.id);
    setSaving(false);
    if (restoreError) {
      setError(`Versi gagal dipulihkan: ${restoreError.message}`);
      return;
    }
    setTab('current');
    await loadMaterial();
  }

  function resetNodeForm(parentId: string | null = null) {
      setShowNodeForm(true);
      setNodeParentId(parentId);
      setEditingNodeId(null);
      setNodeForm({ title: '', type: 'Ide', content: '' });
    }

  function editNode(node: MaterialNode) {
      setShowNodeForm(true);
      setEditingNodeId(node.id);
      setNodeParentId(node.parent_id);
      setNodeForm({ title: node.title, type: node.type, content: node.content ?? '' });
    }

  async function saveNode(event: React.FormEvent) {
      event.preventDefault();
      if (!user?.id || !material || !nodeForm.title.trim()) return;
      setSaving(true);
      const payload = { title: nodeForm.title.trim(), type: nodeForm.type.trim() || 'Ide', content: nodeForm.content.trim() || null, updated_at: new Date().toISOString() };
      const result = editingNodeId
        ? await supabase.from('material_nodes').update(payload).eq('id', editingNodeId).eq('material_id', material.id)
        : await supabase.from('material_nodes').insert({ ...payload, material_id: material.id, parent_id: nodeParentId, sort_order: nodes.filter((node) => node.parent_id === nodeParentId).length });
      setSaving(false);
      if (result.error) {
        setError(`Mapping gagal disimpan: ${result.error.message}`);
        return;
      }
      resetNodeForm();
      setShowNodeForm(false);
      const { data } = await supabase.from('material_nodes').select('*').eq('material_id', material.id).order('sort_order', { ascending: true }).order('created_at', { ascending: true });
      setNodes((data as MaterialNode[]) ?? []);
    }

  async function deleteNode(node: MaterialNode) {
      if (!await confirm(`Hapus node "${node.title}" beserta cabangnya?`, { title: 'Hapus Bagian Materi?', destructive: true, confirmLabel: 'Ya, Hapus' })) return;
      const { error: deleteError } = await supabase.from('material_nodes').delete().eq('id', node.id).eq('material_id', material?.id);
      if (deleteError) {
        setError(`Node gagal dihapus: ${deleteError.message}`);
        return;
      }
      setNodes((current) => {
        const removed = new Set([node.id]);
        let changed = true;
        while (changed) {
          changed = false;
          current.forEach((item) => {
            if (item.parent_id && removed.has(item.parent_id) && !removed.has(item.id)) {
              removed.add(item.id);
              changed = true;
            }
          });
        }
        return current.filter((item) => !removed.has(item.id));
      });
    }

  const mindMap = useMemo(() => {
    const children = new Map<string | null, MaterialNode[]>();
    nodes.forEach((node) => children.set(node.parent_id, [...(children.get(node.parent_id) ?? []), node]));
    const positions = new Map<string, { x: number; y: number }>();
    const place = (node: MaterialNode, x: number, y: number, depth: number) => {
      positions.set(node.id, { x, y });
      const childNodes = children.get(node.id) ?? [];
      const radius = Math.max(170, 235 - depth * 22);
      childNodes.forEach((child, index) => {
        const angle = (-Math.PI / 2) + (index / Math.max(1, childNodes.length)) * Math.PI * 2;
        place(child, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, depth + 1);
      });
    };
    (children.get(null) ?? []).forEach((node, index) => place(node, 520 + index * 280, 360, 0));
    const allPositions = Array.from(positions.values());
    const minX = Math.min(0, ...allPositions.map((position) => position.x - 12));
    const minY = Math.min(0, ...allPositions.map((position) => position.y - 12));
    const normalizedPositions = new Map(Array.from(positions.entries()).map(([id, position]) => [id, { x: position.x - minX + 12, y: position.y - minY + 12 }]));
    const positionedNodes = Array.from(normalizedPositions.values());
    for (let pass = 0; pass < positionedNodes.length * 2; pass += 1) {
      let moved = false;
      for (let first = 0; first < positionedNodes.length; first += 1) {
        for (let second = first + 1; second < positionedNodes.length; second += 1) {
          const a = positionedNodes[first];
          const b = positionedNodes[second];
          const horizontalOverlap = a.x < b.x + 172 && a.x + 172 > b.x;
          const verticalOverlap = a.y < b.y + 112 && a.y + 112 > b.y;
          if (!horizontalOverlap || !verticalOverlap) continue;
          b.y = a.y + 112 + 22;
          moved = true;
        }
      }
      if (!moved) break;
    }
    const maxX = Math.max(620, ...Array.from(normalizedPositions.values()).map((position) => position.x + 172));
    const maxY = Math.max(320, ...Array.from(normalizedPositions.values()).map((position) => position.y + 118));
    return { positions: normalizedPositions, width: maxX + 24, height: maxY + 24 };
  }, [nodes]);

  function updateCanvasOffset(offset: CanvasOffset) {
    canvasOffsetRef.current = offset;
    setCanvasOffset(offset);
    return offset;
  }

  function updateCanvasScale(scale: number) {
    const boundedScale = Math.min(1.6, Math.max(0.25, scale));
    canvasScaleRef.current = boundedScale;
    setCanvasScale(boundedScale);
    return boundedScale;
  }

  function zoomCanvas(scale: number, focalPoint?: CanvasOffset) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const previousScale = canvasScaleRef.current;
    const nextScale = updateCanvasScale(scale);
    const focus = focalPoint ?? { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
    const currentOffset = canvasOffsetRef.current;
    updateCanvasOffset({
      x: focus.x - ((focus.x - currentOffset.x) / previousScale) * nextScale,
      y: focus.y - ((focus.y - currentOffset.y) / previousScale) * nextScale,
    });
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const scale = canvasScaleRef.current;
      const offset = {
        x: (canvas.clientWidth - mindMap.width * scale) / 2,
        y: (canvas.clientHeight - mindMap.height * scale) / 2,
      };
      canvasOffsetRef.current = offset;
      setCanvasOffset(offset);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mappingFullscreen, mindMap.height, mindMap.width]);

  useEffect(() => {
    if (loading) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();

      const rect = canvas.getBoundingClientRect();
      const previousScale = canvasScaleRef.current;
      const nextScale = Math.min(1.6, Math.max(0.25, previousScale * Math.exp(-event.deltaY * 0.002)));
      const focus = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const currentOffset = canvasOffsetRef.current;
      const proposedOffset = {
        x: focus.x - ((focus.x - currentOffset.x) / previousScale) * nextScale,
        y: focus.y - ((focus.y - currentOffset.y) / previousScale) * nextScale,
      };
      const offset = proposedOffset;

      canvasScaleRef.current = nextScale;
      canvasOffsetRef.current = offset;
      setCanvasScale(nextScale);
      setCanvasOffset(offset);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [loading, mindMap.height, mindMap.width]);

  function nodeTone(type: string) {
    const normalized = type.toLowerCase();
    if (normalized.includes('premis')) return 'border-blue-300 bg-blue-100';
    if (normalized.includes('observ')) return 'border-indigo-300 bg-indigo-100';
    if (normalized.includes('punch')) return 'border-amber-300 bg-amber-50';
    if (normalized.includes('setup')) return 'border-violet-300 bg-violet-100';
    return 'border-slate-200 bg-white';
  }

  function getRatingLabel(rating: string) {
    const value = Math.max(0, Math.min(5, Number(rating) || 0));
    return `${value}/5 — ${RATING_LABELS[value]}`;
  }

  function startCanvasPointer(event: React.PointerEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('button,input,textarea') || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (canvasPointersRef.current.size >= 2) return;

    const pointers = canvasPointersRef.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, pointerType: event.pointerType });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();

    if (pointers.size === 1) {
      canvasGestureRef.current = {
        type: 'pan',
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startOffset: canvasOffsetRef.current,
      };
      setDraggingCanvas(true);
      return;
    }

    const activePointers = Array.from(pointers.entries());
    if (activePointers.every(([, pointer]) => pointer.pointerType === 'touch')) {
      const [[firstId, first], [secondId, second]] = activePointers;
      const rect = event.currentTarget.getBoundingClientRect();
      canvasGestureRef.current = {
        type: 'pinch',
        pointerIds: [firstId, secondId],
        startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
        startScale: canvasScaleRef.current,
        startOffset: canvasOffsetRef.current,
        startMidpoint: {
          x: (first.x + second.x) / 2 - rect.left,
          y: (first.y + second.y) / 2 - rect.top,
        },
      };
      setDraggingCanvas(false);
    }
  }

  function moveCanvasPointer(event: React.PointerEvent<HTMLDivElement>) {
    const pointers = canvasPointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, pointerType: event.pointerType });
    const gesture = canvasGestureRef.current;
    if (!gesture) return;

    if (gesture.type === 'pan' && gesture.pointerId === event.pointerId && pointers.size === 1) {
      updateCanvasOffset({
        x: gesture.startOffset.x + event.clientX - gesture.startX,
        y: gesture.startOffset.y + event.clientY - gesture.startY,
      });
      return;
    }

    if (gesture.type !== 'pinch') return;
    const first = pointers.get(gesture.pointerIds[0]);
    const second = pointers.get(gesture.pointerIds[1]);
    if (!first || !second) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
    const nextScale = updateCanvasScale(gesture.startScale * (distance / gesture.startDistance));
    const midpoint = {
      x: (first.x + second.x) / 2 - rect.left,
      y: (first.y + second.y) / 2 - rect.top,
    };
    const contentPoint = {
      x: (gesture.startMidpoint.x - gesture.startOffset.x) / gesture.startScale,
      y: (gesture.startMidpoint.y - gesture.startOffset.y) / gesture.startScale,
    };
    updateCanvasOffset({
      x: midpoint.x - contentPoint.x * nextScale,
      y: midpoint.y - contentPoint.y * nextScale,
    });
  }

  function endCanvasPointer(event: React.PointerEvent<HTMLDivElement>) {
    const pointers = canvasPointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);

    const remaining = Array.from(pointers.entries());
    if (remaining.length === 0) {
      canvasGestureRef.current = null;
      setDraggingCanvas(false);
      return;
    }
    if (remaining.length === 1) {
      const [pointerId, pointer] = remaining[0];
      canvasGestureRef.current = {
        type: 'pan',
        pointerId,
        startX: pointer.x,
        startY: pointer.y,
        startOffset: canvasOffsetRef.current,
      };
      setDraggingCanvas(true);
      return;
    }

    const [[firstId, first], [secondId, second]] = remaining;
    const rect = event.currentTarget.getBoundingClientRect();
    canvasGestureRef.current = {
      type: 'pinch',
      pointerIds: [firstId, secondId],
      startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      startScale: canvasScaleRef.current,
      startOffset: canvasOffsetRef.current,
      startMidpoint: {
        x: (first.x + second.x) / 2 - rect.left,
        y: (first.y + second.y) / 2 - rect.top,
      },
    };
    setDraggingCanvas(false);
  }

  function resetCanvasView() {
    const canvas = canvasRef.current;
    const scale = updateCanvasScale(1);
    if (!canvas) {
      updateCanvasOffset({ x: 0, y: 0 });
      return;
    }
    updateCanvasOffset({
      x: (canvas.clientWidth - mindMap.width * scale) / 2,
      y: (canvas.clientHeight - mindMap.height * scale) / 2,
    });
  }

  function centerFirstRootNode() {
    const canvas = canvasRef.current;
    const firstRootNode = nodes.find((node) => !node.parent_id);
    if (!canvas || !firstRootNode) return;

    const nodePosition = mindMap.positions.get(firstRootNode.id);
    const nodeElement = Array.from(canvas.querySelectorAll<HTMLElement>('[data-material-node-id]'))
      .find((element) => element.dataset.materialNodeId === firstRootNode.id);
    if (!nodePosition || !nodeElement) return;

    const scale = updateCanvasScale(1);
    updateCanvasOffset({
      x: canvas.clientWidth / 2 - (nodePosition.x + nodeElement.offsetWidth / 2) * scale,
      y: canvas.clientHeight / 2 - (nodePosition.y + nodeElement.offsetHeight / 2) * scale,
    });
  }

  function toggleMappingFullscreen() {
    if (mappingFullscreen) {
      setMappingFullscreen(false);
      window.setTimeout(() => mappingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
      return;
    }
    updateCanvasScale(1);
    updateCanvasOffset({ x: 0, y: 0 });
    setMappingFullscreen(true);
  }

  if (loading) return <div className="container-app py-8"><div className="h-64 animate-pulse rounded-[28px] bg-slate-100" /></div>;
  if (!material) return <div className="container-app py-8"><div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-semibold text-red-700">{error || 'Materi tidak ditemukan.'}</div></div>;

  const readingContent = editing && tab === 'current'
    ? form.content
    : tab === 'current' ? material.content : material.previous_content || 'Belum ada versi sebelumnya.';
  const readingBlocks = parseMaterialContent(readingContent);
  const darkReadingTheme = readingTheme === 'dark';
  const readingTitle = editing && tab === 'current' ? form.title : material.title;
  const readingThemeName = editing && tab === 'current' ? form.theme : material.theme;
  const readingPremise = editing && tab === 'current' ? form.premis : material.premis;
  const readingDuration = editing && tab === 'current' ? parseEstimatedDuration(form.estimated_duration) : material.estimated_duration;
  const rewriteForm = editing ? (
    <form ref={editFormRef} onSubmit={confirmRewriteSubmit} className="scroll-mt-24 space-y-4 rounded-[26px] border border-blue-100 bg-blue-50/60 p-2 sm:p-5 [&_input]:text-base [&_textarea]:text-base">
      {rewriteDraftRecovered && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">Draft rewrite yang belum tersimpan berhasil dipulihkan.</p>}
      <input className="input-field" placeholder="Judul materi" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
      <input className="input-field" placeholder="Tema materi" value={form.theme} onChange={(event) => setForm({ ...form, theme: event.target.value })} />
      <div><label htmlFor="edit-material-premis" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.12em] text-slate-600">Premis</label><textarea id="edit-material-premis" className="input-field !min-h-[88px]" placeholder="Inti atau gagasan utama materi..." value={form.premis} onChange={(event) => setForm({ ...form, premis: event.target.value })} /></div>
      <div>
        <label htmlFor="edit-material-duration" className="mb-1.5 block text-xs font-extrabold uppercase tracking-[0.12em] text-slate-600">Estimasi durasi <span className="font-semibold normal-case tracking-normal text-slate-400">(opsional)</span></label>
        <MaterialDurationInput id="edit-material-duration" value={form.estimated_duration} onChange={(estimated_duration) => setForm((current) => ({ ...current, estimated_duration }))} extraOption={material.estimated_duration} />
      </div>
      <MaterialContentEditor value={form.content} onChange={(content) => setForm((current) => ({ ...current, content }))} toolbarScrollContext={readingMode ? 'modal' : 'page'} theme={readingMode && darkReadingTheme ? 'dark' : 'light'} />
      <button type="submit" disabled={saving} className="btn-primary w-full"><Save className="h-4 w-4" />{saving ? 'Menyimpan...' : 'Simpan Rewrite'}</button>
    </form>
  ) : null;
  const readingRewriteForm = editing ? (
    <form ref={editFormRef} onSubmit={confirmRewriteSubmit} className={`space-y-4 rounded-2xl p-2 sm:p-3 ${darkReadingTheme ? 'bg-slate-950' : 'bg-white'}`}>
      {error && <p role="alert" className={`rounded-xl border px-3 py-2 text-sm font-semibold ${darkReadingTheme ? 'border-red-800 bg-red-950 text-red-200' : 'border-red-200 bg-red-50 text-red-700'}`}>{error}</p>}
      <MaterialContentEditor value={form.content} onChange={(content) => setForm((current) => ({ ...current, content }))} toolbarScrollContext="modal" theme={darkReadingTheme ? 'dark' : 'light'} />
    </form>
  ) : null;

  return (
    <div className="animate-fade-in">
      <div className={`container-app py-6 sm:py-8 ${editing ? 'max-sm:px-2' : ''}`}>
        <button type="button" onClick={() => requestLeave(() => router.navigate('/member/materials'))} className="mb-5 inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-700"><ArrowLeft className="h-4 w-4" /> Kembali ke Buku Materi</button>
        <div className="mx-auto max-w-3xl space-y-5">
          <section className="rounded-2xl border border-blue-100 bg-white px-4 py-3 shadow-[0_8px_22px_rgba(37,99,235,0.08)] sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><BookOpen className="h-4 w-4" /></div>
              <div className="min-w-0">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Detail Materi</p>
                <h1 className="truncate text-xl font-black uppercase leading-tight text-slate-950 sm:text-2xl">{material.title}</h1>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-12 text-[11px] font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1 uppercase"><BookOpen className="h-3 w-3 text-blue-600" /> {material.theme}</span>
              <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3 text-blue-600" /> {formatEstimatedDuration(material.estimated_duration)}</span>
              <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3 text-blue-600" /> {formatDate(material.updated_at.slice(0, 10))}</span>
            </div>
            <p className="mt-3 border-t border-slate-100 pt-3 text-sm leading-6 text-slate-600"><span className="font-bold text-slate-800">Premis:</span> {material.premis?.trim() || '-'}</p>
          </section>
          {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
          {!readingMode && editing ? rewriteForm : (
            <section className="rounded-[26px] border border-slate-200 bg-white p-4 shadow-[0_10px_28px_rgba(15,23,42,0.04)] sm:p-5">
              <div ref={versionTabsRef} data-sliding-indicator-theme="blue-700" className="relative isolate mb-4 flex gap-2 rounded-xl bg-slate-100 p-1">
                <SlidingTabIndicator trackRef={versionTabsRef} activeId={tab} className="rounded-lg bg-blue-700 shadow-sm" />
                <button type="button" role="tab" aria-selected={tab === 'current'} data-sliding-tab="current" onClick={() => setTab('current')} className={`relative z-10 flex-1 rounded-lg px-3 py-2 text-sm font-bold ${tab === 'current' ? 'bg-transparent text-white shadow-none' : 'text-slate-500'}`}>Versi Sekarang</button>
                <button type="button" role="tab" aria-selected={tab === 'previous'} data-sliding-tab="previous" disabled={!material.previous_content} onClick={() => setTab('previous')} className={`relative z-10 flex-1 rounded-lg px-3 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40 ${tab === 'previous' ? 'bg-transparent text-white shadow-none' : 'text-slate-500'}`}>Versi Sebelumnya</button>
              </div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">{tab === 'current' ? 'Versi Sekarang' : 'Versi Sebelumnya'}</p>
                <div className="flex shrink-0 items-center gap-2">
                  <button type="button" onClick={() => setMaterialContentCollapsed((collapsed) => !collapsed)} aria-expanded={!materialContentCollapsed} aria-label={materialContentCollapsed ? 'Buka isi materi' : 'Ciutkan isi materi'} title={materialContentCollapsed ? 'Buka isi materi' : 'Ciutkan isi materi'} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700">
                    {materialContentCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                  </button>
                  {tab === 'current' && <button type="button" onClick={() => setEditing(true)} aria-label="Rewrite materi" title="Rewrite materi" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 transition hover:bg-blue-100"><Pencil className="h-4 w-4" /></button>}
                  <button type="button" onClick={() => setReadingMode(true)} aria-label="Mode Baca" title="Mode Baca" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 transition hover:bg-blue-100"><BookOpen className="h-4 w-4" /></button>
                </div>
              </div>
              {!materialContentCollapsed && <div className="space-y-4 rounded-2xl bg-slate-50 p-4 text-sm leading-7 text-slate-700">{renderMaterialBlocks(parseMaterialContent(tab === 'current' ? material.content : material.previous_content || 'Belum ada versi sebelumnya.'))}</div>}
              {tab === 'previous' && material.previous_content && <><p className="mt-2 text-xs text-slate-400">Versi sebelumnya disimpan saat rewrite terakhir.</p><button type="button" onClick={() => void restorePrevious()} disabled={saving} className="btn-secondary mt-3 w-full !py-2.5 text-sm">Pulihkan versi ini</button></>}
              {tab === 'current' && <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-slate-400">Kelola</p>
                <div className="flex gap-2">
                  {!materialContentCollapsed && <button type="button" onClick={() => setMaterialContentCollapsed(true)} title="Ciutkan isi materi" aria-label="Ciutkan isi materi" className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"><ChevronUp className="h-4 w-4" /></button>}
                  <button type="button" onClick={() => setDeleteConfirmationOpen(true)} title="Hapus Materi" aria-label="Hapus materi" className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 transition hover:bg-red-100"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>}
            </section>
          )}
          <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-extrabold text-slate-900">Kekuatan Materi</h2>
              <span className="text-[11px] font-semibold text-slate-500">{getRatingLabel(form.rating)}</span>
            </div>
            <div className="mt-1.5 flex gap-0.5">{[1, 2, 3, 4, 5].map((value) => <button type="button" key={value} onClick={() => setForm({ ...form, rating: Number(form.rating) === value ? '' : String(value) })} className="rounded-lg p-0.5" aria-label={Number(form.rating) === value ? `Hapus rating ${value}` : `Beri rating ${value}`}><Star className={`h-6 w-6 ${Number(form.rating) >= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} /></button>)}</div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <label htmlFor="material-personal-note" className="text-xs font-bold text-slate-700">Catatan setelah dibawakan</label>
              <button type="button" onClick={() => void saveChanges()} aria-label="Simpan rating dan catatan materi" title="Simpan rating dan catatan" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"><Save className="h-4 w-4" /></button>
            </div>
            <textarea id="material-personal-note" className="input-field mt-1.5 !min-h-[76px] !py-2.5 text-sm" placeholder="Catatan pribadi kamu..." value={form.personal_note} onChange={(event) => setForm({ ...form, personal_note: event.target.value })} />
          </section>
          <section ref={mappingSectionRef} className={`${mappingFullscreen ? 'fixed inset-x-0 bottom-[4.5rem] top-14 z-30 flex flex-col overflow-hidden rounded-none p-3 sm:bottom-0 sm:top-16 sm:p-5' : 'scroll-mt-20 rounded-[26px] p-4 pt-7 sm:scroll-mt-24 sm:p-5 sm:pt-8'} border border-slate-200 bg-white shadow-[0_10px_28px_rgba(15,23,42,0.04)]`}>
            <div className="flex shrink-0 items-center justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Struktur Materi</p><h2 className="mt-1 text-base font-extrabold text-slate-900">Mapping Materi</h2></div><div className="flex items-center gap-2"><button type="button" onClick={toggleMappingFullscreen} className="btn-secondary !h-9 !w-9 !justify-center !p-0" aria-label={mappingFullscreen ? 'Tutup layar penuh' : 'Buka layar penuh'} title={mappingFullscreen ? 'Tutup layar penuh' : 'Layar penuh'}>{mappingFullscreen ? <Shrink className="h-4 w-4" /> : <Expand className="h-4 w-4" />}</button><button type="button" onClick={() => resetNodeForm()} className="btn-secondary !h-9 !w-9 !justify-center !p-0" aria-label="Tambah node" title="Tambah node"><Plus className="h-4 w-4" /></button></div></div>
            {nodes.length === 0 && !editingNodeId && <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Belum ada node. Tambahkan premis, setup, punchline, atau ide pertama.</p>}
            <div
              ref={canvasRef}
              className={`${mappingFullscreen ? 'min-h-0 flex-1' : 'h-[22rem] sm:h-[28rem] lg:h-[32rem]'} relative mt-4 touch-none select-none overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 ${draggingCanvas ? 'cursor-grabbing' : 'cursor-grab'}`}
              onPointerDown={startCanvasPointer}
              onPointerMove={moveCanvasPointer}
              onPointerUp={endCanvasPointer}
              onPointerCancel={endCanvasPointer}
            >
              <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px]" />
              <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm">
                <button type="button" onClick={() => zoomCanvas(canvasScaleRef.current - 0.1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Zoom out"><Minus className="h-4 w-4" /></button>
                <span className="min-w-[42px] text-center text-[11px] font-bold text-slate-500">{Math.round(canvasScale * 100)}%</span>
                <button type="button" onClick={() => zoomCanvas(canvasScaleRef.current + 0.1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></button>
                <button type="button" onClick={centerFirstRootNode} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Pusatkan node utama" title="Pusatkan node utama"><LocateFixed className="h-4 w-4" /></button>
                <button type="button" onClick={resetCanvasView} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Reset canvas"><RotateCcw className="h-4 w-4" /></button>
              </div>
              <div className="relative will-change-transform" style={{ width: mindMap.width, height: mindMap.height, transform: `translate3d(${canvasOffset.x}px, ${canvasOffset.y}px, 0) scale(${canvasScale})`, transformOrigin: 'top left' }}>
                <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" width={mindMap.width} height={mindMap.height} aria-hidden="true">
                  {nodes.map((node) => {
                    if (!node.parent_id) return null;
                    const parent = mindMap.positions.get(node.parent_id);
                    const child = mindMap.positions.get(node.id);
                    if (!parent || !child) return null;
                    const x1 = parent.x + 86;
                    const y1 = parent.y + 90;
                    const x2 = child.x + 86;
                    const y2 = child.y + 16;
                    const middle = (y1 + y2) / 2;
                    return <path key={`edge-${node.id}`} d={`M ${x1} ${y1} V ${middle} H ${x2} V ${y2}`} fill="none" stroke="#94a3b8" strokeWidth="2" />;
                  })}
                </svg>
                {nodes.map((node) => {
                  const position = mindMap.positions.get(node.id);
                  if (!position) return null;
                  return (
                    <div key={node.id} data-material-node-id={node.id} className={`absolute w-[172px] rounded-2xl border-2 p-3 shadow-sm ${nodeTone(node.type)}`} style={{ left: position.x, top: position.y }}>
                      <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.12em] text-blue-700">{node.type}</p>
                      <p className="mt-1 truncate text-sm font-extrabold text-slate-900">{node.title}</p>
                      {node.content && <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{node.content}</p>}
                      <div className="mt-2 flex justify-end gap-1"><button type="button" onClick={() => resetNodeForm(node.id)} className="rounded-lg p-1 text-blue-600 hover:bg-white/70" aria-label={`Tambah anak ${node.title}`}><Plus className="h-3.5 w-3.5" /></button><button type="button" onClick={() => editNode(node)} className="rounded-lg p-1 text-slate-500 hover:bg-white/70" aria-label={`Edit ${node.title}`}><Pencil className="h-3.5 w-3.5" /></button><button type="button" onClick={() => void deleteNode(node)} className="rounded-lg p-1 text-red-600 hover:bg-white/70" aria-label={`Hapus ${node.title}`}><Trash2 className="h-3.5 w-3.5" /></button></div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className={`${mappingFullscreen ? 'shrink-0' : ''} mt-2 text-xs text-slate-500`}>Geser dengan satu jari atau mouse untuk memindahkan canvas. Cubit dua jari atau gunakan Ctrl + scroll untuk zoom; scroll biasa tetap untuk halaman.</p>
          </section>
          <div className="flex items-center gap-2 text-xs text-slate-400"><Clock3 className="h-3.5 w-3.5" /> Perubahan tersimpan hanya untuk akun kamu.</div>
        </div>
      </div>
      {editing && <button type="button" onClick={() => editFormRef.current?.requestSubmit()} disabled={saving} className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-11 w-11 items-center justify-center rounded-full bg-blue-700 text-white shadow-[0_4px_14px_rgba(29,78,216,0.3)] transition hover:bg-blue-800 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:bottom-6 sm:right-6" aria-label={saving ? 'Menyimpan rewrite' : 'Simpan rewrite'} title={saving ? 'Menyimpan...' : 'Simpan rewrite'}><Save className="h-4 w-4" /></button>}
      <MemberModal
        open={showNodeForm}
        onClose={() => { setShowNodeForm(false); setEditingNodeId(null); }}
        title={editingNodeId ? 'Edit Node' : nodeParentId ? 'Tambah Anak' : 'Tambah Node Utama'}
        size="sm"
        panelClassName="!max-h-[calc(var(--modal-viewport-height,100dvh)_-_1rem)] sm:!max-h-[min(90dvh,680px)]"
      >
        <form onSubmit={saveNode} className="space-y-4 pb-[env(safe-area-inset-bottom)]">
          <label className="block space-y-1.5 text-sm font-bold text-slate-700">
            <span>Judul node</span>
            <input className="input-field !min-h-11 !px-3 text-base" placeholder="Contoh: Premis utama" value={nodeForm.title} onChange={(event) => setNodeForm({ ...nodeForm, title: event.target.value })} autoFocus />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-slate-700">
            <span>Jenis</span>
            <input className="input-field !min-h-11 !px-3 text-base" placeholder="Contoh: Setup" value={nodeForm.type} onChange={(event) => setNodeForm({ ...nodeForm, type: event.target.value })} />
          </label>
          <label className="block space-y-1.5 text-sm font-bold text-slate-700">
            <span>Isi atau catatan <span className="font-normal text-slate-500">(opsional)</span></span>
            <textarea className="input-field !min-h-28 !px-3 text-base" placeholder="Tambahkan detail node..." value={nodeForm.content} onChange={(event) => setNodeForm({ ...nodeForm, content: event.target.value })} />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setShowNodeForm(false); setEditingNodeId(null); }} className="btn-secondary min-h-11 flex-1 justify-center">Batal</button>
            <button type="submit" disabled={saving || !nodeForm.title.trim()} className="btn-primary min-h-11 flex-1 justify-center">
              <Save className="h-4 w-4" />{saving ? 'Menyimpan...' : editingNodeId ? 'Simpan' : 'Tambah'}
            </button>
          </div>
        </form>
      </MemberModal>
      <MemberModal
        open={readingMode}
        onClose={closeReadingMode}
        title={readingTitle}
        titleEyebrow={editing ? 'Rewrite di Mode Baca' : 'Mode Baca Materi'}
        titleLayout="stacked"
        size="lg"
        panelClassName={darkReadingTheme ? '!bg-slate-950 !text-slate-100' : ''}
        bodyClassName={!editing ? '!px-1 sm:!px-6' : ''}
        headerContent={
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-1">
                <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold uppercase tracking-[0.04em] ${darkReadingTheme ? 'bg-blue-950 text-blue-200' : 'bg-white/20 text-white ring-1 ring-white/20'}`}>{editing && tab === 'current' ? 'Rewrite' : tab === 'current' ? 'Versi Sekarang' : 'Versi Sebelumnya'}</span>
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${darkReadingTheme ? 'text-slate-300' : 'text-white'}`}><BookOpen className="h-3 w-3 shrink-0" />1 materi · {formatEstimatedDuration(readingDuration)}</span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {tab === 'current' && !editing && <button type="button" onClick={toggleReadingRewrite} aria-label="Rewrite materi" title="Rewrite materi" className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${darkReadingTheme ? 'bg-slate-800 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}><Pencil className="h-4 w-4" /></button>}
                {editing && <button type="button" onClick={() => editFormRef.current?.requestSubmit()} disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-blue-600 px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60" aria-label="Simpan rewrite dan kembali ke Mode Baca" title="Simpan rewrite dan kembali ke Mode Baca"><Save className="h-4 w-4" /><span>Simpan</span></button>}
              <button
                type="button"
                onClick={() => setReadingTheme(darkReadingTheme ? 'light' : 'dark')}
                aria-pressed={darkReadingTheme}
                aria-label={darkReadingTheme ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                title={darkReadingTheme ? 'Mode terang' : 'Mode gelap'}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${darkReadingTheme ? 'bg-slate-800 text-amber-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
              >
                {darkReadingTheme ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
              </div>
            </div>
            <div className={`rounded-xl border px-3 py-2 text-xs leading-5 ${darkReadingTheme ? 'border-slate-700 bg-slate-900 text-slate-300' : 'border-amber-200 bg-amber-50 text-slate-700'}`}>
              <span className="font-extrabold">Premis:</span> {readingPremise?.trim() || '-'}
            </div>
          </div>
        }
      >
        {editing ? readingRewriteForm : <div className={`space-y-4 rounded-2xl p-1 transition-colors sm:p-4 ${darkReadingTheme ? 'bg-slate-950' : 'bg-white'}`}>
          <article className={`overflow-hidden rounded-2xl border ${darkReadingTheme ? 'border-slate-700 bg-slate-900' : 'border-amber-100 bg-[#fffdf7]'}`}>
            <header className={`border-b px-4 py-3 ${darkReadingTheme ? 'border-slate-700' : 'border-amber-100'}`}>
              <p className={`text-[10px] font-extrabold uppercase tracking-[0.14em] ${darkReadingTheme ? 'text-sky-400' : 'text-blue-700'}`}>Materi 1</p>
              <h3 className={`mt-1 text-base font-bold leading-snug ${darkReadingTheme ? 'text-slate-100' : 'text-slate-900'}`}>{readingTitle}</h3>
              <p className={`mt-1 text-xs ${darkReadingTheme ? 'text-slate-400' : 'text-slate-500'}`}>{readingThemeName} · {formatEstimatedDuration(readingDuration)}</p>
            </header>
            <div className={`space-y-4 px-4 py-5 text-base leading-7 ${darkReadingTheme ? 'text-slate-200' : 'text-slate-700'}`}>
              {readingBlocks.length === 0 ? <p>Belum ada isi materi.</p> : renderMaterialBlocks(readingBlocks, readingTheme)}
            </div>
          </article>
        </div>}
      </MemberModal>
      <MemberModal open={saveConfirmationOpen} onClose={() => setSaveConfirmationOpen(false)} title="SIMPAN PERUBAHAN" titleEyebrow="KONFIRMASI" size="sm" mobilePresentation="bottom-sheet">
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600">Simpan perubahan untuk materi <strong className="text-slate-900">{material.title}</strong>?</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSaveConfirmationOpen(false)} className="btn-secondary flex-1">Batal</button>
            <button type="button" onClick={() => { setSaveConfirmationOpen(false); void saveChanges(); }} disabled={saving} className="btn-primary flex-1"><Save className="h-4 w-4" />Simpan</button>
          </div>
        </div>
      </MemberModal>
      <MemberModal open={leaveConfirmationOpen} onClose={dismissLeaveConfirmation} title="SIMPAN REWRITE?" titleEyebrow="DRAFT BELUM TERSIMPAN" size="sm" mobilePresentation="bottom-sheet">
        <div className="space-y-4">
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-5 text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <p>Perubahan rewrite belum tersimpan. Simpan perubahan sebelum meninggalkan materi?</p>
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs font-semibold text-red-700">{error}</p>}
          <div className="grid gap-2">
            <button type="button" onClick={() => void saveRewriteAndLeave()} disabled={saving} className="btn-primary w-full"><Save className="h-4 w-4" />{saving ? 'Menyimpan...' : 'Simpan Rewrite & Keluar'}</button>
            <button type="button" onClick={discardRewriteAndLeave} disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-extrabold text-red-700 transition hover:bg-red-50 disabled:opacity-60"><Trash2 className="h-4 w-4" />Keluar tanpa menyimpan</button>
            <button type="button" onClick={dismissLeaveConfirmation} disabled={saving} className="btn-secondary w-full">Lanjut menulis</button>
          </div>
        </div>
      </MemberModal>
      <MemberModal open={deleteConfirmationOpen} onClose={() => setDeleteConfirmationOpen(false)} title="YAKIN HAPUS MATERI?" titleEyebrow="KONFIRMASI HAPUS" size="sm" mobilePresentation="bottom-sheet">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-red-200 bg-white shadow-sm">
            <div className="flex items-center gap-2 bg-red-700 px-4 py-3 text-white">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <p className="text-xs font-extrabold uppercase tracking-[0.1em]">Tindakan ini permanen</p>
            </div>
            <div className="space-y-2 px-4 py-4 text-sm leading-6 text-slate-700">
              <p>Materi <strong className="break-words text-slate-950">{material.title}</strong> akan dihapus permanen.</p>
              <p>Yakin? Susah lho nulis materi sampai sejauh ini.</p>
              <p>Jangan sampai besok kepikiran punchline-nya, tapi materinya udah nggak ada.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setDeleteConfirmationOpen(false)} className="btn-secondary flex-1 !border-slate-300 !text-slate-800">Batal</button>
            <button type="button" onClick={() => { setDeleteConfirmationOpen(false); void deleteMaterial(); }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"><Trash2 className="h-4 w-4" /> Hapus Materi</button>
          </div>
        </div>
      </MemberModal>
    </div>
  );
}
