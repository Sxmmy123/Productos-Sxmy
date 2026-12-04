import { initializeApp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";

export const firebaseConfig = {
    apiKey: "AIzaSyCp4_zEU9V1JYDDLcIXDqLNTALNUxTXE0M",
    authDomain: "sxmy-bd.firebaseapp.com",
    projectId: "sxmy-bd",
    storageBucket: "sxmy-bd.firebasestorage.app",
    messagingSenderId: "882955106120",
    appId: "1:882955106120:web:977204fe757861e229a57d"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
