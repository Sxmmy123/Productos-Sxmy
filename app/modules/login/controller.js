import { auth } from "../../shared/firebase/firebase-app.js";
import {
    browserLocalPersistence,
    browserSessionPersistence,
    onAuthStateChanged,
    setPersistence,
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { setupThemeToggle } from "../../shared/theme/theme.js?v=2";
import { authenticatedDestination } from "../../core/routes.js?v=6";

setupThemeToggle();

const form = document.getElementById("loginForm");
const email = document.getElementById("email");
const password = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
const rememberSession = document.getElementById("rememberSession");
const statusBox = document.getElementById("statusBox");
const progress = document.getElementById("sessionProgress");
const progressMessage = document.getElementById("sessionMessage");
const retry = document.getElementById("sessionRetry");
const submit = form.querySelector('button[type="submit"]');
const rememberKey = "sxmy-remember-session";
let redirecting = false, submitting = false, authReady = false;

try { rememberSession.checked = localStorage.getItem(rememberKey) !== "false"; }
catch { rememberSession.checked = true; }

function state(value, message = "") {
    document.body.dataset.loginState = value;
    const waiting = value === "checking" || value === "redirecting";
    form.inert = waiting;
    form.setAttribute("aria-busy", String(waiting || value === "submitting"));
    progress.hidden = value === "ready" || value === "submitting";
    progressMessage.textContent = message;
    retry.hidden = value !== "error";
    submit.disabled = waiting || value === "submitting";
    submit.textContent = value === "submitting" ? "Ingresando..." : "Ingresar";
}

function enterSession(user) {
    authReady = true;
    if (redirecting) return;
    if (!user) { if (!submitting) state("ready"); return; }
    redirecting = true;
    state("redirecting", "Abriendo tu tienda...");
    // Only the panel validates staff access, before enabling any private actions.
    window.location.replace(authenticatedDestination());
}

const accessMessages = {
    inactive: "Este usuario esta desactivado. Contacta al administrador.",
    profile: "Tu cuenta no tiene un perfil de usuario. Contacta al administrador.",
    role: "Tu cuenta no tiene acceso al panel. Contacta al administrador."
};
const reason = new URLSearchParams(location.search).get("reason");
if (Object.hasOwn(accessMessages, reason)) {
    statusBox.textContent = accessMessages[reason];
    statusBox.className = "login-status login-status-error";
}

state("checking", "Comprobando tu sesion...");
onAuthStateChanged(auth, enterSession, () => {
    authReady = true;
    state("error", "No se pudo comprobar la sesion. Revisa tu conexion o vuelve a ingresar.");
});
retry.addEventListener("click", () => location.reload());

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!authReady || submitting || redirecting) return;
    submitting = true;
    const credentials = { email: email.value.trim(), password: password.value, remember: rememberSession.checked };
    state("submitting");
    statusBox.textContent = "";
    statusBox.className = "login-status";
    try {
        try { localStorage.setItem(rememberKey, String(credentials.remember)); } catch { /* Optional UI preference. */ }
        await setPersistence(auth, credentials.remember ? browserLocalPersistence : browserSessionPersistence);
        const credential = await signInWithEmailAndPassword(auth, credentials.email, credentials.password);
        enterSession(credential.user);
    } catch (error) {
        const messages = {
            "auth/network-request-failed": "No se pudo conectar. Revisa tu internet e intenta nuevamente.",
            "auth/too-many-requests": "Demasiados intentos. Espera un momento antes de volver a ingresar.",
            "auth/user-disabled": "Esta cuenta esta desactivada. Contacta al administrador."
        };
        statusBox.textContent = Object.hasOwn(messages, error.code) ? messages[error.code] : "No se pudo ingresar. Revisa el correo y la contrasena.";
        statusBox.className = "login-status login-status-error";
    } finally {
        submitting = false;
        if (!redirecting) state("ready");
    }
});

togglePassword.addEventListener("click", () => {
    const visible = password.type === "text";
    password.type = visible ? "password" : "text";
    togglePassword.classList.toggle("is-visible", !visible);
    togglePassword.setAttribute("aria-label", visible ? "Mostrar contraseña" : "Ocultar contraseña");
    togglePassword.title = visible ? "Mostrar contraseña" : "Ocultar contraseña";
    password.focus();
});
