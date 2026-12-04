import { auth } from "../shared/firebase/firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getUserProfile } from "../shared/services/user-service.js";
import { navigationReady, setNavigationUser } from "./navigation.js?v=11";
import { initializeSettings } from "../modules/configuracion/controller.js?v=4";
import { loginDestination, resolveModule } from "./routes.js?v=6";
import { dataExpired, dataVersion } from "./data-cache.js?v=2";

const modules = {
    productos: {
        viewVersion: 2,
        script: "../modules/productos/controller.js?v=5",
        resources: ["products"],
        ready: "#productsTable"
    },
    historial: {
        script: "../modules/historial/controller.js?v=11",
        resources: ["sales"],
        paged: true,
        ready: "#salesList"
    },
    analisis: {
        script: "../modules/analisis/controller.js?v=3",
        resources: ["products", "sales"],
        ready: "#topProducts"
    },
    tienda: {
        script: "../modules/tienda/controller.js?v=14",
        resources: ["products"],
        ready: "#grid"
    },
    compras: {
        viewVersion: 6,
        script: "../modules/compras/controller.js?v=7",
        resources: ["products"],
        paged: true,
        ready: "#purchaseEditor"
    },
    cajeros: {
        script: "../modules/cajeros/controller.js?v=3",
        resources: ["sales"],
        ready: "#cashierForm"
    }
};
const instances = new Map();
const views = new Map();
const preloadedScripts = new Set();
const status = document.getElementById("moduleStatus");
const retry = document.getElementById("retryModule");
const skeleton = document.getElementById("panelSkeleton");
let session = null;
let authRevision = 0;
let routeRevision = 0;
let verifyingUid = "", verification = null, deniedReason = "";

function message(text, failed = false) {
    status.hidden = !text;
    status.querySelector("span").textContent = text;
    retry.hidden = !failed;
}

function prepareModule(name) {
    const definition = modules[name];
    if (!definition) return Promise.resolve("");
    if (!preloadedScripts.has(name)) {
        const preload = document.createElement("link");
        preload.rel = "modulepreload";
        preload.href = new URL(definition.script, import.meta.url).href;
        document.head.append(preload);
        preloadedScripts.add(name);
    }
    if (views.has(name)) return views.get(name);
    const version = definition.viewVersion ? `?v=${definition.viewVersion}` : "";
    const pending = fetch(new URL(`../modules/${name}/view.html${version}`, import.meta.url)).then(response => {
        if (!response.ok) throw new Error("No se pudo abrir el modulo");
        return response.text();
    }).catch(error => { views.delete(name); throw error; });
    views.set(name, pending);
    return pending;
}

async function mount(name, definition) {
    const section = document.getElementById(`${name}Section`);
    if (section.dataset.mounted) return;
    const html = await prepareModule(name);
    // Fragments are same-origin application files, without scripts or a second layout.
    const template = document.createElement("template");
    template.innerHTML = html;
    if (!template.content.querySelector(definition.ready)) {
        views.delete(name);
        throw new Error("El modulo no esta disponible. Revisa la conexion");
    }
    section.replaceChildren(template.content);
    section.dataset.mounted = "true";
    if (name === "tienda") await import("../shared/catalog/layout.js?v=3");
}

function controller(name) {
    const definition = modules[name];
    let entry = instances.get(name);
    if (!entry) {
        entry = { version: "", loadedAt: 0, controller: null, pending: null };
        instances.set(name, entry);
    }
    if (entry.pending) return entry.pending;
    const needsRefresh = entry.version !== dataVersion(definition.resources)
        || (!definition.paged && dataExpired(definition.resources)) || Date.now() - entry.loadedAt >= 30_000;
    if (entry.controller && !needsRefresh) return Promise.resolve(entry.controller);

    entry.pending = (async () => {
        const activeSession = session;
        const version = dataVersion(definition.resources);
        if (!entry.controller) {
            await mount(name, definition);
            const loaded = await import(new URL(definition.script, import.meta.url).href);
            if (session !== activeSession || auth.currentUser?.uid !== activeSession.user.uid) throw new Error("La sesion ha cambiado.");
            await loaded.initialize(activeSession);
            entry.controller = loaded;
        } else {
            await entry.controller.refresh();
        }
        entry.version = version;
        entry.loadedAt = Date.now();
        return entry.controller;
    })().finally(() => { entry.pending = null; });
    return entry.pending;
}

