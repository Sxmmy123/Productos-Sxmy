import { Component, lazy, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Alert,
  Button,
  Center,
  createTheme,
  Group,
  MantineProvider,
  Stack,
} from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "../app/shared/sale-note/styles.css";
import "./styles.css";
import { SessionProvider, usePreferences, useSession } from "./core/session";
import { useThemeTransition } from "./core/useThemeTransition";
const Shell = lazy(() => import("./core/Shell"));
import Login from "./features/login/Login";
import { Busy } from "./components/common";
const allowed = [
  "tienda",
  "productos",
  "historial",
  "analisis",
  "compras",
  "cajeros",
];
let path = location.hash.replace(/^#\/?/, "");
try {
  const next = new URLSearchParams(location.search).get("next");
  if (next) path = new URL(next, location.href).hash.replace(/^#\/?/, "");
} catch {
  /* Invalid return URLs cannot leave the app. */
}
if (!allowed.includes(path)) path = "tienda";
history.replaceState(null, "", `${location.pathname}#/${path}`);
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30000 },
  },
});
const theme = createTheme({
  primaryColor: "navy",
  primaryShade: { light: 7, dark: 3 },
  defaultRadius: 6,
  fontFamily: "Inter, Segoe UI, Arial, sans-serif",
  fontSizes: {
    xs: ".75rem",
    sm: ".8125rem",
    md: ".875rem",
    lg: "1rem",
    xl: "1.25rem",
  },
  headings: {
    fontFamily: "Inter, Segoe UI, Arial, sans-serif",
    fontWeight: "500",
  },
  colors: {
    navy: [
      "#eff4fa",
      "#dce7f4",
      "#b8cde7",
      "#8aafd6",
      "#6597c7",
      "#4781b7",
      "#326b9f",
      "#204e7b",
      "#163f67",
      "#102f53",
    ],
  },
  breakpoints: { md: "56.25em" },
  components: {
    Button: { defaultProps: { fw: 500 } },
    Table: { defaultProps: { verticalSpacing: "xs", horizontalSpacing: "sm" } },
    Modal: {
      defaultProps: {
        overlayProps: { backgroundOpacity: 0.4, blur: 2 },
        zIndex: 300,
      },
    },
  },
});
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Center mih="100dvh">
        <Stack>
          <Alert color="red" title="No se pudo abrir la vista">
            Tus borradores guardados se conservaron.
          </Alert>
          <Button onClick={() => location.reload()}>Volver a cargar</Button>
        </Stack>
      </Center>
    ) : (
      this.props.children
    );
  }
}
function App() {
  const { profile, checking, error, retry, logout } = useSession(),
    { settings } = usePreferences();
  useThemeTransition(settings.general.theme);
  return (
    <MantineProvider
      theme={theme}
      forceColorScheme={settings.general.theme as "light" | "dark"}
    >
      <Notifications position="bottom-right" limit={3} />
      <Boundary>
        {checking ? (
          <Center mih="100dvh">
            <Stack align="center" gap="xs">
              <img src="assets/icons/icon.svg" alt="SXMY" width={46} />
              <Busy label="Recuperando tu sesion..." />
            </Stack>
          </Center>
        ) : error ? (
          <Center mih="100dvh">
            <Stack maw={420} p="lg">
              <Alert color="orange">{error}</Alert>
              <Group>
                <Button onClick={retry}>Reintentar</Button>
                <Button variant="default" onClick={logout}>
                  Cambiar cuenta
                </Button>
              </Group>
            </Stack>
          </Center>
        ) : profile ? (
          <Suspense fallback={<Busy label="Abriendo tu espacio..." />}>
            <HashRouter>
              <Shell key={profile.uid} />
            </HashRouter>
          </Suspense>
        ) : (
          <Login />
        )}
      </Boundary>
    </MantineProvider>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <SessionProvider>
      <App />
    </SessionProvider>
  </QueryClientProvider>,
);
if (import.meta.env.PROD) {
  const update = registerSW({
    onNeedRefresh() {
      window.dispatchEvent(
        new CustomEvent("sxmy:update-ready", { detail: () => update(true) }),
      );
    },
  });
}
if (import.meta.env.DEV && "serviceWorker" in navigator) {
  void navigator.serviceWorker.getRegistrations().then((registrations) => {
    const scope = new URL(import.meta.env.BASE_URL, location.href).href;
    registrations
      .filter((registration) => registration.scope === scope)
      .forEach((registration) => void registration.unregister());
  });
}
