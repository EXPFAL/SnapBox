import { useCallback, useEffect, useState } from 'react';
import { SnapBoxConnection, type ControllerSessionState } from './connection';
import { GamepadCanvas } from './components/GamepadCanvas';
import { SettingsDrawer } from './components/SettingsDrawer';
import {
  loadControllerSettings,
  saveControllerSettings,
  type ControllerSettings,
} from './layouts';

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
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const instance = new SnapBoxConnection(setSession);
    setConn(instance);
    return () => {
      instance.dispose();
    };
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

  const handlePatchSettings = useCallback(
    (patch: Partial<ControllerSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveControllerSettings(next);
        return next;
      });
    },
    [],
  );

  if (!conn) return null;

  return (
    <>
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
      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdate={handlePatchSettings}
        onEnterEditMode={() => {
          setSettingsOpen(false);
          setEditing(true);
        }}
      />
    </>
  );
}
