import { useEffect, useState } from 'react';
import { SnapBoxConnection, type ControllerSessionState } from './connection';
import { BasicGamepad } from './components/BasicGamepad';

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

  useEffect(() => {
    const instance = new SnapBoxConnection(setSession);
    setConn(instance);
    return () => {
      instance.dispose();
    };
  }, []);

  if (!conn) return null;
  return <BasicGamepad connection={conn} session={session} />;
}
