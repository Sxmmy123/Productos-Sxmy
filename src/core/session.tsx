import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth } from "../../app/shared/firebase/firebase-app.js";
import type { Profile } from "../types";
import { transitionTheme } from "./theme-transition";
import {
  getPreferences,
  initializePreferences,
  updatePreferences,
  preferencesStatus,
} from "../../app/modules/configuracion/preferences.js";

type Session = {
  profile: Profile | null;
  checking: boolean;
  error: string;
  retry: () => void;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
};
const SessionContext = createContext<Session>(null!);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [checking, setChecking] = useState(true),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let revision = 0,
      alive = true;
    setChecking(true);
    setError("");
    const stop = onAuthStateChanged(
      auth,
      async (user) => {
        const current = ++revision;
        setChecking(true);
        setError("");
        setProfile(null);
        if (!user) {
          setChecking(false);
          return;
        }
        try {
          const { getUserProfile } =
            await import("../../app/shared/services/user-service.js");
          const value = await getUserProfile(user.uid);
          if (!alive || current !== revision) return;
          if (!value?.activo || !["admin", "cajero"].includes(value.rol))
            throw new Error(
              "Tu cuenta no tiene un perfil activo. Contacta al administrador.",
            );
          initializePreferences(user.uid);
          setProfile(value as Profile);
        } catch (e) {
          if (alive && current === revision)
            setError(
              e instanceof Error
                ? e.message
                : "No se pudo verificar tu cuenta.",
            );
        } finally {
          if (alive && current === revision) setChecking(false);
        }
      },
      () => {
        setError("No se pudo recuperar la sesion. Comprueba tu conexion.");
        setChecking(false);
      },
    );
    return () => {
      alive = false;
      revision++;
      stop();
    };
  }, [attempt]);
  async function login(email: string, password: string, remember: boolean) {
    await setPersistence(
      auth,
      remember ? browserLocalPersistence : browserSessionPersistence,
    );
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }
  return (
    <SessionContext.Provider
      value={{
        profile,
        checking,
        error,
        retry: () => setAttempt((x) => x + 1),
        login,
        logout: () => signOut(auth),
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
export const useSession = () => useContext(SessionContext);
export const resetPassword = (email: string) =>
  sendPasswordResetEmail(auth, email.trim());

function updateSettings(patch: any) {
  const theme = patch.general?.theme;
  if (
    ["light", "dark"].includes(theme) &&
    theme !== getPreferences().general.theme
  ) {
    transitionTheme(() => updatePreferences(patch));
  } else updatePreferences(patch);
}

export function usePreferences() {
  const [settings, setSettings] = useState(getPreferences);
  const [status, setStatus] = useState(preferencesStatus);
  useEffect(() => {
    const update = () => {
      setSettings(getPreferences());
      setStatus(preferencesStatus());
    };
    update();
    document.addEventListener("sxmy:preferences-change", update);
    document.addEventListener("sxmy:preferences-status", update);
    return () => {
      document.removeEventListener("sxmy:preferences-change", update);
      document.removeEventListener("sxmy:preferences-status", update);
    };
  }, []);
  return { settings, update: updateSettings, status };
}
