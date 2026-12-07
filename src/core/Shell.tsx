import { lazy, Suspense, useEffect, useState } from "react";
import {
  AppShell,
  Avatar,
  Badge,
  Button,
  Burger,
  Tooltip,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { useQueryClient } from "@tanstack/react-query";
import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Moon,
  Package,
  ReceiptText,
  Search,
  Settings2,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Users,
  WifiOff,
} from "lucide-react";
import { usePreferences, useSession } from "./session";
import { useProducts } from "./data";
import { lowStock } from "../../app/shared/services/sales-domain.js";
import { Busy, Confirm, Tool, Toggle } from "../components/common";
import Settings from "../components/Settings";
import GlobalSearch from "../components/GlobalSearch";
const Pos = lazy(() => import("../features/pos/Pos"));
const Products = lazy(() => import("../features/products/Products"));
const History = lazy(() => import("../features/history/History"));
const Analysis = lazy(() => import("../features/analysis/Analysis"));
const Purchases = lazy(() => import("../features/purchases/Purchases"));
const Cashiers = lazy(() => import("../features/cashiers/Cashiers"));
const nav = [
  { path: "tienda", label: "Tienda", icon: ShoppingCart },
  { path: "productos", label: "Productos", icon: Package },
  { path: "historial", label: "Historial", icon: ReceiptText },
  { path: "analisis", label: "Analisis", icon: BarChart3 },
  { path: "compras", label: "Compras", icon: ShoppingBag },
  { path: "cajeros", label: "Cajeros", icon: Users },
];
export default function Shell() {
  const { profile, logout } = useSession(),
    { settings, update } = usePreferences();
  const [opened, setOpened] = useState(false),
    [config, setConfig] = useState(false),
    [search, setSearch] = useState(false),
    [online, setOnline] = useState(navigator.onLine),
    [touch, setTouch] = useState(false);
  const [updateReady, setUpdateReady] = useState<(() => void) | null>(null);
  const [confirmUpdate, setConfirmUpdate] = useState(false);
  const location = useLocation(),
    navigate = useNavigate(),
    client = useQueryClient();
  const [posLoaded, setPosLoaded] = useState(location.pathname === "/tienda");
  const desktop = useMediaQuery("(min-width: 900px)"),
    collapsed = settings.general.sidebarCollapsed && desktop;
  const title =
    nav.find((n) => location.pathname === "/" + n.path)?.label || "Tienda";
  const { data: products = [] } = useProducts(),
    alerts = products.filter(lowStock).length;
  useEffect(() => {
    setOpened(false);
    if (location.pathname === "/tienda") setPosLoaded(true);
  }, [location.pathname]);
  useEffect(() => {
    try {
      setTouch(localStorage.getItem(`sxmy-touch:${profile!.uid}`) === "1");
    } catch {
      /* Optional local preference. */
    }
    const changed = () => setOnline(navigator.onLine);
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((s) => !s);
      }
    };
    const ready = (e: Event) => setUpdateReady(() => (e as CustomEvent).detail);
    window.addEventListener("online", changed);
    window.addEventListener("offline", changed);
    window.addEventListener("keydown", keys);
    window.addEventListener("sxmy:update-ready", ready);
    return () => {
      window.removeEventListener("online", changed);
      window.removeEventListener("offline", changed);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("sxmy:update-ready", ready);
    };
  }, [profile!.uid]);
  return (
    <AppShell
      header={{ height: 58 }}
      navbar={{
        width: collapsed ? 76 : 220,
        breakpoint: 900,
        collapsed: { mobile: !opened },
      }}
      padding={0}
      className={`${collapsed ? "sidebar-collapsed" : ""} ${touch ? "touch-mode" : ""}`}
    >
      <AppShell.Header>
        <div className="app-header">
          <Burger
            opened={opened}
            onClick={() => setOpened(!opened)}
            hiddenFrom="md"
            aria-label="Abrir menu"
            size="sm"
          />
          <span className="mobile-page-title">{title}</span>
          <span className="desktop-header-label">Espacio de trabajo</span>
          {!online && (
            <Badge color="orange" leftSection={<WifiOff size={12} />}>
              Sin conexion
            </Badge>
          )}
          <div className="header-tools">
            {updateReady && (
              <Button
                size="compact-xs"
                variant="light"
                onClick={() => setConfirmUpdate(true)}
              >
                Actualizar
              </Button>
            )}
            <Tool
              label="Buscar productos o notas"
              onClick={() => setSearch(true)}
            >
              <Search size={19} />
            </Tool>
            <Tooltip label="Alertas de stock">
              <Button
                variant="subtle"
                size="compact-sm"
                color={alerts ? "orange" : "gray"}
                leftSection={<Bell size={17} />}
                onClick={() => {
                  update({
                    products: { onlyLowStock: true, showActive: true },
                  });
                  navigate("/productos");
                }}
              >
                {alerts}
              </Button>
            </Tooltip>
            <Avatar size={28} color="navy" radius="sm">
              {profile!.nombre.slice(0, 1)}
            </Avatar>
          </div>
        </div>
      </AppShell.Header>
      <AppShell.Navbar className="sidebar">
        <div className="sidebar-brand">
          <img src="assets/icons/icon.svg" alt="SXMY" />
          <span>
            Productos <strong>SXMY</strong>
          </span>
        </div>
        <nav aria-label="Navegacion principal">
          {nav
            .filter((n) => n.path !== "cajeros" || profile!.rol === "admin")
            .map((n) => (
              <Tooltip
                label={n.label}
                position="right"
                disabled={!collapsed}
                key={n.path}
              >
                <NavLink to={"/" + n.path} aria-label={n.label}>
                  <n.icon size={19} strokeWidth={1.6} />
                  <span>{n.label}</span>
                </NavLink>
              </Tooltip>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-theme">
            <Tooltip
              label={
                settings.general.theme === "dark"
                  ? "Cambiar a modo claro"
                  : "Cambiar a modo oscuro"
              }
              withArrow
              events={{ hover: true, focus: true, touch: true }}
            >
              <button
                className="theme-toggle"
                aria-label={
                  settings.general.theme === "dark"
                    ? "Activar modo claro"
                    : "Activar modo oscuro"
                }
                aria-pressed={settings.general.theme === "dark"}
                onClick={() =>
                  update({
                    general: {
                      theme:
                        settings.general.theme === "dark" ? "light" : "dark",
                    },
                  })
                }
              >
                <span key={settings.general.theme} className="theme-glyph">
                  {settings.general.theme === "dark" ? (
                    <Moon size={21} />
                  ) : (
                    <Sun size={21} />
                  )}
                </span>
              </button>
            </Tooltip>
          </div>
          <div className="sidebar-toggles">
            <Toggle
              label="Pushbuy"
              description="Agrega una unidad al tocar un producto. Sustituye los botones + y -; puedes quitar unidades desde el carrito."
              checked={settings.general.pushbuy}
              collapsed={!!collapsed}
              onChange={(pushbuy) => update({ general: { pushbuy } })}
            />
            <Toggle
              label="Modo tactil"
              description="Aumenta el tamano de los botones y controles de cantidad para usarlos con los dedos. Se guarda solo en este dispositivo."
              collapsed={!!collapsed}
              checked={touch}
              onChange={(next) => {
                setTouch(next);
                try {
                  localStorage.setItem(
                    `sxmy-touch:${profile!.uid}`,
                    next ? "1" : "0",
                  );
                } catch {
                  /* Toggle remains functional for this visit. */
                }
              }}
            />
          </div>
          <Tooltip
            label="Sonidos de venta y formato de impresion"
            position="right"
          >
            <button
              className="sidebar-control"
              onClick={() => setConfig(true)}
              aria-label="Mi configuracion"
            >
              <Settings2 size={18} />
              <span>Configuracion</span>
            </button>
          </Tooltip>
          <div className="sidebar-profile">
            <span>
              {profile!.nombre}
              <small>
                {profile!.rol === "admin" ? "Administrador" : "Cajero"}
              </small>
            </span>
          </div>
          <Tooltip label="Cerrar sesion" disabled={!collapsed} position="right">
            <button
              className="sidebar-control"
              onClick={async () => {
                await logout();
                client.clear();
              }}
              aria-label="Cerrar sesion"
            >
              <LogOut size={18} />
              <span>Salir</span>
            </button>
          </Tooltip>
          <Tooltip
            label={
              collapsed
                ? "Mostrar nombres de los modulos"
                : "Contraer el menu y conservar los iconos"
            }
            position="right"
            withArrow
          >
            <button
              className="sidebar-collapse"
              onClick={() =>
                update({ general: { sidebarCollapsed: !collapsed } })
              }
              aria-label={collapsed ? "Expandir menu" : "Contraer menu"}
            >
              {collapsed ? (
                <ChevronRight size={17} />
              ) : (
                <ChevronLeft size={17} />
              )}
            </button>
          </Tooltip>
        </div>
      </AppShell.Navbar>
      {opened && !desktop && (
        <button
          className="sidebar-backdrop"
          aria-label="Cerrar menu"
          onClick={() => setOpened(false)}
        />
      )}
      <AppShell.Main>
        <main className="workspace" key={profile!.uid}>
          <Suspense fallback={<Busy />}>
            {posLoaded && (
              <div hidden={location.pathname !== "/tienda"}>
                <Pos />
              </div>
            )}
            <Routes>
              <Route path="/tienda" element={null} />
              <Route path="/productos" element={<Products />} />
              <Route path="/historial" element={<History />} />
              <Route path="/analisis" element={<Analysis />} />
              <Route path="/compras" element={<Purchases />} />
              <Route
                path="/cajeros"
                element={
                  profile!.rol === "admin" ? (
                    <Cashiers />
                  ) : (
                    <Navigate to="/tienda" replace />
                  )
                }
              />
              <Route path="*" element={<Navigate to="/tienda" replace />} />
            </Routes>
          </Suspense>
        </main>
      </AppShell.Main>
      <Settings opened={config} close={() => setConfig(false)} />
      <GlobalSearch opened={search} close={() => setSearch(false)} />
      <Confirm
        opened={confirmUpdate}
        close={() => setConfirmUpdate(false)}
        title="Actualizar aplicacion"
        confirm={() => updateReady?.()}
      >
        La aplicacion se recargara. Los borradores guardados se conservaran en
        este dispositivo.
      </Confirm>
    </AppShell>
  );
}
