export const auth: any = { currentUser: null };
export const getAuth = () => auth;
const listeners = new Set<(user: any) => void>();
const current = () => {
  const role = localStorage.getItem("qa-role");
  return role ? { uid: role, email: `${role}@qa.test` } : null;
};
export const browserLocalPersistence = "local",
  browserSessionPersistence = "session";
export async function setPersistence() {}
export function onAuthStateChanged(_: any, next: (user: any) => void) {
  listeners.add(next);
  setTimeout(() => {
    auth.currentUser = current();
    next(auth.currentUser);
  }, 100);
  return () => listeners.delete(next);
}
export async function signInWithEmailAndPassword(
  _: any,
  email: string,
  password: string,
) {
  if (password === "bad") throw new Error("Invalid credentials");
  localStorage.setItem(
    "qa-role",
    email.startsWith("cajero") ? "cajero" : "admin",
  );
  auth.currentUser = current();
  listeners.forEach((f) => f(auth.currentUser));
}
export async function signOut() {
  localStorage.removeItem("qa-role");
  auth.currentUser = null;
  listeners.forEach((f) => f(null));
}
export async function sendPasswordResetEmail() {}
