import { app } from "./firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

export { app, auth, firebaseConfig } from "./firebase-app.js";
export const db = getFirestore(app);
