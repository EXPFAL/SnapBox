import { useCallback, useEffect, useMemo, useState } from 'react';
import { SnapBoxConnection, type ControllerSessionState } from './connection';
import { GamepadCanvas } from './components/GamepadCanvas';
import { MobileHudCanvas } from './components/MobileHudCanvas';
import { ProfileManagerModal } from './components/ProfileManagerModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import {
  loadControllerSettings,
  saveControllerSettings,
  type ControllerSettings,
} from './layouts';
import {
  BUILTIN_MOBILE_PROFILE_IDS,
  createBlankMobileProfile,
  decodeSharePayload,
  duplicateMobileProfile,
  getEffectiveMobileProfile,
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

export function App() {
  const [conn, setConn] = useState<SnapBoxConnection | null>(null);
  const [session, setSession] = useState<ControllerSessionState>(INITIAL_SESSION);
  const [settings, setSettings] = useState<ControllerSettings>(() => loadControllerSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileManagerOpen, setProfileManagerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pendingShare, setPendingShare] = useState<MobileHudProfile | null>(null);

  useEffect(() => {
    const instance = new SnapBoxConnection(setSession);
    setConn(instance);
    return () => {
      instance.dispose();
    };
  }, []);

  // Detect ?profile=<base64url> share payload on startup
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const encoded = url.searchParams.get('profile');
      if (!encoded) return;
      const decoded = decodeSharePayload(encoded);
      setPendingShare(decoded);
      url.searchParams.delete('profile');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
    } catch {
      // Ignore invalid share links silently
    }
  }, []);

  useEffect(() => {
    conn?.setHapticsEnabled(settings.hapticsEnabled);
  }, [conn, settings.hapticsEnabled]);

  useEffect(() => {
    conn?.setButtonHaptics(settings.buttonHaptics);
  }, [conn, settings.buttonHaptics]);

  const handleChangeSettings = useCallback((next: ControllerSettings) => {
    setSettings(next);
    saveControllerSettings(next);
  }, []);

  const handlePatchSettings = useCallback((patch: Partial<ControllerSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const allMobileProfiles = useMemo(() => {
    const builtins = BUILTIN_MOBILE_PROFILE_IDS.map((id) =>
      getEffectiveMobileProfile(id, settings.mobileProfiles),
    );
    const users = Object.values(settings.mobileProfiles)
      .filter((p) => !p.isBuiltin)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    return [...builtins, ...users];
  }, [settings.mobileProfiles]);

  const activeMobileProfile = useMemo(
    () => getEffectiveMobileProfile(settings.activeMobileProfileId, settings.mobileProfiles),
    [settings.activeMobileProfileId, settings.mobileProfiles],
  );

  const handleUpdateMobileProfile = useCallback((nextProfile: MobileHudProfile) => {
    setSettings((prev) => {
      const next: ControllerSettings = {
        ...prev,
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
      const next: ControllerSettings = {
        ...prev,
        mobileProfiles: nextMap,
      };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const handleCreateBlank = useCallback(() => {
    const created = createBlankMobileProfile();
    handleUpdateMobileProfile(created);
    handlePatchSettings({ activeEngine: 'mobile_hud', activeMobileProfileId: created.id });
  }, [handleUpdateMobileProfile, handlePatchSettings]);

  const handleDuplicateProfile = useCallback(
    (source: MobileHudProfile) => {
      const copy = duplicateMobileProfile(source);
      handleUpdateMobileProfile(copy);
      handlePatchSettings({ activeEngine: 'mobile_hud', activeMobileProfileId: copy.id });
    },
    [handleUpdateMobileProfile, handlePatchSettings],
  );

  const handleRenameProfile = useCallback((profileId: string, newName: string) => {
    setSettings((prev) => {
      const target = prev.mobileProfiles[profileId];
      if (!target || target.isBuiltin) return prev;
      const next: ControllerSettings = {
        ...prev,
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
      const nextActive =
        prev.activeMobileProfileId === profileId
          ? 'builtin:mobile_party'
          : prev.activeMobileProfileId;
      const next: ControllerSettings = {
        ...prev,
        activeMobileProfileId: nextActive,
        mobileProfiles: nextMap,
      };
      saveControllerSettings(next);
      return next;
    });
  }, []);

  const handleImportProfile = useCallback(
    (imported: MobileHudProfile) => {
      const existsSameName = allMobileProfiles.some((p) => p.name === imported.name);
      const finalProfile: MobileHudProfile = existsSameName
        ? { ...imported, name: Array.from(`${imported.name}(导入)`).slice(0, 20).join('') }
        : imported;
      handleUpdateMobileProfile(finalProfile);
      handlePatchSettings({
        activeEngine: 'mobile_hud',
        activeMobileProfileId: finalProfile.id,
      });
    },
    [allMobileProfiles, handleUpdateMobileProfile, handlePatchSettings],
  );

  if (!conn) return null;

  return (
    <>
      {settings.activeEngine === 'mobile_hud' ? (
        <MobileHudCanvas
          connection={conn}
          session={session}
          profile={activeMobileProfile}
          allProfiles={allMobileProfiles}
          globalOpacity={settings.globalOpacity}
          deadzone={settings.deadzone}
          sensitivity={settings.sensitivity}
          visualRumbleEnabled={settings.visualRumbleEnabled}
          editing={editing}
          onOpenSettings={() => {
            setEditing(false);
            setSettingsOpen(true);
          }}
          onSetEditing={(next) => {
            if (next) setSettingsOpen(false);
            setEditing(next);
          }}
          onUpdateProfile={handleUpdateMobileProfile}
          onOpenProfileManager={() => setProfileManagerOpen(true)}
          onResetBuiltinProfile={() => handleResetBuiltinProfile(activeMobileProfile.id)}
        />
      ) : (
        <GamepadCanvas
          connection={conn}
          session={session}
          settings={settings}
          editing={editing}
          onOpenSettings={() => {
            setEditing(false);
            setSettingsOpen(true);
          }}
          onSetEditing={(next) => {
            if (next) setSettingsOpen(false);
            setEditing(next);
          }}
          onChangeSettings={handleChangeSettings}
        />
      )}

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        activeMobileProfile={activeMobileProfile}
        mobileProfiles={allMobileProfiles}
        onClose={() => setSettingsOpen(false)}
        onUpdate={handlePatchSettings}
        onUpdateMobileProfile={handleUpdateMobileProfile}
        onOpenProfileManager={() => {
          setSettingsOpen(false);
          setProfileManagerOpen(true);
        }}
        onEnterEditMode={() => {
          setSettingsOpen(false);
          setEditing(true);
        }}
      />

      <ProfileManagerModal
        open={profileManagerOpen}
        profiles={allMobileProfiles}
        activeProfileId={activeMobileProfile.id}
        onClose={() => setProfileManagerOpen(false)}
        onSelect={(id) => {
          handlePatchSettings({ activeEngine: 'mobile_hud', activeMobileProfileId: id });
        }}
        onCreateBlank={handleCreateBlank}
        onDuplicate={handleDuplicateProfile}
        onRename={handleRenameProfile}
        onDelete={handleDeleteProfile}
        onResetBuiltin={handleResetBuiltinProfile}
        onImport={handleImportProfile}
      />

      {pendingShare && (
        <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="导入分享布局">
          <div className="error-card">
            <strong>发现分享布局「{pendingShare.name}」</strong>
            <p>{pendingShare.description || `包含 ${pendingShare.slots.length} 个独立按键槽位`}</p>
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
