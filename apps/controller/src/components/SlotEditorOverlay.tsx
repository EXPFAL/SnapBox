import { useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import type { ButtonMaskKey } from '@snapbox/protocol';
import {
  QUICK_PARTY_LABELS,
  findSmartSlotPosition,
  formatBindingShortLabel,
  generateSlotId,
  getBindingXboxColor,
  pickUnusedBinding,
  singleButtonLabel,
  truncateLabel,
  type CustomButtonSlot,
  type MobileHudProfile,
  type SlotAccentStyle,
  type SlotVisualTier,
  type XboxInputTarget,
} from '../mobileLayouts';
import { TouchSafeSlider } from './TouchSafeSlider';

interface SlotEditorOverlayProps {
  canvasRef: RefObject<HTMLDivElement | null>;
  profile: MobileHudProfile;
  allProfiles: MobileHudProfile[];
  themeColor: string;
  onUpdateProfile: (next: MobileHudProfile) => void;
  onOpenProfileManager: () => void;
  onResetBuiltinProfile: () => void;
  onDone: () => void;
}

const XBOX_KEY_ROWS: Array<Array<{ kind: 'button'; key: ButtonMaskKey } | { kind: 'trigger'; side: 'left' | 'right' }>> = [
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
  { id: 'secondary', label: '卫星键' },
  { id: 'auxiliary', label: '辅助键' },
  { id: 'mini', label: '迷你' },
];

const ACCENT_OPTIONS: Array<{ id: SlotAccentStyle; label: string }> = [
  { id: 'xbox', label: 'Xbox色' },
  { id: 'player', label: '玩家色' },
  { id: 'neutral', label: '中性' },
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
  onUpdateProfile,
  onOpenProfileManager,
  onResetBuiltinProfile,
  onDone,
}: SlotEditorOverlayProps) {
  const [selectedId, setSelectedId] = useState<string>(profile.slots[0]?.id ?? '');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [gridSnap, setGridSnap] = useState(true);
  const [comboMode, setComboMode] = useState(false);
  const [snapGuideX, setSnapGuideX] = useState<number | null>(null);
  const [snapGuideY, setSnapGuideY] = useState<number | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    kind: 'slot' | 'anchor' | 'divider';
    slotId?: string;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const selectedSlot = profile.slots.find((s) => s.id === selectedId) ?? profile.slots[0];
  const hiddenSlots = profile.slots.filter((s) => !s.visible);
  const dockAtTop = selectedSlot ? selectedSlot.y >= 50 : false;

  const updateSlot = (slotId: string, patch: Partial<CustomButtonSlot>) => {
    onUpdateProfile({
      ...profile,
      updatedAt: Date.now(),
      slots: profile.slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
    });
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

    // Align to canvas center or sibling slot centers within 1.5%
    const xTargets = [50, ...profile.slots.filter((s) => s.visible && s.id !== excludeId).map((s) => s.x)];
    const yTargets = [50, ...profile.slots.filter((s) => s.visible && s.id !== excludeId).map((s) => s.y)];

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

  const startAnchorDrag = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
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
    dragRef.current = {
      pointerId: e.pointerId,
      kind: 'divider',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: profile.leftStick.zoneWidthPct,
      startY: 0,
    };
  };

  const handleDragMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    e.preventDefault();
    const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100;

    if (drag.kind === 'slot' && drag.slotId) {
      const snapped = applySnap(drag.startX + dxPct, drag.startY + dyPct, drag.slotId);
      updateSlot(drag.slotId, snapped);
    } else if (drag.kind === 'anchor') {
      const ax = Math.max(8, Math.min(46, Math.round((drag.startX + dxPct) * 10) / 10));
      const ay = Math.max(20, Math.min(88, Math.round((drag.startY + dyPct) * 10) / 10));
      onUpdateProfile({
        ...profile,
        updatedAt: Date.now(),
        leftStick: { ...profile.leftStick, anchorX: ax, anchorY: ay },
      });
    } else if (drag.kind === 'divider') {
      const width = Math.max(30, Math.min(55, Math.round(drag.startX + dxPct)));
      onUpdateProfile({
        ...profile,
        updatedAt: Date.now(),
        leftStick: { ...profile.leftStick, zoneWidthPct: width },
      });
    }
  };

  const handleDragUp = (e: PointerEvent<HTMLDivElement>) => {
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
      binding,
      accent: 'xbox',
    };
    onUpdateProfile({
      ...profile,
      updatedAt: Date.now(),
      slots: [...profile.slots, newSlot],
    });
    setSelectedId(newSlot.id);
    setComboMode(false);
    setInspectorOpen(true);
  };

  const handleDuplicateSlot = () => {
    if (!selectedSlot || profile.slots.length >= 24) return;
    const copy: CustomButtonSlot = {
      ...selectedSlot,
      id: generateSlotId(profile.slots),
      x: Math.min(93, selectedSlot.x + 6),
      y: Math.max(8, selectedSlot.y - 6),
      visible: true,
    };
    onUpdateProfile({
      ...profile,
      updatedAt: Date.now(),
      slots: [...profile.slots, copy],
    });
    setSelectedId(copy.id);
  };

  const handleDeleteSlot = () => {
    if (!selectedSlot || profile.slots.length <= 1) return;
    const nextSlots = profile.slots.filter((s) => s.id !== selectedSlot.id);
    onUpdateProfile({
      ...profile,
      updatedAt: Date.now(),
      slots: nextSlots,
    });
    setSelectedId(nextSlots[0]?.id ?? '');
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

    // Combo mode: toggle button/trigger membership up to 4 buttons.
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
        if (buttons.length + triggers.length > 1) {
          buttons = buttons.filter((b) => b !== item.key);
        }
      } else if (buttons.length < 4) {
        buttons.push(item.key);
      }
    } else {
      if (triggers.includes(item.side)) {
        if (buttons.length + triggers.length > 1) {
          triggers = triggers.filter((t) => t !== item.side);
        }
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
      {/* Snap reference guides */}
      {snapGuideX !== null && (
        <div className="snap-guide-v" style={{ left: `${snapGuideX}%` }} />
      )}
      {snapGuideY !== null && (
        <div className="snap-guide-h" style={{ top: `${snapGuideY}%` }} />
      )}

      {/* Draggable Zone Divider between Left Stick & Right Swipe Camera */}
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
      <span className="zone-watermark zone-watermark-left">左摇杆区</span>
      <span className="zone-watermark zone-watermark-right">右划屏视角区</span>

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

      {/* Draggable Independent Button Slots */}
      {profile.slots.map((slot) => {
        const isSelected = selectedSlot?.id === slot.id;
        const xboxColor = slot.accent === 'xbox' ? getBindingXboxColor(slot.binding) : null;
        const slotColor = xboxColor ?? (slot.accent === 'player' ? themeColor : '#cbd5e1');
        const keyLabel = formatBindingShortLabel(slot.binding);

        return (
          <div
            key={slot.id}
            className={`ctrl-anchor is-editing ${isSelected ? 'is-selected' : ''}`}
            style={
              {
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                transform: `translate(-50%, -50%) scale(calc(${slot.scale} * var(--slot-vp-scale, 1)))`,
                opacity: slot.visible ? 1 : 0.34,
                '--slot-accent': slotColor,
              } as CSSProperties
            }
            onPointerDown={startSlotDrag(slot)}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragUp}
            onPointerCancel={handleDragUp}
          >
            <div className={`slot-btn tier-${slot.tier}`}>
              <span className="slot-label-dual">
                <strong className="slot-key-main">{keyLabel}</strong>
                {slot.label && <small className="slot-key-sub">{slot.label}</small>}
              </span>
            </div>
            <span className="edit-tag">
              {keyLabel}
              {slot.toggle ? ' · 锁' : ''}
              {slot.dragCamera ? ' · 视' : ''}
            </span>
          </div>
        );
      })}

      {/* Smart-Dock Compact Toolbar */}
      <div className={`smart-dock ${dockAtTop ? 'dock-top' : 'dock-bottom'}`}>
        <div className="smart-dock-row">
          <button type="button" className="hud-btn" onClick={onOpenProfileManager}>
            方案：{profile.name}
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={handleAddSlot}
            disabled={profile.slots.length >= 24}
          >
            + 添加按键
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
          <button
            type="button"
            className={`hud-btn ${gridSnap ? 'is-active' : ''}`}
            onClick={() => setGridSnap((v) => !v)}
          >
            吸附
          </button>
          {profile.isBuiltin && (
            <button type="button" className="hud-btn" onClick={onResetBuiltinProfile}>
              还原默认
            </button>
          )}
          <button type="button" className="hud-btn is-active" onClick={onDone}>
            完成
          </button>
        </div>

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

      {/* Slot Inspector Drawer */}
      {inspectorOpen && selectedSlot && (
        <div className="inspector-backdrop" onClick={() => setInspectorOpen(false)}>
          <div className="slot-inspector" onClick={(e) => e.stopPropagation()}>
            <div className="inspector-head">
              <strong>
                槽位检查器 · {formatBindingShortLabel(selectedSlot.binding)}
                {selectedSlot.label ? ` (${selectedSlot.label})` : ''}
              </strong>
              <button type="button" className="hud-btn" onClick={() => setInspectorOpen(false)}>
                收起
              </button>
            </div>

            <div className="inspector-body">
              {/* 4-row mini Xbox key grid */}
              <div className="inspector-section">
                <div className="inspector-label-row">
                  <span>按键绑定</span>
                  <label className="mini-switch-row">
                    <span>组合键模式</span>
                    <input
                      type="checkbox"
                      checked={comboMode}
                      onChange={(e) => setComboMode(e.target.checked)}
                    />
                  </label>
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

              {/* Semantic Label + Quick Party Chips */}
              <div className="inspector-section">
                <span>语义副标签（最多 4 字）</span>
                <input
                  className="inspector-input"
                  value={selectedSlot.label ?? ''}
                  maxLength={8}
                  placeholder="如：跳跃 / 抓取"
                  onChange={(e) =>
                    updateSlot(selectedSlot.id, {
                      label: truncateLabel(e.target.value),
                    })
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

              {/* Visual Tier, Scale & Accent */}
              <div className="inspector-section">
                <span>尺寸层级与色标</span>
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

              {/* Advanced Flags */}
              <div className="inspector-section toggle-block">
                <label className="toggle-row">
                  <span>按住锁定（Toggle，点一下锁住）</span>
                  <span className="ui-switch">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedSlot.toggle)}
                      onChange={(e) =>
                        updateSlot(selectedSlot.id, { toggle: e.target.checked })
                      }
                    />
                    <span className="ui-switch-track">
                      <span className="ui-switch-thumb" />
                    </span>
                  </span>
                </label>
                <label className="toggle-row">
                  <span>拖动转视角（Aim-while-Hold）</span>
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

              {/* Slot Actions */}
              <div className="inspector-actions">
                <button
                  type="button"
                  className="hud-btn"
                  onClick={handleDuplicateSlot}
                  disabled={profile.slots.length >= 24}
                >
                  复制槽位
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
