import { useCallback, useEffect, useMemo, useState } from 'react';
import { getGameCatalogEntry, resolveBuiltinSchemeId } from '@snapbox/protocol';
import { SnapBoxConnection, type ControllerSessionState } from './connection';
import { FeelSettingsDrawer } from './components/FeelSettingsDrawer';
import { GamePickerModal } from './components/GamePickerModal';
import { GamepadCanvas } from './components/GamepadCanvas';
import { MobileHudCanvas } from './components/MobileHudCanvas';
import {
  BUTTON_SIZE_SCALE,
  CAMERA_SPEED_MULT,
  PRESET_META,
  loadControllerSettings,
  saveControllerSettings,
  type ControllerSettings,
  type LayoutPresetId,
} from './layouts';
import {
  cloneMobileProfile,
  createBlankMobileProfile,
  decodeSharePayload,
  duplicateMobileProfile,
  getBuiltinMobileProfile,
  getEffectiveMobileProfile,
  getSchemeDisplayName,
  type MobileHudProfile,
} from './mobileLayouts';

const INITIAL_SESSION: ControllerSessionState = {
  phase: 'connecting',
  slot: null,
  roomLocked: false,
  previewMode: false,
  rttMs: null,
  errorMessage: null,
  rumble: { largeMotor: 0, smallMotor: 0, led: 0xff },
};

interface TouchEditSession {
  draft: MobileHudProfile;
  history: MobileHudProfile[];
  future: MobileHudProfile[];
  trialActive: boolean;
}

interface ClassicEditSession {
  draftSettings: ControllerSettings;
  trialActive: boolean;
}

