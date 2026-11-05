export function observeCatalogSession({ auth, subscribe, getProfile, onState, openStore }) {
    let revision = 0, stopped = false;
    let unsubscribe = () => {};
    async function check(user) {
        const current = ++revision;
        if (stopped) return;
        if (!user) { onState({ status: "public" }); return; }
        onState({ status: "pending", message: "Recuperando tu sesion..." });
        try {
            const profile = await getProfile(user.uid);
            if (stopped || current !== revision || auth.currentUser?.uid !== user.uid) return;
            if (!profile || !["admin", "cajero"].includes(profile.rol) || profile.activo !== true) {
                onState({ status: "public" });
                return;
            }
            onState({ status: "redirecting", message: "Abriendo tu tienda..." });
            openStore();
        } catch {
            if (!stopped && current === revision) onState({ status: "error", message: "No se pudo recuperar tu sesion. Revisa la conexion e intenta nuevamente." });
        }
    }
    function listen() {
        if (stopped) return;
        revision++;
        unsubscribe();
        onState({ status: "pending", message: "Recuperando tu sesion..." });
        // The observer waits for Firebase persistence; currentUser may still be null on startup.
        unsubscribe = subscribe(auth, check, () => {
            revision++;
            if (!stopped) onState({ status: "error", message: "No se pudo comprobar la sesion. Intenta nuevamente." });
        });
    }
    listen();
    return {
        retry: listen,
        stop() { stopped = true; revision++; unsubscribe(); }
    };
}
