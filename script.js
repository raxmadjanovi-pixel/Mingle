
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    updateProfile,
    onAuthStateChanged,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";


// ==========================================
// FIREBASE CONFIGURATION
// ==========================================

const firebaseConfig = {
    apiKey: "AIzaSyBWfg0Qs3YrXLTdZWUB-5c_P4NgPTaXl44",
    authDomain: "mingle-5.firebaseapp.com",
    projectId: "mingle-5",
    storageBucket: "mingle-5.firebasestorage.app",
    messagingSenderId: "466995959122",
    appId: "1:466995959122:web:24210de7c7206c80ba568b",
    measurementId: "G-1J9ETMC7KL"
};


// ==========================================
// INITIALIZE FIREBASE
// ==========================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);


// ==========================================
// HTML ELEMENTS
// ==========================================

const authForm = document.getElementById("authForm");

const formTitle = document.getElementById("formTitle");
const formDescription = document.getElementById("formDescription");

const usernameGroup = document.getElementById("usernameGroup");

const mainButton = document.getElementById("mainButton");

const switchLink = document.getElementById("switchLink");
const switchDescription = document.getElementById("switchDescription");

const message = document.getElementById("message");

let isRegister = true;


// ==========================================
// SWITCH REGISTER / LOGIN
// ==========================================

switchLink.addEventListener("click", function(event) {

    event.preventDefault();

    isRegister = !isRegister;

    message.textContent = "";

    authForm.reset();

    if (isRegister) {

        formTitle.textContent = "Create an account";

        formDescription.textContent =
            "Join Mingle and start connecting.";

        usernameGroup.style.display = "block";

        switchDescription.textContent =
            "Already have an account?";

        switchLink.textContent = "Login";

        mainButton.textContent = "Create account";

    } else {

        formTitle.textContent = "Welcome back";

        formDescription.textContent =
            "Login to continue to Mingle.";

        usernameGroup.style.display = "none";

        switchDescription.textContent =
            "Don't have an account?";

        switchLink.textContent = "Register";

        mainButton.textContent = "Login";

    }

});


// ==========================================
// ERROR MESSAGES
// ==========================================

function getErrorMessage(errorCode) {

    const errors = {

        "auth/email-already-in-use":
            "This email is already registered.",

        "auth/invalid-email":
            "Please enter a valid email address.",

        "auth/weak-password":
            "Your password is too weak.",

        "auth/invalid-credential":
            "Incorrect email or password.",

        "auth/user-not-found":
            "No account found with this email.",

        "auth/wrong-password":
            "Incorrect password.",

        "auth/too-many-requests":
            "Too many attempts. Please try again later.",

        "auth/network-request-failed":
            "Network error. Check your internet connection."

    };

    return errors[errorCode] ||
        "Something went wrong. Please try again.";

}


// ==========================================
// SAVE USER DOCUMENTS
// ==========================================

async function ensureUserDocument(user) {

    const userRef = doc(db, "users", user.uid);

    const userSnap = await getDoc(userRef);

    const username = user.displayName || "Mingle User";

    if (!userSnap.exists()) {

        await setDoc(userRef, {

            uid: user.uid,
            username: username,
            email: user.email || "",
            createdAt: serverTimestamp()

        });

    }

    const publicProfileRef = doc(
        db,
        "publicProfiles",
        user.uid
    );

    const publicProfileSnap = await getDoc(publicProfileRef);

    if (!publicProfileSnap.exists()) {

        await setDoc(publicProfileRef, {

            uid: user.uid,
            username: username,
            usernameLower: username.toLowerCase(),
            createdAt: serverTimestamp()

        });

    }

}


// ==========================================
// REGISTER AND LOGIN
// ==========================================

authForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const email = document.getElementById("email").value.trim();

    const password =
        document.getElementById("password").value;

    const username =
        document.getElementById("username").value.trim();

    if (isRegister && !username) {

        message.textContent = "Please enter your username.";
        return;

    }

    if (password.length < 8) {

        message.textContent =
            "Password must contain at least 8 characters.";

        return;

    }

    mainButton.disabled = true;

    message.textContent = "";

    try {

        // EXPLICITLY SAVE LOGIN STATE IN BROWSER

        await setPersistence(
            auth,
            browserLocalPersistence
        );


        if (isRegister) {

            // CREATE ACCOUNT

            const userCredential =
                await createUserWithEmailAndPassword(
                    auth,
                    email,
                    password
                );

            // SAVE USERNAME

            await updateProfile(userCredential.user, {

                displayName: username

            });

            // SAVE USER DATA

            await ensureUserDocument(userCredential.user);

            console.log("Registration successful.");

            window.location.href = "chat.html";

        } else {

            // LOGIN

            const userCredential =
                await signInWithEmailAndPassword(
                    auth,
                    email,
                    password
                );

            console.log(
                "Login successful:",
                userCredential.user.uid
            );

            // CHECK USER DOCUMENTS

            await ensureUserDocument(userCredential.user);

            console.log("User documents checked.");

            // OPEN CHAT PAGE

            window.location.href = "chat.html";

        }

    } catch (error) {

        console.error("Firebase error:", error);

        message.textContent =
            getErrorMessage(error.code);

        mainButton.disabled = false;

    }

});


// ==========================================
// AUTHENTICATION STATUS
// ==========================================

onAuthStateChanged(auth, function(user) {

    if (user) {

        console.log("Logged in user:", user.email);

        console.log("Username:", user.displayName);

    } else {

        console.log("No user is logged in.");

    }

});