export function App() {
  const [conn, setConn] = useState<SnapBoxConnection | null>(null);
  const [session, setSession] = useState<ControllerSessionState>(INITIAL_SESSION);
  const [settings, setSettings] = useState<ControllerSettings>(() => loadControllerSettings());
  const [gamePickerOpen, setGamePickerOpen] = useState(false);
  const [feelSettingsOpen, setFeelSettingsOpen] = useState(false);
  const [touchEdit, setTouchEdit] = useState<TouchEditSession | null>(null);
  const [classicEdit, setClassicEdit] = useState<ClassicEditSession | null>(null);
  const [pendingShare, setPendingShare] = useState<MobileHudProfile | null>(null);
  const [autoToast, setAutoToast] = useState<string | null>(null);

  useEffect(() => {
    const instance = new SnapBoxConnection(setSession);
    setConn(instance);
    return () => {
      instance.dispose();
    };
  }, []);

  // Detect ?game=<code> (from host QR code) or ?profile=<base64url> share payload on startup
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      let mutated = false;

      const gameParam = url.searchParams.get('game');
      if (gameParam) {
        const resolvedId = resolveBuiltinSchemeId(gameParam);
        const entry = getGameCatalogEntry(gameParam);
        if (resolvedId && entry) {
          setSettings((prev) => {
            const isClassic = resolvedId === 'builtin:classic_xbox';
            const next: ControllerSettings = {
              ...prev,
              schemaVersion: 3,
              activeSchemeId: resolvedId,
              activeEngine: isClassic ? 'classic' : 'mobile_hud',
              activeMobileProfileId: isClassic ? prev.activeMobileProfileId : resolvedId,
            };
            saveControllerSettings(next);
            return next;
          });
          setAutoToast(`已按房主设置自动切换为「${entry.name}」布局（点左上角可随时更换）`);
        }
        url.searchParams.delete('game');
        mutated = true;
      }

      const encoded = url.searchParams.get('profile');
      if (encoded) {
        const decoded = decodeSharePayload(encoded);
        setPendingShare(decoded);
        url.searchParams.delete('profile');
        mutated = true;
      }

      if (mutated) {
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
      }
    } catch {
      // Ignore malformed URL params silently
    }
  }, []);

  useEffect(() => {
    if (!autoToast) return;
    const timer = window.setTimeout(() => setAutoToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [autoToast]);

  useEffect(() => {
    conn?.setHapticsEnabled(settings.hapticsEnabled);
  }, [conn, settings.hapticsEnabled]);

  useEffect(() => {
    conn?.setButtonHaptics(settings.buttonHaptics);
  }, [conn, settings.buttonHaptics]);

  const handlePatchSettings = useCallback((patch: Partial<ControllerSettings>) => {
    setSettings((prev) => {
      const next: ControllerSettings = { ...prev, ...patch, schemaVersion: 3 };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const isClassic = settings.activeSchemeId === 'builtin:classic_xbox';

  const userProfiles = useMemo(
    () =>
      Object.values(settings.mobileProfiles)
        .filter((p) => !p.isBuiltin)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [settings.mobileProfiles],
  );

  const activeTouchProfile = useMemo(
    () =>
      getEffectiveMobileProfile(
        isClassic ? settings.activeMobileProfileId : settings.activeSchemeId,
        settings.mobileProfiles,
      ),
    [isClassic, settings.activeMobileProfileId, settings.activeSchemeId, settings.mobileProfiles],
  );

  const displayName = useMemo(() => {
    if (isClassic) {
      const sub = PRESET_META.find((p) => p.id === settings.activePreset);
      return sub ? `经典·${sub.name}` : '经典完整手柄';
    }
    return getSchemeDisplayName(settings.activeSchemeId, settings.mobileProfiles);
  }, [isClassic, settings.activePreset, settings.activeSchemeId, settings.mobileProfiles]);

  const handleSelectScheme = useCallback((schemeId: string) => {
    setTouchEdit(null);
    setClassicEdit(null);
    setSettings((prev) => {
      const classic = schemeId === 'builtin:classic_xbox';
      const next: ControllerSettings = {
        ...prev,
        schemaVersion: 3,
        activeSchemeId: schemeId,
        activeEngine: classic ? 'classic' : 'mobile_hud',
        activeMobileProfileId: classic ? prev.activeMobileProfileId : schemeId,
      };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const handleSelectClassicPreset = useCallback(
    (preset: LayoutPresetId) => {
      handlePatchSettings({ activePreset: preset });
    },
    [handlePatchSettings],
  );

  const handleUpdateTouchProfile = useCallback((nextProfile: MobileHudProfile) => {
    setSettings((prev) => {
      const next: ControllerSettings = {
        ...prev,
        schemaVersion: 3,
        activeSchemeId: nextProfile.id,
        activeEngine: 'mobile_hud',
        activeMobileProfileId: nextProfile.id,
        mobileProfiles: {
          ...prev.mobileProfiles,
          [nextProfile.id]: nextProfile,
        },
      };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const handleResetBuiltinProfile = useCallback((profileId: string) => {
    setSettings((prev) => {
      const nextMap = { ...prev.mobileProfiles };
      delete nextMap[profileId];
      const next: ControllerSettings = { ...prev, schemaVersion: 3, mobileProfiles: nextMap };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const handleCreateBlank = useCallback(() => {
    const created = createBlankMobileProfile();
    handleUpdateTouchProfile(created);
  }, [handleUpdateTouchProfile]);

  const handleDuplicateProfile = useCallback(
    (source: MobileHudProfile) => {
      const copy = duplicateMobileProfile(source);
      handleUpdateTouchProfile(copy);
    },
    [handleUpdateTouchProfile],
  );

  const handleRenameProfile = useCallback((profileId: string, newName: string) => {
    setSettings((prev) => {
      const target = prev.mobileProfiles[profileId];
      if (!target || target.isBuiltin) return prev;
      const next: ControllerSettings = {
        ...prev,
        schemaVersion: 3,
        mobileProfiles: {
          ...prev.mobileProfiles,
          [profileId]: { ...target, name: newName, updatedAt: Date.now() },
        },
      };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const handleDeleteProfile = useCallback((profileId: string) => {
    setSettings((prev) => {
      const nextMap = { ...prev.mobileProfiles };
      delete nextMap[profileId];
      const fallback =
        prev.activeSchemeId === profileId ? 'builtin:party_general' : prev.activeSchemeId;
      const next: ControllerSettings = {
        ...prev,
        schemaVersion: 3,
        activeSchemeId: fallback,
        activeMobileProfileId:
          fallback === 'builtin:classic_xbox' ? 'builtin:party_general' : fallback,
        mobileProfiles: nextMap,
      };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const handleImportProfile = useCallback(
    (imported: MobileHudProfile) => {
      const existsSameName = userProfiles.some((p) => p.name === imported.name);
      const finalProfile: MobileHudProfile = existsSameName
        ? { ...imported, name: Array.from(`${imported.name}(导入)`).slice(0, 20).join('') }
        : imported;
      handleUpdateTouchProfile(finalProfile);
    },
    [userProfiles, handleUpdateTouchProfile],
  );

  // Draft edit handlers (touch layouts)
  const handleEnterEditMode = useCallback(() => {
    setGamePickerOpen(false);
    setFeelSettingsOpen(false);
    if (isClassic) {
      setClassicEdit({
        draftSettings: {
          ...settings,
          customLayouts: { ...settings.customLayouts },
        },
        trialActive: false,
      });
    } else {
      setTouchEdit({
        draft: cloneMobileProfile(activeTouchProfile),
        history: [],
        future: [],
        trialActive: false,
      });
    }
  }, [isClassic, settings, activeTouchProfile]);

  const handlePushHistory = useCallback(() => {
    setTouchEdit((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        history: [...prev.history.slice(-29), cloneMobileProfile(prev.draft)],
        future: [],
      };
    });
  }, []);

  const handleTouchDraftChange = useCallback((next: MobileHudProfile, commitHistory: boolean) => {
    setTouchEdit((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        draft: next,
        history: commitHistory
          ? [...prev.history.slice(-29), cloneMobileProfile(prev.draft)]
          : prev.history,
        future: commitHistory ? [] : prev.future,
      };
    });
  }, []);

  const handleTouchUndo = useCallback(() => {
    setTouchEdit((prev) => {
      if (!prev || prev.history.length === 0) return prev;
      const previous = prev.history[prev.history.length - 1];
      return {
        ...prev,
        draft: previous,
        history: prev.history.slice(0, -1),
        future: [cloneMobileProfile(prev.draft), ...prev.future.slice(0, 29)],
      };
    });
  }, []);

  const handleTouchRedo = useCallback(() => {
    setTouchEdit((prev) => {
      if (!prev || prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        ...prev,
        draft: next,
        history: [...prev.history.slice(-29), cloneMobileProfile(prev.draft)],
        future: prev.future.slice(1),
      };
    });
  }, []);

  const handleTouchResetDefault = useCallback(() => {
    setTouchEdit((prev) => {
      if (!prev) return prev;
      const targetId = prev.draft.isBuiltin
        ? prev.draft.id
        : (prev.draft.baseBuiltinId ?? 'builtin:party_general');
      const base = getBuiltinMobileProfile(targetId);
      const resetDraft: MobileHudProfile = prev.draft.isBuiltin
        ? base
        : {
            ...base,
            id: prev.draft.id,
            name: prev.draft.name,
            isBuiltin: false,
            baseBuiltinId: targetId,
            updatedAt: Date.now(),
          };
      return {
        ...prev,
        draft: resetDraft,
        history: [...prev.history.slice(-29), cloneMobileProfile(prev.draft)],
        future: [],
      };
    });
  }, []);

  const handleSaveTouchEdit = useCallback(() => {
    if (!touchEdit) return;
    handleUpdateTouchProfile({ ...touchEdit.draft, updatedAt: Date.now() });
    setTouchEdit(null);
  }, [touchEdit, handleUpdateTouchProfile]);

  const handleSaveClassicEdit = useCallback(() => {
    if (!classicEdit) return;
    setSettings(classicEdit.draftSettings);
    saveControllerSettings(classicEdit.draftSettings);
    setClassicEdit(null);
  }, [classicEdit]);

  if (!conn) return null;

  const buttonScale = BUTTON_SIZE_SCALE[settings.buttonSizePreset];
  const cameraSpeedMult = CAMERA_SPEED_MULT[settings.cameraSpeedPreset];
  const uiOverlayBlocked = gamePickerOpen || feelSettingsOpen || pendingShare !== null;

  return (
    <>
      {!isClassic ? (
        <MobileHudCanvas
          connection={conn}
          session={session}
          profile={touchEdit ? touchEdit.draft : activeTouchProfile}
          displayName={displayName}
          buttonScale={buttonScale}
          cameraSpeedMult={cameraSpeedMult}
          globalOpacity={settings.globalOpacity}
          deadzone={settings.deadzone}
          sensitivity={settings.sensitivity}
          visualRumbleEnabled={settings.visualRumbleEnabled}
          uiOverlayBlocked={uiOverlayBlocked}
          editing={touchEdit !== null}
          trialActive={touchEdit?.trialActive ?? false}
          canUndo={(touchEdit?.history.length ?? 0) > 0}
          canRedo={(touchEdit?.future.length ?? 0) > 0}
          onOpenGamePicker={() => {
            setFeelSettingsOpen(false);
            setGamePickerOpen(true);
          }}
          onOpenFeelSettings={() => {
            setGamePickerOpen(false);
            setFeelSettingsOpen(true);
          }}
          onEnterEditMode={handleEnterEditMode}
          onDraftChange={handleTouchDraftChange}
          onPushHistory={handlePushHistory}
          onUndo={handleTouchUndo}
          onRedo={handleTouchRedo}
          onToggleTrial={(trialActive) =>
            setTouchEdit((prev) => (prev ? { ...prev, trialActive } : prev))
          }
          onResetDefault={handleTouchResetDefault}
          onCancelEdit={() => setTouchEdit(null)}
          onSaveEdit={handleSaveTouchEdit}
        />
      ) : (
        <GamepadCanvas
          connection={conn}
          session={session}
          settings={classicEdit ? classicEdit.draftSettings : settings}
          displayName={displayName}
          buttonScale={buttonScale}
          uiOverlayBlocked={uiOverlayBlocked}
          editing={classicEdit !== null}
          trialActive={classicEdit?.trialActive ?? false}
          onOpenGamePicker={() => {
            setFeelSettingsOpen(false);
            setGamePickerOpen(true);
          }}
          onOpenFeelSettings={() => {
            setGamePickerOpen(false);
            setFeelSettingsOpen(true);
          }}
          onEnterEditMode={handleEnterEditMode}
          onToggleTrial={(trialActive) =>
            setClassicEdit((prev) => (prev ? { ...prev, trialActive } : prev))
          }
          onCancelEdit={() => setClassicEdit(null)}
          onSaveEdit={handleSaveClassicEdit}
          onChangeSettings={(next) =>
            setClassicEdit((prev) => (prev ? { ...prev, draftSettings: next } : prev))
          }
        />
      )}

      {autoToast && (
        <div className="auto-scheme-toast" role="status">
          <span>{autoToast}</span>
          <button type="button" onClick={() => setAutoToast(null)}>
            知道了
          </button>
        </div>
      )}

      <GamePickerModal
        open={gamePickerOpen}
        activeSchemeId={settings.activeSchemeId}
        classicPreset={settings.activePreset}
        activeTouchProfile={activeTouchProfile}
        userProfiles={userProfiles}
        onClose={() => setGamePickerOpen(false)}
        onSelectScheme={handleSelectScheme}
        onSelectClassicPreset={handleSelectClassicPreset}
        onCreateBlank={handleCreateBlank}
        onDuplicate={handleDuplicateProfile}
        onRename={handleRenameProfile}
        onDelete={handleDeleteProfile}
        onResetBuiltin={handleResetBuiltinProfile}
        onImport={handleImportProfile}
      />

      <FeelSettingsDrawer
        open={feelSettingsOpen}
        settings={settings}
        isClassic={isClassic}
        activeTouchProfile={activeTouchProfile}
        onClose={() => setFeelSettingsOpen(false)}
        onUpdateSettings={handlePatchSettings}
        onUpdateTouchProfile={handleUpdateTouchProfile}
        onReconnect={() => conn.manualReconnect()}
      />

      {pendingShare && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="导入分享布局">
          <div className="error-card">
            <strong>发现分享方案「{pendingShare.name}」</strong>
            <p>{pendingShare.description || `包含 ${pendingShare.slots.length} 个按键`}</p>
            <div className="profile-top-actions" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className="hud-btn"
                onClick={() => setPendingShare(null)}
              >
                忽略
              </button>
              <button
                type="button"
                className="hud-btn is-active"
                onClick={() => {
                  handleImportProfile(pendingShare);
                  setPendingShare(null);
                }}
              >
                导入并启用
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