async function showModule() {
    if (!session) return;
    const target = resolveModule();
    if (target === "cajeros" && session.profile?.rol === "cajero") return;
    const revision = ++routeRevision;
    const group = target;
    const section = document.getElementById(`${target}Section`);
    const firstLoad = !instances.get(group)?.controller;
    skeleton.hidden = !firstLoad;
    document.body.dataset.moduleLoading = String(firstLoad);
    section.setAttribute("aria-busy", "true");
    section.inert = true;
    message(instances.get(group)?.controller ? "" : "Cargando...");
    try {
        await controller(group);
        if (revision !== routeRevision || target !== resolveModule()) return;
        section.setAttribute("aria-busy", "false");
        section.inert = false;
        message("");
        navigationReady(target);
    } catch (error) {
        console.error(error);
        if (revision === routeRevision) {
            section.setAttribute("aria-busy", "false");
            section.inert = false;
            message(error.message || "No se pudo abrir el modulo.", true);
        }
    } finally {
        if (revision === routeRevision) {
            skeleton.hidden = true;
            document.body.dataset.moduleLoading = "false";
        }
    }
}

function verifySession(user) {
    if (!user) {
        authRevision++;
        routeRevision++;
        session = null;
        document.body.dataset.panelSession = "pending";
        document.querySelectorAll(".admin-section").forEach(section => { section.inert = true; });
        setNavigationUser(null, null);
        const destination = new URL(loginDestination());
        if (deniedReason) destination.searchParams.set("reason", deniedReason);
        location.replace(destination.href);
        return;
    }
    if (session?.user.uid === user.uid) return;
    if (session) { location.reload(); return; }
    if (verifyingUid === user.uid && verification) return verification;
    const revision = ++authRevision;
    verifyingUid = user.uid;
    message("Verificando tu cuenta...");
    verification = (async () => {
        try {
            const profile = await getUserProfile(user.uid);
            if (revision !== authRevision || auth.currentUser?.uid !== user.uid) return;
            deniedReason = !profile ? "profile" : profile.activo !== true ? "inactive" : !["admin", "cajero"].includes(profile.rol) ? "role" : "";
            if (deniedReason) { await signOut(auth); return; }
            session = { user, profile };
            initializeSettings(session);
            setNavigationUser(user, profile);
            document.body.dataset.panelSession = "ready";
            await showModule();
        } catch (error) {
            if (revision === authRevision) {
                skeleton.hidden = true;
                message("No se pudo verificar la sesion. Revisa tu conexion.", true);
            }
        } finally {
            if (revision === authRevision) { verification = null; verifyingUid = ""; }
        }
    })();
    return verification;
}

document.addEventListener("sxmy:module-change", showModule);
window.addEventListener("hashchange", () => { if (!session) void prepareModule(resolveModule()).catch(() => {}); });
retry.addEventListener("click", () => session ? showModule() : verifySession(auth.currentUser));
document.getElementById("logout").addEventListener("click", async () => {
    document.dispatchEvent(new CustomEvent("sxmy:save-draft"));
    try { await signOut(auth); }
    catch { message("No se pudo cerrar la sesion. Intenta nuevamente.", true); }
});
// Prepare only public application files while Firebase restores the session.
void prepareModule(resolveModule()).catch(() => {});
onAuthStateChanged(auth, verifySession, () => {
    skeleton.hidden = true;
    message("No se pudo recuperar la sesion. Intenta nuevamente.", true);
});
