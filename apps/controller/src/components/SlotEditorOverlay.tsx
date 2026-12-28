import { useMemo, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import type { ButtonMaskKey } from '@snapbox/protocol';
import {
  QUICK_PARTY_LABELS,
  detectLayoutOverlaps,
  findSmartSlotPosition,
  formatBindingShortLabel,
  generateSlotId,
  getBindingXboxColor,
  getEffectiveSlotLatchMode,
  pickUnusedBinding,
  singleButtonLabel,
  truncateLabel,
  type CustomButtonSlot,
  type MobileHudProfile,
  type SlotAccentStyle,
  type SlotCornerStyle,
  type SlotLatchMode,
  type SlotVisualTier,
  type XboxInputTarget,
} from '../mobileLayouts';
import { TouchSafeSlider } from './TouchSafeSlider';

interface SlotEditorOverlayProps {
  canvasRef: RefObject<HTMLDivElement | null>;
  profile: MobileHudProfile;
  themeColor: string;
  buttonScale: number;
  canUndo: boolean;
  canRedo: boolean;
  onDraftChange: (next: MobileHudProfile, commitHistory: boolean) => void;
  onPushHistory: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onEnterTrial: () => void;
  onResetDefault: () => void;
  onCancel: () => void;
  onSave: () => void;
}

const XBOX_KEY_ROWS: Array<
  Array<{ kind: 'button'; key: ButtonMaskKey } | { kind: 'trigger'; side: 'left' | 'right' }>
> = [
  [
    { kind: 'button', key: 'A' },
    { kind: 'button', key: 'B' },
    { kind: 'button', key: 'X' },
    { kind: 'button', key: 'Y' },
  ],
  [
    { kind: 'trigger', side: 'left' },
    { kind: 'button', key: 'LEFT_SHOULDER' },
    { kind: 'button', key: 'RIGHT_SHOULDER' },
    { kind: 'trigger', side: 'right' },
  ],
  [
    { kind: 'button', key: 'DPAD_UP' },
    { kind: 'button', key: 'DPAD_DOWN' },
    { kind: 'button', key: 'DPAD_LEFT' },
    { kind: 'button', key: 'DPAD_RIGHT' },
  ],
  [
    { kind: 'button', key: 'START' },
    { kind: 'button', key: 'BACK' },
    { kind: 'button', key: 'LEFT_THUMB' },
    { kind: 'button', key: 'RIGHT_THUMB' },
    { kind: 'button', key: 'GUIDE' },
  ],
];

const TIER_OPTIONS: Array<{ id: SlotVisualTier; label: string }> = [
  { id: 'primary', label: '大主键' },
  { id: 'secondary', label: '副键' },
  { id: 'auxiliary', label: '辅助键' },
  { id: 'mini', label: '迷你' },
];

const ACCENT_OPTIONS: Array<{ id: SlotAccentStyle; label: string }> = [
  { id: 'xbox', label: 'Xbox色' },
  { id: 'player', label: '玩家色' },
  { id: 'neutral', label: '中性' },
];

const LATCH_OPTIONS: Array<{ id: SlotLatchMode; label: string }> = [
  { id: 'none', label: '普通按住' },
  { id: 'tap_lock', label: '轻点锁住' },
  { id: 'toggle', label: '切换锁定' },
];

const SHAPE_OPTIONS: Array<{ id: SlotCornerStyle; label: string }> = [
  { id: 'br_primary', label: '右下主区' },
  { id: 'bl_wing', label: '左翼热区' },
  { id: 'tr_wing', label: '上翼热区' },
  { id: 'pill', label: '胶囊' },
  { id: 'circle', label: '圆形' },
];

function isTargetSelected(
  binding: XboxInputTarget,
  item: { kind: 'button'; key: ButtonMaskKey } | { kind: 'trigger'; side: 'left' | 'right' },
): boolean {
  if (item.kind === 'button') {
    if (binding.kind === 'button') return binding.button === item.key;
    if (binding.kind === 'combo') return binding.buttons.includes(item.key);
    return false;
  }
  if (binding.kind === 'trigger') return binding.side === item.side;
  if (binding.kind === 'combo') return Boolean(binding.triggers?.includes(item.side));
  return false;
}

export function SlotEditorOverlay({
  canvasRef,
  profile,
  themeColor,
  buttonScale,
  canUndo,
  canRedo,
  onDraftChange,
  onPushHistory,
  onUndo,
  onRedo,
  onEnterTrial,
  onResetDefault,
  onCancel,
  onSave,
}: SlotEditorOverlayProps) {
  const [selectedId, setSelectedId] = useState<string>(profile.slots[0]?.id ?? '');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [gridSnap, setGridSnap] = useState(true);
  const [comboMode, setComboMode] = useState(false);
  const [snapGuideX, setSnapGuideX] = useState<number | null>(null);
  const [snapGuideY, setSnapGuideY] = useState<number | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    kind: 'slot' | 'resize' | 'anchor' | 'divider';
    slotId?: string;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startScale?: number;
    startWidthPct?: number;
    startHeightPct?: number;
  } | null>(null);

  const selectedSlot = profile.slots.find((s) => s.id === selectedId) ?? profile.slots[0];
  const hiddenSlots = profile.slots.filter((s) => !s.visible);
  const dockAtTop = selectedSlot ? selectedSlot.y >= 56 : false;

  const canvasRect = canvasRef.current?.getBoundingClientRect();
  const vpW = canvasRect?.width && canvasRect.width > 100 ? canvasRect.width : 844;
  const vpH = canvasRect?.height && canvasRect.height > 100 ? canvasRect.height : 332;

  const overlapPairs = useMemo(
    () => detectLayoutOverlaps(profile.slots, vpW, vpH, buttonScale),
    [profile.slots, vpW, vpH, buttonScale],
  );
  const overlappingIds = useMemo(() => {
    const set = new Set<string>();
    for (const [a, b] of overlapPairs) {
      set.add(a);
      set.add(b);
    }
    return set;
  }, [overlapPairs]);

  const updateSlot = (slotId: string, patch: Partial<CustomButtonSlot>, commitHistory = true) => {
    onDraftChange(
      {
        ...profile,
        updatedAt: Date.now(),
        slots: profile.slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
      },
      commitHistory,
    );
  };

  const applySnap = (x: number, y: number, excludeId?: string) => {
    let nx = Math.max(5, Math.min(95, x));
    let ny = Math.max(5, Math.min(95, y));
    let gx: number | null = null;
    let gy: number | null = null;

    if (gridSnap) {
      nx = Math.round(nx / 2) * 2;
      ny = Math.round(ny / 2) * 2;
    }

    const xTargets = [
      50,
      ...profile.slots.filter((s) => s.visible && !s.stowed && s.id !== excludeId).map((s) => s.x),
    ];
    const yTargets = [
      50,
      ...profile.slots.filter((s) => s.visible && !s.stowed && s.id !== excludeId).map((s) => s.y),
    ];

    for (const tx of xTargets) {
      if (Math.abs(nx - tx) < 1.5) {
        nx = tx;
        gx = tx;
        break;
      }
    }
    for (const ty of yTargets) {
      if (Math.abs(ny - ty) < 1.5) {
        ny = ty;
        gy = ty;
        break;
      }
    }

    setSnapGuideX(gx);
    setSnapGuideY(gy);
    return {
      x: Math.round(nx * 10) / 10,
      y: Math.round(ny * 10) / 10,
    };
  };

  const startSlotDrag = (slot: CustomButtonSlot) => (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedId(slot.id);
    setComboMode(slot.binding.kind === 'combo');
    onPushHistory();
    dragRef.current = {
      pointerId: e.pointerId,
      kind: 'slot',
      slotId: slot.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: slot.x,
      startY: slot.y,
    };
  };

  const startResizeDrag = (slot: CustomButtonSlot) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedId(slot.id);
    onPushHistory();
    dragRef.current = {
      pointerId: e.pointerId,
      kind: 'resize',
      slotId: slot.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: slot.x,
      startY: slot.y,
      startScale: slot.scale,
      startWidthPct: slot.widthPct,
      startHeightPct: slot.heightPct,
    };
  };

  const startAnchorDrag = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onPushHistory();
    dragRef.current = {
      pointerId: e.pointerId,
      kind: 'anchor',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: profile.leftStick.anchorX,
      startY: profile.leftStick.anchorY,
    };
  };

  const startDividerDrag = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onPushHistory();
    dragRef.current = {
      pointerId: e.pointerId,
      kind: 'divider',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: profile.leftStick.zoneWidthPct,
      startY: 0,
    };
  };

  const handleDragMove = (e: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    e.preventDefault();
    const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100;

    if (drag.kind === 'slot' && drag.slotId) {
      const snapped = applySnap(drag.startX + dxPct, drag.startY + dyPct, drag.slotId);
      updateSlot(drag.slotId, snapped, false);
    } else if (drag.kind === 'resize' && drag.slotId) {
      if (drag.startWidthPct !== undefined && drag.startHeightPct !== undefined) {
        const w = Math.max(8, Math.min(46, Math.round((drag.startWidthPct + dxPct * 1.4) * 10) / 10));
        const h = Math.max(8, Math.min(54, Math.round((drag.startHeightPct + dyPct * 1.4) * 10) / 10));
        updateSlot(drag.slotId, { widthPct: w, heightPct: h }, false);
      } else {
        const delta = (e.clientX - drag.startClientX + (e.clientY - drag.startClientY)) / 140;
        const scale = Math.max(0.65, Math.min(1.6, Math.round(((drag.startScale ?? 1) + delta) * 100) / 100));
        updateSlot(drag.slotId, { scale }, false);
      }
    } else if (drag.kind === 'anchor') {
      const ax = Math.max(8, Math.min(46, Math.round((drag.startX + dxPct) * 10) / 10));
      const ay = Math.max(20, Math.min(88, Math.round((drag.startY + dyPct) * 10) / 10));
      onDraftChange(
        {
          ...profile,
          updatedAt: Date.now(),
          leftStick: { ...profile.leftStick, anchorX: ax, anchorY: ay },
        },
        false,
      );
    } else if (drag.kind === 'divider') {
      const width = Math.max(30, Math.min(55, Math.round(drag.startX + dxPct)));
      onDraftChange(
        {
          ...profile,
          updatedAt: Date.now(),
          leftStick: { ...profile.leftStick, zoneWidthPct: width },
        },
        false,
      );
    }
  };

  const handleDragUp = (e: PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      setSnapGuideX(null);
      setSnapGuideY(null);
    }
  };

  const handleAddSlot = () => {
    if (profile.slots.length >= 24) return;
    const pos = findSmartSlotPosition(profile.slots, profile.leftStick.zoneWidthPct);
    const binding = pickUnusedBinding(profile.slots);
    const newSlot: CustomButtonSlot = {
      id: generateSlotId(profile.slots),
      x: pos.x,
      y: pos.y,
      tier: 'secondary',
      scale: 1.0,
      visible: true,
      cornerStyle: 'circle',
      binding,
      accent: 'xbox',
    };
    onDraftChange(
      {
        ...profile,
        updatedAt: Date.now(),
        slots: [...profile.slots, newSlot],
      },
      true,
    );
    setSelectedId(newSlot.id);
    setComboMode(false);
    setInspectorOpen(true);
  };

  const handleDuplicateSlot = () => {
    if (!selectedSlot || profile.slots.length >= 24) return;
    const copy: CustomButtonSlot = {
      ...selectedSlot,
      id: generateSlotId(profile.slots),
      x: Math.min(92, selectedSlot.x + 6),
      y: Math.max(10, selectedSlot.y - 6),
      visible: true,
      stowed: false,
    };
    onDraftChange(
      {
        ...profile,
        updatedAt: Date.now(),
        slots: [...profile.slots, copy],
      },
      true,
    );
    setSelectedId(copy.id);
  };

  const handleDeleteSlot = () => {
    if (!selectedSlot || profile.slots.length <= 1) return;
    const nextSlots = profile.slots.filter((s) => s.id !== selectedSlot.id);
    onDraftChange(
      {
        ...profile,
        updatedAt: Date.now(),
        slots: nextSlots,
      },
      true,
    );
    setSelectedId(nextSlots[0]?.id ?? '');
    setInspectorOpen(false);
  };

  const handleSetShape = (shape: SlotCornerStyle) => {
    if (!selectedSlot) return;
    if (shape === 'circle') {
      const next = { ...selectedSlot };
      delete next.widthPct;
      delete next.heightPct;
      next.cornerStyle = 'circle';
      onDraftChange(
        {
          ...profile,
          updatedAt: Date.now(),
          slots: profile.slots.map((s) => (s.id === selectedSlot.id ? next : s)),
        },
        true,
      );
    } else if (shape === 'pill') {
      updateSlot(selectedSlot.id, { cornerStyle: 'pill', widthPct: 16, heightPct: 11 });
    } else if (shape === 'br_primary') {
      updateSlot(selectedSlot.id, { cornerStyle: 'br_primary', widthPct: 24, heightPct: 30 });
    } else {
      updateSlot(selectedSlot.id, { cornerStyle: shape, widthPct: 22, heightPct: 22 });
    }
  };

  const handleBindKey = (
    item: { kind: 'button'; key: ButtonMaskKey } | { kind: 'trigger'; side: 'left' | 'right' },
  ) => {
    if (!selectedSlot) return;
    if (!comboMode) {
      updateSlot(selectedSlot.id, {
        binding:
          item.kind === 'button'
            ? { kind: 'button', button: item.key }
            : { kind: 'trigger', side: item.side },
      });
      return;
    }

    const prev = selectedSlot.binding;
    let buttons: ButtonMaskKey[] =
      prev.kind === 'button'
        ? [prev.button]
        : prev.kind === 'combo'
          ? [...prev.buttons]
          : [];
    let triggers: Array<'left' | 'right'> =
      prev.kind === 'trigger'
        ? [prev.side]
        : prev.kind === 'combo' && prev.triggers
          ? [...prev.triggers]
          : [];

    if (item.kind === 'button') {
      if (buttons.includes(item.key)) {
        if (buttons.length + triggers.length > 1) buttons = buttons.filter((b) => b !== item.key);
      } else if (buttons.length < 4) {
        buttons.push(item.key);
      }
    } else {
      if (triggers.includes(item.side)) {
        if (buttons.length + triggers.length > 1) triggers = triggers.filter((t) => t !== item.side);
      } else {
        triggers.push(item.side);
      }
    }

    if (buttons.length === 1 && triggers.length === 0) {
      updateSlot(selectedSlot.id, { binding: { kind: 'button', button: buttons[0] } });
    } else if (buttons.length === 0 && triggers.length === 1) {
      updateSlot(selectedSlot.id, { binding: { kind: 'trigger', side: triggers[0] } });
    } else {
      updateSlot(selectedSlot.id, {
        binding: {
          kind: 'combo',
          buttons,
          ...(triggers.length > 0 ? { triggers } : {}),
        },
      });
    }
  };

  return (
    <>
      {snapGuideX !== null && <div className="snap-guide-v" style={{ left: `${snapGuideX}%` }} />}
      {snapGuideY !== null && <div className="snap-guide-h" style={{ top: `${snapGuideY}%` }} />}

      {/* Camera Zone outline while editing */}
      {profile.cameraMode !== 'off' && (
        <div
          className="editor-camera-outline"
          style={{
            left: `${profile.cameraZone.leftPct}%`,
            top: `${profile.cameraZone.topPct}%`,
            width: `${profile.cameraZone.widthPct}%`,
            height: `${profile.cameraZone.heightPct}%`,
          }}
        >
          <span>{profile.cameraMode === 'swipe' ? '独立划屏视角区' : '浮动右摇杆区'}</span>
        </div>
      )}

      {/* Draggable Zone Divider */}
      <div
        className="zone-divider"
        style={{ left: `${profile.leftStick.zoneWidthPct}%` }}
        onPointerDown={startDividerDrag}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragUp}
        onPointerCancel={handleDragUp}
      >
        <span className="zone-divider-handle">{profile.leftStick.zoneWidthPct}%</span>
      </div>

      {/* Left Stick Anchor Handle */}
      <div
        className="ctrl-anchor is-editing editor-stick-anchor"
        style={{
          left: `${profile.leftStick.anchorX}%`,
          top: `${profile.leftStick.anchorY}%`,
          transform: `translate(-50%, -50%) scale(${profile.leftStick.scale})`,
        }}
        onPointerDown={startAnchorDrag}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragUp}
        onPointerCancel={handleDragUp}
      >
        <div className="floating-ghost-preview">
          <div className="floating-ghost-knob" />
        </div>
        <span className="edit-tag">左摇杆锚点</span>
      </div>

      {/* Draggable Slots (Blind Zones + Circles) */}
      {profile.slots
        .filter((s) => !s.stowed)
        .map((slot) => {
          const isSelected = selectedSlot?.id === slot.id;
          const isOverlapping = overlappingIds.has(slot.id);
          const isZone = slot.widthPct !== undefined && slot.heightPct !== undefined;
          const xboxColor = slot.accent === 'xbox' ? getBindingXboxColor(slot.binding) : null;
          const slotColor = xboxColor ?? (slot.accent === 'player' ? themeColor : '#cbd5e1');
          const keyLabel = formatBindingShortLabel(slot.binding);
          const latchMode = getEffectiveSlotLatchMode(slot);

          const anchorStyle: CSSProperties & { '--slot-accent': string } = isZone
            ? {
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                width: `${slot.widthPct! * slot.scale}%`,
                height: `${slot.heightPct! * slot.scale}%`,
                transform: 'translate(-50%, -50%)',
                opacity: slot.visible ? 1 : 0.34,
                '--slot-accent': slotColor,
              }
            : {
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                transform: `translate(-50%, -50%) scale(calc(${slot.scale} * var(--slot-vp-scale, 1)))`,
                opacity: slot.visible ? 1 : 0.34,
                '--slot-accent': slotColor,
              };

          return (
            <div
              key={slot.id}
              className={[
                'ctrl-anchor is-editing',
                isZone ? 'is-zone-anchor' : '',
                isSelected ? 'is-selected' : '',
                isOverlapping ? 'is-overlapping' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={anchorStyle}
              onPointerDown={startSlotDrag(slot)}
              onPointerMove={handleDragMove}
              onPointerUp={handleDragUp}
              onPointerCancel={handleDragUp}
            >
              <div
                className={
                  isZone
                    ? `blind-zone-btn corner-${slot.cornerStyle ?? 'pill'} tier-${slot.tier}`
                    : `slot-btn tier-${slot.tier}`
                }
              >
                <span className="slot-label-dual">
                  <strong className="slot-key-main">{keyLabel}</strong>
                  {slot.label && <small className="slot-key-sub">{slot.label}</small>}
                </span>
              </div>
              <span className="edit-tag">
                {keyLabel}
                {latchMode === 'tap_lock' ? '·轻锁' : latchMode === 'toggle' ? '·锁' : ''}
                {slot.dragCamera ? '·视' : ''}
              </span>
              {isSelected && (
                <button
                  type="button"
                  className="slot-resize-handle"
                  aria-label="拖动缩放按键"
                  onPointerDown={startResizeDrag(slot)}
                  onPointerMove={handleDragMove}
                  onPointerUp={handleDragUp}
                  onPointerCancel={handleDragUp}
                >
                  ⤢
                </button>
              )}
            </div>
          );
        })}

      {/* Draft Editor Toolbar */}
      <div className={`smart-dock ${dockAtTop ? 'dock-top' : 'dock-bottom'}`}>
        <div className="smart-dock-row">
          <button type="button" className="hud-btn" onClick={handleAddSlot} disabled={profile.slots.length >= 24}>
            + 加键
          </button>
          {selectedSlot && (
            <button
              type="button"
              className={`hud-btn ${inspectorOpen ? 'is-active' : ''}`}
              onClick={() => setInspectorOpen((v) => !v)}
            >
              编辑「{formatBindingShortLabel(selectedSlot.binding)}」
            </button>
          )}
          <button type="button" className="hud-btn" onClick={onUndo} disabled={!canUndo}>
            撤销
          </button>
          <button type="button" className="hud-btn" onClick={onRedo} disabled={!canRedo}>
            重做
          </button>
          <button
            type="button"
            className={`hud-btn ${gridSnap ? 'is-active' : ''}`}
            onClick={() => setGridSnap((v) => !v)}
          >
            吸附
          </button>
          <button type="button" className="hud-btn trial-trigger-btn" onClick={onEnterTrial}>
            ▶ 试用
          </button>
          <button type="button" className="hud-btn" onClick={onResetDefault}>
            还原默认
          </button>
          <button type="button" className="hud-btn" onClick={onCancel}>
            取消
          </button>
          <button type="button" className="hud-btn is-active" onClick={onSave}>
            保存
          </button>
        </div>

        {overlapPairs.length > 0 && (
          <div className="overlap-warning">
            检测到 {overlapPairs.length} 处按键重叠，请拖动红色边框按键分开
          </div>
        )}

        {hiddenSlots.length > 0 && (
          <div className="hidden-chips">
            <span>已隐藏：</span>
            {hiddenSlots.map((s) => (
              <button
                key={s.id}
                type="button"
                className="hidden-chip"
                onClick={() => {
                  setSelectedId(s.id);
                  updateSlot(s.id, { visible: true });
                }}
              >
                + {formatBindingShortLabel(s.binding)}
                {s.label ? ` ${s.label}` : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Slot Inspector Modal */}
      {inspectorOpen && selectedSlot && (
        <div className="inspector-backdrop" onClick={() => setInspectorOpen(false)}>
          <div className="slot-inspector" onClick={(e) => e.stopPropagation()}>
            <div className="inspector-head">
              <strong>
                编辑按键 · {formatBindingShortLabel(selectedSlot.binding)}
                {selectedSlot.label ? ` (${selectedSlot.label})` : ''}
              </strong>
              <button type="button" className="hud-btn" onClick={() => setInspectorOpen(false)}>
                收起
              </button>
            </div>

            <div className="inspector-body">
              <div className="inspector-section">
                <div className="inspector-label-row">
                  <span>按键绑定</span>
                  <div className="inspector-quick-binds">
                    <button
                      type="button"
                      className="label-chip"
                      onClick={() => {
                        setComboMode(true);
                        updateSlot(selectedSlot.id, {
                          binding: { kind: 'combo', buttons: [], triggers: ['left', 'right'] },
                          label: selectedSlot.label || '双手抓',
                        });
                      }}
                    >
                      一键双手抓(LT+RT)
                    </button>
                    <label className="mini-switch-row">
                      <span>组合键</span>
                      <input
                        type="checkbox"
                        checked={comboMode}
                        onChange={(e) => setComboMode(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>
                <div className="mini-xbox-grid">
                  {XBOX_KEY_ROWS.map((row, idx) => (
                    <div key={idx} className="mini-xbox-row">
                      {row.map((item) => {
                        const label =
                          item.kind === 'button'
                            ? singleButtonLabel(item.key)
                            : item.side === 'left'
                              ? 'LT'
                              : 'RT';
                        const active = isTargetSelected(selectedSlot.binding, item);
                        return (
                          <button
                            key={label}
                            type="button"
                            className={`mini-key ${active ? 'is-selected' : ''}`}
                            onClick={() => handleBindKey(item)}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="inspector-section">
                <span>动作副标签（最多 4 字）</span>
                <input
                  className="inspector-input"
                  value={selectedSlot.label ?? ''}
                  maxLength={8}
                  placeholder="如：跳跃 / 抓取 / 切菜"
                  onChange={(e) =>
                    updateSlot(selectedSlot.id, { label: truncateLabel(e.target.value) })
                  }
                />
                <div className="label-chips">
                  {QUICK_PARTY_LABELS.map((word) => (
                    <button
                      key={word}
                      type="button"
                      className={`label-chip ${selectedSlot.label === word ? 'is-selected' : ''}`}
                      onClick={() => updateSlot(selectedSlot.id, { label: word })}
                    >
                      {word}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="label-chip"
                    onClick={() => updateSlot(selectedSlot.id, { label: undefined })}
                  >
                    清空
                  </button>
                </div>
              </div>

              <div className="inspector-section">
                <span>按键形状与大小</span>
                <div className="label-chips">
                  {SHAPE_OPTIONS.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      className={`label-chip ${(selectedSlot.cornerStyle ?? 'circle') === sh.id ? 'is-selected' : ''}`}
                      onClick={() => handleSetShape(sh.id)}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
                <div className="segmented-4">
                  {TIER_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={selectedSlot.tier === t.id ? 'is-selected' : ''}
                      onClick={() => updateSlot(selectedSlot.id, { tier: t.id })}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="slider-row">
                  <div className="slider-label">
                    <span>单键缩放</span>
                    <strong>{selectedSlot.scale.toFixed(2)}x</strong>
                  </div>
                  <TouchSafeSlider
                    min={0.65}
                    max={1.6}
                    step={0.05}
                    value={selectedSlot.scale}
                    ariaLabel="单键缩放"
                    onChange={(scale) => updateSlot(selectedSlot.id, { scale })}
                  />
                </div>
                <div className="segmented-3">
                  {ACCENT_OPTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={selectedSlot.accent === a.id ? 'is-selected' : ''}
                      onClick={() => updateSlot(selectedSlot.id, { accent: a.id })}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="inspector-section toggle-block">
                <span>抓握 / 锁定辅助</span>
                <div className="segmented-3">
                  {LATCH_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={
                        getEffectiveSlotLatchMode(selectedSlot) === opt.id ? 'is-selected' : ''
                      }
                      onClick={() =>
                        updateSlot(selectedSlot.id, {
                          latchMode: opt.id,
                          toggle: opt.id === 'toggle',
                        })
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <label className="toggle-row">
                  <span>按住此键拖动可同时转视角</span>
                  <span className="ui-switch">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedSlot.dragCamera)}
                      onChange={(e) =>
                        updateSlot(selectedSlot.id, { dragCamera: e.target.checked })
                      }
                    />
                    <span className="ui-switch-track">
                      <span className="ui-switch-thumb" />
                    </span>
                  </span>
                </label>
              </div>

              <div className="inspector-actions">
                <button
                  type="button"
                  className="hud-btn"
                  onClick={handleDuplicateSlot}
                  disabled={profile.slots.length >= 24}
                >
                  复制按键
                </button>
                <button
                  type="button"
                  className="hud-btn"
                  onClick={() =>
                    updateSlot(selectedSlot.id, { visible: !selectedSlot.visible })
                  }
                >
                  {selectedSlot.visible ? '隐藏' : '显示'}
                </button>
                <button
                  type="button"
                  className="hud-btn hud-btn-danger"
                  onClick={handleDeleteSlot}
                  disabled={profile.slots.length <= 1}
                >
                  删除
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
