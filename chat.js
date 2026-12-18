
// ==========================================
// 1. FIREBASE IMPORTS
// ==========================================

import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    signOut,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    query,
    orderBy,
    startAt,
    endAt,
    getDocs,
    limit,
    doc,
    getDoc,
    setDoc,
    serverTimestamp,
    addDoc,
    onSnapshot,
    where
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import {
    getDatabase,
    ref,
    set,
    onValue,
    onDisconnect,
    serverTimestamp as rtdbServerTimestamp,
    update,
    push,
    onChildAdded,
    remove,
    get
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

// FIREBASE CLOUD MESSAGING IMPORTS
import {
    getMessaging,
    getToken,
    onMessage,
    isSupported
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";


// ==========================================
// 2. FIREBASE CONFIGURATION
// ==========================================

const firebaseConfig = {
    apiKey: "AIzaSyBWfg0QsYrXLTdZWUB-5c_P4NgPTaXl44",
    authDomain: "mingle-5.firebaseapp.com",
    projectId: "mingle-5",
    storageBucket: "mingle-5.firebasestorage.app",
    messagingSenderId: "466995959122",
    appId: "1:466995959122:web:24210de7c7206c80ba568b",
    measurementId: "G-1J9ETMC7KL"
};


// ==========================================
// 3. PUSH NOTIFICATION CONFIGURATION
// ==========================================

// Cloudflare Worker URL
const MINGLE_WORKER_URL =
    "https://aged-bush-26b8.raxmadjanovi.workers.dev";

// Firebase Web Push VAPID Public Key
const MINGLE_VAPID_KEY =
    "BLJ-Bh4hlrFqSwB4WW1T0Y-dgBzW-siLVZT5kTyhta0hPJeOK_bY2GxX1yKXhAqjRAONFn23Mink3ZB2M5OY5QA";

// Mingle website URL
const MINGLE_APP_URL =
    "https://raxmadjanovi-pixel.github.io/Mingle/chat.html";


// ==========================================
// 4. INITIALIZE FIREBASE
// ==========================================

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);

const db = getFirestore(app);

const rtdb = getDatabase(
    app,
    "https://mingle-5-default-rtdb.asia-southeast1.firebasedatabase.app"
);


// ==========================================
// 5. FIREBASE MESSAGING INITIALIZATION
// ==========================================

let messaging = null;

let messagingSupported = false;


// ==========================================
// 6. HTML ELEMENTS
// ==========================================

const userName = document.getElementById("userName");
const userEmail = document.getElementById("userEmail");
const userAvatar = document.getElementById("userAvatar");
const logoutButton = document.getElementById("logoutButton");

const chatUserName = document.getElementById("chatUserName");
const chatUserStatus = document.getElementById("chatUserStatus");
const chatUserAvatar = document.getElementById("chatUserAvatar");

const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");

const userSearchInput = document.getElementById("userSearchInput");
const searchResults = document.getElementById("searchResults");

const messageForm = document.getElementById("messageForm");
const messagesContainer = document.getElementById("messagesContainer");
const chatList = document.getElementById("chatList");

const chatContainer =
    document.querySelector(".chat-container");


// ==========================================
// 7. GENERAL VARIABLES
// ==========================================

let currentUser = null;

let currentConversationId = null;
let currentChatUserId = null;

let unsubscribeMessages = null;
let unsubscribeChatList = null;
let unsubscribeConnection = null;
let unsubscribeCurrentStatus = null;

let searchRequestNumber = 0;
let chatListRequestNumber = 0;

const chatStatusListeners = new Map();


// ==========================================
// 8. PUSH NOTIFICATION VARIABLES
// ==========================================

let pushInitializationPromise = null;

let notificationPermissionGranted = false;

let fcmToken = null;

let notificationButton = null;


// ==========================================
// 9. CLOUDFLARE WORKER REQUEST FUNCTION
// ==========================================

async function callMingleWorker(endpoint, payload = {}) {

    try {

        if (!currentUser) {
            throw new Error("User is not authenticated.");
        }

        const idToken = await currentUser.getIdToken();

        const response = await fetch(
            `${MINGLE_WORKER_URL}/${endpoint}`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${idToken}`
                },

                body: JSON.stringify(payload)
            }
        );

        const responseData = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                responseData.error ||
                `Worker request failed: ${response.status}`
            );
        }

        return responseData;

    } catch (error) {

        console.warn(
            `Mingle Worker error (${endpoint}):`,
            error
        );

        return null;
    }
}


// ==========================================
// MINGLE PUSH NOTIFICATIONS
// ==========================================

let mingleServiceWorkerRegistration = null;


// 1. REGISTER SERVICE WORKER
async function registerMingleServiceWorker() {
    try {
        if (!("serviceWorker" in navigator)) {
            console.warn("Service Worker is not supported.");
            return null;
        }

        mingleServiceWorkerRegistration =
            await navigator.serviceWorker.register(
                "/Mingle/firebase-messaging-sw.js",
                {
                    scope: "/Mingle/"
                }
            );

        console.log("Mingle Service Worker registered.");

        return mingleServiceWorkerRegistration;

    } catch (error) {
        console.error("Service Worker registration failed:", error);
        return null;
    }
}


// 2. INITIALIZE FIREBASE MESSAGING
async function initializeMingleMessaging() {
    try {
        if (!("Notification" in window)) {
            console.warn("Notifications are not supported.");
            return false;
        }

        messagingSupported = await isSupported();

        if (!messagingSupported) {
            console.warn("Firebase Messaging is not supported.");
            return false;
        }

        messaging = getMessaging(app);

        await registerMingleServiceWorker();

        // FOREGROUND MESSAGE LISTENER
        onMessage(messaging, async (payload) => {
            console.log("Foreground notification:", payload);

            const data = payload.data || {};

            const title = data.title || "Mingle";

            const options = {
                body: data.body || "You have a new notification.",
                icon: "/Mingle/favicon.ico",
                data: {
                    url: data.url || MINGLE_APP_URL
                }
            };

            if (
                Notification.permission === "granted" &&
                mingleServiceWorkerRegistration
            ) {
                await mingleServiceWorkerRegistration.showNotification(
                    title,
                    options
                );
            }
        });

        console.log("Mingle Messaging initialized.");

        return true;

    } catch (error) {
        console.error("Messaging initialization failed:", error);
        return false;
    }
}


// 3. ENABLE PUSH NOTIFICATIONS

async function enableMingleNotifications() {
    try {
        if (!currentUser) {
            alert("Please log in to Mingle first.");
            return;
        }

        if (!("Notification" in window)) {
            alert("Your browser does not support notifications.");
            return;
        }

        // REQUEST PERMISSION DIRECTLY AFTER BUTTON CLICK
        const permission = await Notification.requestPermission();

        if (permission !== "granted") {
            alert("Notification permission was not granted.");
            return;
        }

        notificationPermissionGranted = true;

        const initialized = await initializeMingleMessaging();

        if (!initialized) {
            alert("Firebase Messaging could not be initialized.");
            return;
        }

        const token = await getToken(messaging, {
            vapidKey: MINGLE_VAPID_KEY,
            serviceWorkerRegistration: mingleServiceWorkerRegistration
        });

        if (!token) {
            alert("Could not generate notification token.");
            return;
        }

        fcmToken = token;

        const result = await callMingleWorker("register-token", {
            token: fcmToken
        });

        if (result) {
            const buttonText = document.getElementById(
                "notificationButtonText"
            );

            if (buttonText) {
                buttonText.textContent = "Notifications Enabled";
            }

            alert("Mingle notifications enabled successfully!");
        } else {
            alert("Could not register your notification token.");
        }

    } catch (error) {
        console.error("Enabling notifications failed:", error);
        alert("Something went wrong. Check the browser console.");
    }
}



// 4. CHECK EXISTING NOTIFICATION PERMISSION
async function checkMingleNotifications() {
    try {
        if (
            !("Notification" in window) ||
            Notification.permission !== "granted"
        ) {
            return;
        }

        notificationPermissionGranted = true;

        const initialized = await initializeMingleMessaging();

        if (!initialized) return;

        const token = await getToken(messaging, {
            vapidKey: MINGLE_VAPID_KEY,
            serviceWorkerRegistration: mingleServiceWorkerRegistration
        });

        if (token) {
            fcmToken = token;

            await callMingleWorker("register-token", {
                token: fcmToken
            });

            console.log("Existing notification token registered.");
        }

    } catch (error) {
        console.error("Notification check failed:", error);
    }
}


// ==========================================
// 10. CALL VARIABLES
// ==========================================

let activeCall = null;
let incomingCallId = null;

let unsubscribeIncomingCalls = null;
let unsubscribeCallState = null;
let unsubscribeRemoteCandidates = null;

let localMediaStream = null;
let remoteMediaStream = null;

let peerConnection = null;

let callUi = null;
let callButtons = null;
let incomingCallPanel = null;

let callTimerInterval = null;
let callStartedAt = null;
let callTimerElement = null;

let currentCameraFacingMode = "user";
let cameraSwitchButton = null;
let microphoneButton = null;
let cameraButton = null;

const rtcConfiguration = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
    ]
};

// ==========================================
// 7. MOBILE CHAT NAVIGATION
// ==========================================/

function setupMobileNavigation() {

    if (!chatContainer) return;

    if (!document.getElementById("mingleMobileNavigationStyles")) {

        const style = document.createElement("style");

        style.id = "mingleMobileNavigationStyles";

        style.textContent = `
            #mingleMobileBackButton {
                display: none;
                border: 0;
                background: transparent;
                color: inherit;
                font-size: 25px;
                cursor: pointer;
                padding: 8px 12px 8px 0;
                line-height: 1;
                flex-shrink: 0;
            }

            @media (max-width: 700px) {

                .chat-container {
                    min-height: 100vh;
                    min-height: 100dvh;
                }

                .chat-container:not(.mobile-chat-open) .conversation {
                    display: none !important;
                }

                .chat-container:not(.mobile-chat-open) .sidebar {
                    display: flex !important;
                    width: 100% !important;
                    max-width: none !important;
                    min-height: 100vh;
                    min-height: 100dvh;
                }

                .chat-container.mobile-chat-open .sidebar {
                    display: none !important;
                }

                .chat-container.mobile-chat-open .conversation {
                    display: flex !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    height: 100vh !important;
                    height: 100dvh !important;
                    min-height: 100vh !important;
                    min-height: 100dvh !important;
                }

                #mingleMobileBackButton {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }

                .chat-container.mobile-chat-open .chat-header {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }

                .chat-container.mobile-chat-open .messages-container {
                    flex: 1;
                    min-height: 0;
                    overflow-y: auto;
                }

                .chat-container.mobile-chat-open .message-form {
                    flex-shrink: 0;
                }

                #mingleCallButtons {
                    gap: 5px !important;
                }

                #mingleCallButtons button {
                    padding: 8px 9px !important;
                    font-size: 12px !important;
                }

                #mingleCallPanel {
                    padding: 12px !important;
                    overflow-y: auto;
                }

                #mingleCallVideoWrap {
                    width: 100%;
                    flex-direction: column;
                }

                #mingleRemoteVideo {
                    width: 100% !important;
                    max-height: 48vh !important;
                }

                #mingleLocalVideo {
                    width: 34% !important;
                    max-height: 18vh !important;
                }

                #mingleCallControls {
                    gap: 7px !important;
                }

                #mingleCallControls button {
                    padding: 9px 10px !important;
                    font-size: 12px !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    const header =
        document.querySelector(".chat-header") ||
        document.querySelector(".conversation-header");

    if (!header) return;

    let backButton =
        document.getElementById("mingleMobileBackButton");

    if (!backButton) {

        backButton = document.createElement("button");

        backButton.id = "mingleMobileBackButton";
        backButton.type = "button";
        backButton.textContent = "←";

        backButton.setAttribute(
            "aria-label",
            "Back to chats"
        );

        backButton.title = "Back to chats";

        backButton.addEventListener(
            "click",
            showMobileChatList
        );

        header.insertBefore(
            backButton,
            header.firstChild
        );
    }
}


function showMobileConversation() {

    if (!chatContainer) return;

    if (window.matchMedia("(max-width: 700px)").matches) {

        chatContainer.classList.add("mobile-chat-open");
    }
}


function showMobileChatList() {

    if (!chatContainer) return;

    chatContainer.classList.remove("mobile-chat-open");
}


// ==========================================
// 8. RINGTONE SYSTEM
// ==========================================

let ringtoneAudioContext = null;
let ringtoneTimer = null;
let ringtoneUnlocked = false;

function unlockRingtoneAudio() {

    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    try {

        if (!ringtoneAudioContext) {

            ringtoneAudioContext =
                new AudioContextClass();
        }

        ringtoneAudioContext.resume().then(() => {

            ringtoneUnlocked = true;

            if (incomingCallId && !activeCall) {
                startRingtone();
            }

        }).catch(error => {

            console.warn(
                "MINGLE: Audio unlock failed:",
                error
            );
        });

    } catch (error) {

        console.error(
            "MINGLE: Audio initialization error:",
            error
        );
    }
}

document.addEventListener("click", unlockRingtoneAudio);
document.addEventListener("keydown", unlockRingtoneAudio);


function playRingtoneTone(
    frequency,
    startTime,
    duration
) {

    if (
        !ringtoneAudioContext ||
        ringtoneAudioContext.state !== "running"
    ) return;

    const oscillator =
        ringtoneAudioContext.createOscillator();

    const gain =
        ringtoneAudioContext.createGain();

    oscillator.type = "sine";

    oscillator.frequency.setValueAtTime(
        frequency,
        startTime
    );

    gain.gain.setValueAtTime(
        0.0001,
        startTime
    );

    gain.gain.exponentialRampToValueAtTime(
        0.12,
        startTime + 0.04
    );

    gain.gain.setValueAtTime(
        0.12,
        startTime + duration - 0.05
    );

    gain.gain.exponentialRampToValueAtTime(
        0.0001,
        startTime + duration
    );

    oscillator.connect(gain);
    gain.connect(ringtoneAudioContext.destination);

    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.02);
}


function playRingtoneSequence() {

    if (
        !ringtoneAudioContext ||
        ringtoneAudioContext.state !== "running"
    ) return;

    const now = ringtoneAudioContext.currentTime;

    playRingtoneTone(660, now, 0.25);
    playRingtoneTone(880, now + 0.3, 0.3);
}


function startRingtone() {

    if (
        ringtoneTimer ||
        !ringtoneUnlocked ||
        !ringtoneAudioContext ||
        ringtoneAudioContext.state !== "running" ||
        !incomingCallId ||
        activeCall
    ) return;

    playRingtoneSequence();

    ringtoneTimer = setInterval(() => {

        if (!incomingCallId || activeCall) {

            stopRingtone();
            return;
        }

        if (ringtoneAudioContext.state === "running") {
            playRingtoneSequence();
        }

    }, 1800);
}


function stopRingtone() {

    if (ringtoneTimer) {

        clearInterval(ringtoneTimer);
        ringtoneTimer = null;
    }
}


// ==========================================
// 9. AUTHENTICATION CHECK
// ==========================================

console.log("MINGLE: Chat.js loaded.");

setupMobileNavigation();

async function initializeAuthentication() {

    try {

        // Make sure the browser keeps the login session.

        await setPersistence(
            auth,
            browserLocalPersistence
        );

        console.log(
            "MINGLE: Local authentication persistence enabled."
        );

        onAuthStateChanged(auth, async function(user) {

            if (user) {

                currentUser = user;

                const username =
                    user.displayName || "Mingle User";

                userName.textContent = username;

                userEmail.textContent =
                    user.email || "";

                userAvatar.textContent =
                    username.charAt(0).toUpperCase();

                setupPresence(user.uid);

                listenForChatList(user.uid);

                createCallInterface();

                listenForIncomingCalls();

             // INITIALIZE MINGLE PUSH NOTIFICATIONS
             
             await checkMingleNotifications();

             setupMingleNotificationButton();

                console.log(
                    "MINGLE: Existing session restored:",
                    user.email
                );

            } else {

                currentUser = null;

                console.log(
                    "MINGLE: No active login session."
                );

                if (unsubscribeIncomingCalls) {

                    unsubscribeIncomingCalls();
                    unsubscribeIncomingCalls = null;
                }

                stopRingtone();
                stopCallTimer();

                endCall(false);

                window.location.replace("index.html");
            }

        });

    } catch (error) {

        console.error(
            "MINGLE: Authentication initialization error:",
            error
        );

        alert(
            "Could not restore your login session. Please refresh the page."
        );
    }
}

initializeAuthentication();


// ==========================================
// NOTIFICATION BUTTON SETUP
// ==========================================

function setupMingleNotificationButton() {
    const button = document.getElementById(
        "enableNotificationsButton"
    );

    const buttonText = document.getElementById(
        "notificationButtonText"
    );

    if (!button || button.dataset.listenerAttached === "true") {
        return;
    }

    button.dataset.listenerAttached = "true";

    button.addEventListener("click", enableMingleNotifications);

    if (
        "Notification" in window &&
        Notification.permission === "granted"
    ) {
        if (buttonText) {
            buttonText.textContent = "Notifications Enabled";
        }
    }
}


// ==========================================
// 10. ONLINE / OFFLINE PRESENCE
// ==========================================

function setupPresence(uid) {

    if (unsubscribeConnection) {

        unsubscribeConnection();
        unsubscribeConnection = null;
    }

    const connectedRef = ref(
        rtdb,
        ".info/connected"
    );

    unsubscribeConnection = onValue(
        connectedRef,

        async function(snapshot) {

            if (snapshot.val() !== true) return;

            const statusRef = ref(
                rtdb,
                "status/" + uid
            );

            try {

                await onDisconnect(statusRef).set({

                    state: "offline",

                    lastChanged: rtdbServerTimestamp()

                });

                await set(statusRef, {

                    state: "online",

                    lastChanged: rtdbServerTimestamp()

                });

            } catch (error) {

                console.error(
                    "Presence setup error:",
                    error
                );
            }
        },

        function(error) {

            console.error(
                "Connection listener error:",
                error
            );
        }
    );
}


// ==========================================
// 11. LOGOUT
// ==========================================

logoutButton.addEventListener(
    "click",
    async function() {

        logoutButton.disabled = true;

        try {

            if (unsubscribeMessages) unsubscribeMessages();

            if (unsubscribeChatList) unsubscribeChatList();

            if (unsubscribeConnection) unsubscribeConnection();

            if (unsubscribeCurrentStatus) unsubscribeCurrentStatus();

            if (unsubscribeIncomingCalls) unsubscribeIncomingCalls();

            unsubscribeMessages = null;
            unsubscribeChatList = null;
            unsubscribeConnection = null;
            unsubscribeCurrentStatus = null;
            unsubscribeIncomingCalls = null;

            clearChatStatusListeners();

            stopRingtone();
            stopCallTimer();

            await endCall(true);

            if (currentUser) {

                await set(
                    ref(
                        rtdb,
                        "status/" + currentUser.uid
                    ),
                    {
                        state: "offline",
                        lastChanged: rtdbServerTimestamp()
                    }
                );
            }

            await signOut(auth);

            window.location.replace("index.html");

        } catch (error) {

            console.error(
                "Logout error:",
                error
            );

            alert(
                "Could not log out. Please try again."
            );

            logoutButton.disabled = false;
        }
    }
);


// ==========================================
// 12. USER SEARCH
// ==========================================

userSearchInput.addEventListener(
    "input",
    async () => {

        const searchText =
            userSearchInput.value.trim().toLowerCase();

        const currentRequest =
            ++searchRequestNumber;

        searchResults.innerHTML = "";

        if (!searchText) return;

        try {

            const usersQuery = query(
                collection(db, "publicProfiles"),
                orderBy("usernameLower"),
                startAt(searchText),
                endAt(searchText + "\uf8ff"),
                limit(10)
            );

            const querySnapshot =
                await getDocs(usersQuery);

            if (
                currentRequest !== searchRequestNumber
            ) return;

            if (querySnapshot.empty) {

                searchResults.textContent =
                    "No users found.";

                return;
            }

            querySnapshot.forEach((userDoc) => {

                const user = userDoc.data();

                const result =
                    document.createElement("div");

                result.className = "search-result";

                const username =
                    document.createElement("strong");

                username.textContent =
                    user.username || "Mingle User";

                const description =
                    document.createElement("small");

                description.textContent = "Mingle user";

                result.append(
                    username,
                    description
                );

                result.addEventListener(
                    "click",
                    () => {

                        openPrivateChat({
                            ...user,
                            uid: userDoc.id
                        });
                    }
                );

                searchResults.appendChild(result);
            });

        } catch (error) {

            console.error(
                "User search error:",
                error
            );

            searchResults.textContent =
                "Search failed. Please try again.";
        }
    }
);


// ==========================================
// 13. OPEN PRIVATE CHAT
// ==========================================

async function openPrivateChat(selectedUser) {

    if (!currentUser) {

        alert("Please log in first.");
        return;
    }

    if (selectedUser.uid === currentUser.uid) {

        alert("You cannot chat with yourself.");
        return;
    }

    try {

        const participants = [
            currentUser.uid,
            selectedUser.uid
        ].sort();

        const conversationId =
            participants.join("_");

        const conversationRef = doc(
            db,
            "conversations",
            conversationId
        );

        await setDoc(
            conversationRef,
            {
                participants,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            },
            { merge: true }
        );

        currentConversationId = conversationId;

        currentChatUserId = selectedUser.uid;

        const username =
            selectedUser.username || "Mingle User";

        chatUserName.textContent = username;

        chatUserAvatar.textContent =
            username.charAt(0).toUpperCase();

        chatUserStatus.textContent =
            "Checking status...";

        listenForMessages(conversationId);

        listenForCurrentChatStatus(
            selectedUser.uid
        );

        const welcomeContent =
            document.getElementById("welcomeContent");

        if (welcomeContent) {
            welcomeContent.remove();
        }

        messageInput.disabled = false;
        sendButton.disabled = false;

        searchResults.innerHTML = "";

        userSearchInput.value = "";

        document.querySelectorAll(
            ".chat-list-item"
        ).forEach(item => {

            item.classList.remove("active");

            if (
                item.dataset.conversationId ===
                conversationId
            ) {

                item.classList.add("active");
            }
        });

        showMobileConversation();

        console.log(
            "Private chat opened:",
            conversationId
        );

    } catch (error) {

        console.error(
            "Private chat error:",
            error
        );

        alert(
            "Could not open conversation. Check Console."
        );
    }
}


// ==========================================
// 14. CURRENT CHAT USER STATUS
// ==========================================

function listenForCurrentChatStatus(uid) {

    if (unsubscribeCurrentStatus) {

        unsubscribeCurrentStatus();
        unsubscribeCurrentStatus = null;
    }

    chatUserStatus.textContent =
        "Checking status...";

    const statusRef = ref(
        rtdb,
        "status/" + uid
    );

    unsubscribeCurrentStatus = onValue(
        statusRef,

        function(snapshot) {

            const status = snapshot.val();

            chatUserStatus.textContent =
                status && status.state === "online"
                    ? "Online"
                    : "Offline";
        },

        function(error) {

            console.error(
                "User status error:",
                error
            );

            chatUserStatus.textContent =
                "Status unavailable";
        }
    );
}


// ==========================================
// 15. CLEAR STATUS LISTENERS
// ==========================================

function clearChatStatusListeners() {

    chatStatusListeners.forEach(
        unsubscribe => {
            unsubscribe();
        }
    );

    chatStatusListeners.clear();
}


// ==========================================
// 16. CALL HISTORY FORMATTING
// ==========================================

function formatCallDuration(totalSeconds) {

    const seconds = Math.max(
        0,
        Math.floor(Number(totalSeconds) || 0)
    );

    const hours = Math.floor(seconds / 3600);

    const minutes = Math.floor(
        (seconds % 3600) / 60
    );

    const remainingSeconds = seconds % 60;

    if (hours > 0) {

        return [
            String(hours).padStart(2, "0"),
            String(minutes).padStart(2, "0"),
            String(remainingSeconds).padStart(2, "0")
        ].join(":");
    }

    return [
        String(minutes).padStart(2, "0"),
        String(remainingSeconds).padStart(2, "0")
    ].join(":");
}


function formatMessageTime(timestamp) {

    if (!timestamp || !timestamp.toDate) {
        return "Sending...";
    }

    return timestamp.toDate().toLocaleTimeString(
        "uz-UZ",
        {
            hour: "2-digit",
            minute: "2-digit"
        }
    );
}


function getCallHistoryTitle(message) {

    const callType =
        message.callType === "video"
            ? "Video call"
            : "Audio call";

    switch (message.callStatus) {

        case "canceled":
            return "Canceled call";

        case "declined":
            return "Declined call";

        case "missed":
            return "Missed call";

        case "completed":
        default:
            return callType;
    }
}


function getCallHistoryIcon(message) {

    if (
        message.callStatus === "canceled" ||
        message.callStatus === "declined" ||
        message.callStatus === "missed"
    ) {

        return "📞";
    }

    return message.callType === "video"
        ? "📹"
        : "📞";
}


function getLastMessagePreview(message, userId) {

    if (message.type === "call") {

        const title =
            getCallHistoryTitle(message);

        if (message.callStatus === "completed") {

            return title + " · " +
                formatCallDuration(
                    message.durationSeconds || 0
                );
        }

        return title;
    }

    const text = message.text || "";

    return message.senderId === userId
        ? "You: " + text
        : text;
}


// ==========================================
// 17. RECENT CHATS
// ==========================================

function listenForChatList(userId) {

    if (unsubscribeChatList) {
        unsubscribeChatList();
    }

    const conversationsQuery = query(
        collection(db, "conversations"),
        where(
            "participants",
            "array-contains",
            userId
        )
    );

    unsubscribeChatList = onSnapshot(
        conversationsQuery,

        async function(snapshot) {

            const requestNumber =
                ++chatListRequestNumber;

            try {

                if (snapshot.empty) {

                    clearChatStatusListeners();

                    chatList.innerHTML = `
                        <div class="chat-list-empty">
                            No conversations yet.
                        </div>
                    `;

                    return;
                }

                const chatItems = await Promise.all(
                    snapshot.docs.map(
                        async (conversationDoc) => {

                            const conversation =
                                conversationDoc.data();

                            const otherUid =
                                conversation.participants.find(
                                    uid => uid !== userId
                                );

                            if (!otherUid) return null;

                            const profileRef = doc(
                                db,
                                "publicProfiles",
                                otherUid
                            );

                            const profileSnapshot =
                                await getDoc(profileRef);

                            if (!profileSnapshot.exists()) {
                                return null;
                            }

                            const profile =
                                profileSnapshot.data();

                            const username =
                                profile.username || "Mingle User";

                            const messagesRef = collection(
                                db,
                                "conversations",
                                conversationDoc.id,
                                "messages"
                            );

                            const lastMessageQuery = query(
                                messagesRef,
                                orderBy("createdAt", "desc"),
                                limit(1)
                            );

                            const lastMessageSnapshot =
                                await getDocs(lastMessageQuery);

                            let lastMessageText =
                                "Start a conversation";

                            let lastMessageTime = "";

                            let lastActivityDate = null;

                            if (!lastMessageSnapshot.empty) {

                                const lastMessage =
                                    lastMessageSnapshot.docs[0].data();

                                lastMessageText =
                                    getLastMessagePreview(
                                        lastMessage,
                                        userId
                                    );

                                if (
                                    lastMessage.createdAt &&
                                    lastMessage.createdAt.toDate
                                ) {

                                    lastActivityDate =
                                        lastMessage.createdAt.toDate();

                                    lastMessageTime =
                                        lastActivityDate.toLocaleTimeString(
                                            "uz-UZ",
                                            {
                                                hour: "2-digit",
                                                minute: "2-digit"
                                            }
                                        );
                                }

                            } else if (
                                conversation.updatedAt &&
                                conversation.updatedAt.toDate
                            ) {

                                lastActivityDate =
                                    conversation.updatedAt.toDate();

                                lastMessageTime =
                                    lastActivityDate.toLocaleTimeString(
                                        "uz-UZ",
                                        {
                                            hour: "2-digit",
                                            minute: "2-digit"
                                        }
                                    );
                            }

                            return {
                                conversationId:
                                    conversationDoc.id,

                                uid: otherUid,

                                username,

                                lastMessage:
                                    lastMessageText,

                                time:
                                    lastMessageTime,

                                activityDate:
                                    lastActivityDate
                            };
                        }
                    )
                );

                if (
                    requestNumber !== chatListRequestNumber
                ) return;

                chatItems.sort((a, b) => {

                    if (!a) return 1;
                    if (!b) return -1;

                    const dateA = a.activityDate
                        ? a.activityDate.getTime()
                        : 0;

                    const dateB = b.activityDate
                        ? b.activityDate.getTime()
                        : 0;

                    return dateB - dateA;
                });

                clearChatStatusListeners();

                chatList.innerHTML = "";

                chatItems.forEach(item => {

                    if (!item) return;

                    const chatItem =
                        document.createElement("div");

                    chatItem.className =
                        "chat-list-item";

                    chatItem.dataset.conversationId =
                        item.conversationId;

                    if (
                        item.conversationId ===
                        currentConversationId
                    ) {

                        chatItem.classList.add("active");
                    }

                    const avatar =
                        document.createElement("div");

                    avatar.className =
                        "chat-list-avatar";

                    avatar.textContent =
                        item.username.charAt(0).toUpperCase();

                    const statusDot =
                        document.createElement("span");

                    statusDot.className =
                        "status-dot offline";

                    avatar.appendChild(statusDot);

                    const info =
                        document.createElement("div");

                    info.className =
                        "chat-list-info";

                    const name =
                        document.createElement("h4");

                    name.textContent =
                        item.username;

                    const lastMessage =
                        document.createElement("p");

                    lastMessage.textContent =
                        item.lastMessage;

                    const time =
                        document.createElement("small");

                    time.textContent =
                        item.time;

                    info.append(
                        name,
                        lastMessage,
                        time
                    );

                    chatItem.append(
                        avatar,
                        info
                    );

                    const statusRef = ref(
                        rtdb,
                        "status/" + item.uid
                    );

                    const unsubscribeStatus = onValue(
                        statusRef,

                        function(statusSnapshot) {

                            const status =
                                statusSnapshot.val();

                            statusDot.className =
                                status &&
                                status.state === "online"
                                    ? "status-dot online"
                                    : "status-dot offline";
                        },

                        function(error) {

                            console.error(
                                "Chat list status error:",
                                error
                            );
                        }
                    );

                    chatStatusListeners.set(
                        item.uid,
                        unsubscribeStatus
                    );

                    chatItem.addEventListener(
                        "click",
                        () => {

                            openPrivateChat({
                                uid: item.uid,
                                username: item.username
                            });
                        }
                    );

                    chatList.appendChild(chatItem);
                });

                if (chatList.children.length === 0) {

                    chatList.innerHTML = `
                        <div class="chat-list-empty">
                            No conversations yet.
                        </div>
                    `;
                }

            } catch (error) {

                console.error(
                    "Chat list loading error:",
                    error
                );

                if (
                    requestNumber === chatListRequestNumber
                ) {

                    chatList.innerHTML = `
                        <div class="chat-list-empty">
                            Could not load conversations.
                        </div>
                    `;
                }
            }
        },

        function(error) {

            console.error(
                "Chat list listener error:",
                error
            );
        }
    );
}


// ==========================================
// 18. SEND MESSAGE
// ==========================================

messageForm.addEventListener(
    "submit",
    async function(event) {

        event.preventDefault();

        const messageText =
            messageInput.value.trim();

        if (
            !messageText ||
            !currentUser ||
            !currentConversationId
        ) {
            return;
        }

        try {

            const messagesRef = collection(
                db,
                "conversations",
                currentConversationId,
                "messages"
            );

            await addDoc(
                messagesRef,
                {
                    text: messageText,

                    senderId: currentUser.uid,

                    senderName:
                        currentUser.displayName || "Mingle User",

                    createdAt: serverTimestamp()
                }
            );

            const conversationRef = doc(
                db,
                "conversations",
                currentConversationId
            );

            await setDoc(
                conversationRef,
                {
                    updatedAt: serverTimestamp()
                },
                { merge: true }
            );

            messageInput.value = "";

        } catch (error) {

            console.error(
                "Message sending error:",
                error
            );

            alert(
                "Message could not be sent. Please try again."
            );
        }
    }
);


// ==========================================
// 19. REAL-TIME MESSAGE LISTENER
// ==========================================

function listenForMessages(conversationId) {

    if (unsubscribeMessages) {

        unsubscribeMessages();
        unsubscribeMessages = null;
    }

    const messagesRef = collection(
        db,
        "conversations",
        conversationId,
        "messages"
    );

    const messagesQuery = query(
        messagesRef,
        orderBy("createdAt", "asc")
    );

    unsubscribeMessages = onSnapshot(
        messagesQuery,

        function(snapshot) {

            messagesContainer.innerHTML = "";

            snapshot.forEach(function(documentSnapshot) {

                const message =
                    documentSnapshot.data();

                const messageElement =
                    document.createElement("div");

                const isMyMessage =
                    message.senderId === currentUser.uid;


                // CALL HISTORY ITEM

                if (message.type === "call") {

                    messageElement.className =
                        "message call-history-message";

                    messageElement.style.cssText = `
                        max-width:280px;
                        margin:10px auto;
                        padding:13px 17px;
                        border-radius:14px;
                        background:rgba(100,116,139,.15);
                        text-align:center;
                        border:1px solid rgba(148,163,184,.15);
                    `;

                    const icon =
                        document.createElement("div");

                    icon.textContent =
                        getCallHistoryIcon(message);

                    icon.style.fontSize = "25px";

                    const title =
                        document.createElement("div");

                    title.textContent =
                        getCallHistoryTitle(message);

                    title.style.cssText = `
                        font-weight:600;
                        margin-top:6px;
                    `;

                    const direction =
                        document.createElement("div");

                    direction.textContent =
                        message.callerId === currentUser.uid
                            ? "Outgoing call"
                            : "Incoming call";

                    direction.style.cssText = `
                        font-size:12px;
                        opacity:.7;
                        margin-top:4px;
                    `;

                    const duration =
                        document.createElement("div");

                    if (
                        message.callStatus === "completed"
                    ) {

                        duration.textContent =
                            "Duration: " +
                            formatCallDuration(
                                message.durationSeconds || 0
                            );

                    } else {

                        duration.textContent =
                            message.callStatus === "declined"
                                ? "The call was declined"
                                : message.callStatus === "missed"
                                    ? "You missed this call"
                                    : "The call was canceled";
                    }

                    duration.style.cssText = `
                        font-size:13px;
                        margin-top:6px;
                    `;

                    const time =
                        document.createElement("div");

                    time.textContent =
                        formatMessageTime(message.createdAt);

                    time.style.cssText = `
                        font-size:11px;
                        opacity:.7;
                        margin-top:6px;
                    `;

                    messageElement.append(
                        icon,
                        title,
                        direction,
                        duration,
                        time
                    );

                    messagesContainer.appendChild(
                        messageElement
                    );

                    return;
                }


                // NORMAL TEXT MESSAGE

                messageElement.className =
                    isMyMessage
                        ? "message my-message"
                        : "message other-message";

                const senderElement =
                    document.createElement("div");

                senderElement.className =
                    "message-sender";

                senderElement.textContent =
                    isMyMessage
                        ? "You"
                        : (
                            message.senderName ||
                            "Mingle User"
                        );

                const textElement =
                    document.createElement("div");

                textElement.className =
                    "message-text";

                textElement.textContent =
                    message.text || "";

                const timeElement =
                    document.createElement("div");

                timeElement.className =
                    "message-time";

                timeElement.textContent =
                    formatMessageTime(message.createdAt);

                messageElement.append(
                    senderElement,
                    textElement,
                    timeElement
                );

                messagesContainer.appendChild(
                    messageElement
                );
            });

            messagesContainer.scrollTop =
                messagesContainer.scrollHeight;
        },

        function(error) {

            console.error(
                "Message loading error:",
                error
            );
        }
    );
}


// ==========================================
// 20. SAVE CALL TO CHAT HISTORY
// ==========================================

async function saveCallHistory(
    call,
    endedAt,
    finalStatus = "completed"
) {

    if (
        !call ||
        !call.id ||
        !call.conversationId ||
        !call.callerId ||
        !call.calleeId
    ) {
        return;
    }

    const acceptedAt =
        Number(
            call.acceptedAt ||
            call.callStartedAt ||
            0
        );

    const validEndTime =
        Number(endedAt) || Date.now();

    const durationSeconds = acceptedAt
        ? Math.max(
            0,
            Math.floor(
                (validEndTime - acceptedAt) / 1000
            )
        )
        : 0;

    let callStatus = finalStatus;

    if (callStatus === "ended") {

        callStatus =
            acceptedAt ? "completed" : "canceled";
    }

    if (
        ![
            "completed",
            "canceled",
            "declined",
            "missed"
        ].includes(callStatus)
    ) {

        callStatus =
            acceptedAt ? "completed" : "canceled";
    }

    try {

        const historyRef = doc(
            db,
            "conversations",
            call.conversationId,
            "messages",
            "call_" + call.id
        );

        await setDoc(
            historyRef,
            {

                type: "call",

                callId: call.id,

                callType:
                    call.callType || call.type || "audio",

                callStatus,

                callerId: call.callerId,

                calleeId: call.calleeId,

                senderId: call.callerId,

                senderName:
                    call.callerName || "Mingle User",

                durationSeconds,

                acceptedAt: acceptedAt || null,

                startedAt: acceptedAt
                    ? new Date(acceptedAt)
                    : null,

                endedAt: new Date(validEndTime),

                createdAt: serverTimestamp()

            },
            { merge: true }
        );

        await setDoc(
            doc(
                db,
                "conversations",
                call.conversationId
            ),
            {
                updatedAt: serverTimestamp()
            },
            { merge: true }
        );

        console.log(
            "MINGLE: Call history saved:",
            call.id,
            callStatus,
            formatCallDuration(durationSeconds)
        );

    } catch (error) {

        console.error(
            "Could not save call history:",
            error
        );
    }
}


// ==========================================
// 21. CREATE CALL INTERFACE
// ==========================================

function createCallInterface() {

    if (callUi) return;

    const header =
        document.querySelector(".chat-header") ||
        document.querySelector(".conversation-header");

    if (!header) {

        console.error(
            "MINGLE CALL: Chat header was not found."
        );

        return;
    }

    setupMobileNavigation();

    callButtons = document.createElement("div");

    callButtons.id = "mingleCallButtons";

    callButtons.style.cssText = `
        display:flex;
        gap:8px;
        align-items:center;
        margin-left:auto;
        flex-wrap:wrap;
    `;

    const audioButton =
        document.createElement("button");

    audioButton.type = "button";
    audioButton.textContent = "📞 Audio";

    audioButton.style.cssText =
        callButtonStyle();

    audioButton.addEventListener(
        "click",
        () => startOutgoingCall("audio")
    );

    const videoButton =
        document.createElement("button");

    videoButton.type = "button";
    videoButton.textContent = "📹 Video";

    videoButton.style.cssText =
        callButtonStyle();

    videoButton.addEventListener(
        "click",
        () => startOutgoingCall("video")
    );

    callButtons.append(
        audioButton,
        videoButton
    );

    header.appendChild(callButtons);


    // MAIN CALL PANEL

    callUi = document.createElement("section");

    callUi.id = "mingleCallPanel";

    callUi.style.cssText = `
        display:none;
        position:fixed;
        z-index:9999;
        inset:0;
        background:rgba(0,0,0,.92);
        color:white;
        padding:24px;
        box-sizing:border-box;
        align-items:center;
        justify-content:center;
        flex-direction:column;
        gap:14px;
    `;

    const title =
        document.createElement("h2");

    title.id = "mingleCallTitle";

    title.textContent = "Mingle call";

    title.style.cssText = `
        margin:0;
        font:600 22px Arial,sans-serif;
        text-align:center;
    `;

    callTimerElement =
        document.createElement("div");

    callTimerElement.id = "mingleCallTimer";

    callTimerElement.textContent = "00:00";

    callTimerElement.style.cssText = `
        font:600 24px Arial,sans-serif;
        letter-spacing:2px;
        color:#ffffff;
        margin-bottom:5px;
    `;

    const videoWrap =
        document.createElement("div");

    videoWrap.id = "mingleCallVideoWrap";

    videoWrap.style.cssText = `
        display:flex;
        gap:12px;
        justify-content:center;
        align-items:center;
        flex-wrap:wrap;
        max-width:100%;
    `;

    const remoteVideo =
        document.createElement("video");

    remoteVideo.id = "mingleRemoteVideo";

    remoteVideo.autoplay = true;
    remoteVideo.playsInline = true;

    remoteVideo.style.cssText = `
        width:min(70vw,640px);
        max-height:55vh;
        background:#222;
        border-radius:12px;
        object-fit:cover;
    `;

    const localVideo =
        document.createElement("video");

    localVideo.id = "mingleLocalVideo";

    localVideo.autoplay = true;
    localVideo.muted = true;
    localVideo.playsInline = true;

    localVideo.style.cssText = `
        width:min(28vw,220px);
        max-height:25vh;
        background:#333;
        border-radius:12px;
        object-fit:cover;
    `;

    videoWrap.append(
        remoteVideo,
        localVideo
    );


    // CALL CONTROLS

    const controls =
        document.createElement("div");

    controls.id = "mingleCallControls";

    controls.style.cssText = `
        display:flex;
        gap:10px;
        flex-wrap:wrap;
        justify-content:center;
    `;

    microphoneButton =
        document.createElement("button");

    microphoneButton.type = "button";

    microphoneButton.textContent =
        "🎙 Mute mic";

    microphoneButton.style.cssText =
        callButtonStyle();

    microphoneButton.addEventListener(
        "click",
        toggleMicrophone
    );

    cameraButton =
        document.createElement("button");

    cameraButton.type = "button";

    cameraButton.textContent =
        "📷 Turn camera off";

    cameraButton.style.cssText =
        callButtonStyle();

    cameraButton.addEventListener(
        "click",
        toggleCamera
    );


    // NEW: FRONT / REAR CAMERA SWITCH BUTTON

    cameraSwitchButton =
        document.createElement("button");

    cameraSwitchButton.type = "button";

    cameraSwitchButton.id =
        "mingleSwitchCameraButton";

    cameraSwitchButton.textContent =
        "🔄 Switch camera";

    cameraSwitchButton.style.cssText =
        callButtonStyle();

    cameraSwitchButton.addEventListener(
        "click",
        switchCamera
    );

    cameraSwitchButton.style.display = "none";


    const endButton =
        document.createElement("button");

    endButton.type = "button";

    endButton.textContent = "End call";

    endButton.style.cssText =
        callButtonStyle() + "background:#c62828;";

    endButton.addEventListener(
        "click",
        () => endCall(true)
    );

    controls.append(
        microphoneButton,
        cameraButton,
        cameraSwitchButton,
        endButton
    );

    callUi.append(
        title,
        callTimerElement,
        videoWrap,
        controls
    );

    document.body.appendChild(callUi);


    // INCOMING CALL PANEL

    incomingCallPanel =
        document.createElement("div");

    incomingCallPanel.id =
        "mingleIncomingCall";

    incomingCallPanel.style.cssText = `
        display:none;
        position:fixed;
        z-index:10000;
        right:20px;
        bottom:20px;
        max-width:calc(100vw - 40px);
        background:#202b3b;
        color:white;
        padding:18px;
        border-radius:14px;
        box-shadow:0 8px 30px rgba(0,0,0,.35);
        font:14px Arial,sans-serif;
    `;

    const incomingText =
        document.createElement("p");

    incomingText.id =
        "mingleIncomingText";

    incomingText.style.cssText =
        "margin:0 0 12px;";

    const acceptButton =
        document.createElement("button");

    acceptButton.type = "button";
    acceptButton.textContent = "Accept";

    acceptButton.style.cssText =
        callButtonStyle() +
        "background:#218838;margin-right:8px;";

    acceptButton.addEventListener(
        "click",
        acceptIncomingCall
    );

    const declineButton =
        document.createElement("button");

    declineButton.type = "button";
    declineButton.textContent = "Decline";

    declineButton.style.cssText =
        callButtonStyle() +
        "background:#c62828;";

    declineButton.addEventListener(
        "click",
        declineIncomingCall
    );

    incomingCallPanel.append(
        incomingText,
        acceptButton,
        declineButton
    );

    document.body.appendChild(
        incomingCallPanel
    );
}


// ==========================================
// 22. CALL INTERFACE HELPERS
// ==========================================

function callButtonStyle() {

    return `
        border:0;
        border-radius:9px;
        padding:10px 14px;
        background:#315efb;
        color:white;
        font-weight:600;
        cursor:pointer;
        font-size:14px;
    `;
}


function setCallPanelVisible(
    visible,
    titleText = "Mingle call"
) {

    if (!callUi) return;

    callUi.style.display =
        visible ? "flex" : "none";

    const title =
        document.getElementById("mingleCallTitle");

    if (title) {
        title.textContent = titleText;
    }
}


function setIncomingPanelVisible(
    visible,
    text = "Incoming call"
) {

    if (!incomingCallPanel) return;

    incomingCallPanel.style.display =
        visible ? "block" : "none";

    const label =
        document.getElementById("mingleIncomingText");

    if (label) {
        label.textContent = text;
    }
}


function getCallRef(callId) {

    return ref(
        rtdb,
        "calls/" + callId
    );
}


function getRemoteVideoElement() {

    return document.getElementById(
        "mingleRemoteVideo"
    );
}


function getLocalVideoElement() {

    return document.getElementById(
        "mingleLocalVideo"
    );
}


// ==========================================
// 23. CALL TIMER
// ==========================================

function startCallTimer(startTime) {

    stopCallTimer();

    if (!startTime) return;

    callStartedAt = Number(startTime);

    if (!callStartedAt) return;

    function updateTimerDisplay() {

        if (!callTimerElement) return;

        const elapsedSeconds = Math.max(
            0,
            Math.floor(
                (Date.now() - callStartedAt) / 1000
            )
        );

        callTimerElement.textContent =
            formatCallDuration(elapsedSeconds);
    }

    updateTimerDisplay();

    callTimerInterval = setInterval(
        updateTimerDisplay,
        1000
    );
}


function stopCallTimer() {

    if (callTimerInterval) {

        clearInterval(callTimerInterval);
        callTimerInterval = null;
    }

    callStartedAt = null;

    if (callTimerElement) {

        callTimerElement.textContent = "00:00";
    }
}


// ==========================================
// 24. GET MICROPHONE / CAMERA
// ==========================================

async function getCallMedia(callType) {

    if (
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
    ) {

        throw new Error(
            "Microphone/camera access requires HTTPS or localhost and a supported browser."
        );
    }

    const constraints =
        callType === "video"

            ? {
                audio: true,

                video: {
                    facingMode: {
                        ideal: "user"
                    }
                }
            }

            : {
                audio: true,
                video: false
            };

    const stream =
        await navigator.mediaDevices.getUserMedia(
            constraints
        );

    currentCameraFacingMode = "user";

    return stream;
}


// ==========================================
// 25. SWITCH FRONT / REAR CAMERA
// ==========================================

async function switchCamera() {

    if (
        !activeCall ||
        activeCall.type !== "video" ||
        !localMediaStream ||
        !peerConnection
    ) {
        return;
    }

    if (
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
    ) {
        alert(
            "Camera switching is not supported in this browser."
        );

        return;
    }

    if (cameraSwitchButton) {

        cameraSwitchButton.disabled = true;

        cameraSwitchButton.textContent =
            "Switching...";
    }

    const nextFacingMode =
        currentCameraFacingMode === "user"
            ? "environment"
            : "user";

    let newStream = null;

    try {

        // First try the requested camera direction.

        try {

            newStream =
                await navigator.mediaDevices.getUserMedia({
                    audio: false,

                    video: {
                        facingMode: {
                            exact: nextFacingMode
                        }
                    }
                });

        } catch (firstError) {

            console.warn(
                "MINGLE: Exact camera selection failed:",
                firstError
            );

            // Fallback: find a suitable camera by its device label.

            const devices =
                await navigator.mediaDevices.enumerateDevices();

            const videoDevices =
                devices.filter(
                    device => device.kind === "videoinput"
                );

            const matchingCamera =
                videoDevices.find(device => {

                    const label =
                        device.label.toLowerCase();

                    if (nextFacingMode === "environment") {

                        return (
                            label.includes("back") ||
                            label.includes("rear") ||
                            label.includes("environment") ||
                            label.includes("world")
                        );
                    }

                    return (
                        label.includes("front") ||
                        label.includes("user")
                    );
                });

            if (!matchingCamera) {
                throw new Error(
                    nextFacingMode === "environment"
                        ? "No rear camera was found on this device."
                        : "No front camera was found on this device."
                );
            }

            newStream =
                await navigator.mediaDevices.getUserMedia({

                    audio: false,

                    video: {
                        deviceId: {
                            exact: matchingCamera.deviceId
                        }
                    }
                });
        }


        const newVideoTrack =
            newStream.getVideoTracks()[0];

        if (!newVideoTrack) {

            throw new Error(
                "Could not access the selected camera."
            );
        }


        // Find the WebRTC video sender.

        const videoSender =
            peerConnection
                .getSenders()
                .find(sender => {

                    return (
                        sender.track &&
                        sender.track.kind === "video"
                    );
                });

        if (!videoSender) {

            throw new Error(
                "Video connection is not available."
            );
        }


        // Replace the existing video track without ending the call.

        await videoSender.replaceTrack(
            newVideoTrack
        );


        // Keep the local preview updated.

        const oldVideoTracks =
            localMediaStream.getVideoTracks();

        oldVideoTracks.forEach(track => {

            localMediaStream.removeTrack(track);

            track.stop();
        });

        localMediaStream.addTrack(
            newVideoTrack
        );

        const localVideo =
            getLocalVideoElement();

        if (localVideo) {

            localVideo.srcObject =
                localMediaStream;

            localVideo.play().catch(() => {});
        }

        currentCameraFacingMode =
            nextFacingMode;

        console.log(
            "MINGLE: Camera switched to:",
            nextFacingMode
        );

    } catch (error) {

        console.error(
            "MINGLE: Camera switch failed:",
            error
        );

        if (newStream) {

            newStream.getTracks().forEach(track => {
                track.stop();
            });
        }

        alert(
            error.message ||
            "Could not switch camera. Check camera permissions."
        );

    } finally {

        if (cameraSwitchButton) {

            cameraSwitchButton.disabled = false;

            cameraSwitchButton.textContent =
                currentCameraFacingMode === "user"
                    ? "🔄 Use rear camera"
                    : "🔄 Use front camera";
        }
    }
}


// ==========================================
// 26. CREATE WEBRTC CONNECTION
// ==========================================

function createPeerConnection(
    callId,
    remoteUid
) {

    peerConnection =
        new RTCPeerConnection(rtcConfiguration);

    remoteMediaStream = new MediaStream();

    const remoteVideo =
        getRemoteVideoElement();

    if (remoteVideo) {

        remoteVideo.srcObject =
            remoteMediaStream;
    }

    peerConnection.ontrack = (event) => {

        const incomingTracks =
            event.streams[0]
                ? event.streams[0].getTracks()
                : [event.track];

        incomingTracks.forEach(track => {

            if (
                !remoteMediaStream
                    .getTracks()
                    .some(
                        existing => existing.id === track.id
                    )
            ) {

                remoteMediaStream.addTrack(track);
            }
        });

        if (remoteVideo) {

            remoteVideo.play().catch(() => {});
        }
    };


    // SEND LOCAL ICE CANDIDATES

    peerConnection.onicecandidate =
        async (event) => {

            if (
                !event.candidate ||
                !currentUser
            ) return;

            try {

                const candidateRef = push(
                    ref(
                        rtdb,
                        "calls/" +
                        callId +
                        "/candidates/" +
                        currentUser.uid
                    )
                );

                await set(
                    candidateRef,
                    event.candidate.toJSON()
                );

            } catch (error) {

                console.error(
                    "ICE candidate upload failed:",
                    error
                );
            }
        };


    // RECEIVE REMOTE ICE CANDIDATES

    const remoteCandidatesRef = ref(
        rtdb,
        "calls/" +
        callId +
        "/candidates/" +
        remoteUid
    );

    if (unsubscribeRemoteCandidates) {

        unsubscribeRemoteCandidates();
    }

    unsubscribeRemoteCandidates = onChildAdded(
        remoteCandidatesRef,

        async (snapshot) => {

            if (
                !peerConnection ||
                !snapshot.exists()
            ) return;

            try {

                await peerConnection.addIceCandidate(
                    new RTCIceCandidate(
                        snapshot.val()
                    )
                );

            } catch (error) {

                console.error(
                    "Could not add remote ICE candidate:",
                    error
                );
            }
        }
    );
}


// ==========================================
// 27. START OUTGOING CALL
// ==========================================

async function startOutgoingCall(callType) {

    if (
        !currentUser ||
        !currentChatUserId ||
        !currentConversationId
    ) {

        alert(
            "Avval qo‘ng‘iroq qilmoqchi bo‘lgan foydalanuvchi bilan chatni oching."
        );

        return;
    }

    if (activeCall || peerConnection) {

        alert(
            "Sizda allaqachon faol qo‘ng‘iroq mavjud."
        );

        return;
    }

    if (currentChatUserId === currentUser.uid) {
        return;
    }

    try {

        createCallInterface();

        localMediaStream =
            await getCallMedia(callType);

        const localVideo =
            getLocalVideoElement();

        if (localVideo) {

            localVideo.srcObject =
                localMediaStream;

            localVideo.style.display =
                callType === "video"
                    ? "block"
                    : "none";
        }

        const remoteVideo =
            getRemoteVideoElement();

        if (remoteVideo) {

            remoteVideo.style.display =
                callType === "video"
                    ? "block"
                    : "none";
        }

        if (cameraSwitchButton) {

            cameraSwitchButton.style.display =
                callType === "video"
                    ? "inline-block"
                    : "none";

            cameraSwitchButton.textContent =
                "🔄 Use rear camera";
        }

        if (cameraButton) {

            cameraButton.style.display =
                callType === "video"
                    ? "inline-block"
                    : "none";
        }

        createPeerConnection(
            "pending",
            currentChatUserId
        );

        const newCallRef =
            push(ref(rtdb, "calls"));

        const callId = newCallRef.key;

        // Recreate candidate listener using the real call ID.

        if (unsubscribeRemoteCandidates) {

            unsubscribeRemoteCandidates();
            unsubscribeRemoteCandidates = null;
        }

        createPeerConnection(
            callId,
            currentChatUserId
        );

        localMediaStream.getTracks().forEach(track => {

            peerConnection.addTrack(
                track,
                localMediaStream
            );
        });

        const offer =
            await peerConnection.createOffer();

        await peerConnection.setLocalDescription(
            offer
        );

        activeCall = {

            id: callId,

            type: callType,

            role: "caller",

            remoteUid: currentChatUserId,

            conversationId: currentConversationId,

            callerId: currentUser.uid,

            calleeId: currentChatUserId,

            callerName:
                currentUser.displayName || "Mingle User",

            callStartedAt: null
        };

        await set(
            newCallRef,
            {

                callerId: currentUser.uid,

                calleeId: currentChatUserId,

                conversationId:
                    currentConversationId,

                callerName:
                    currentUser.displayName || "Mingle User",

                callType,

                status: "ringing",

                offer: {
                    type: offer.type,
                    sdp: offer.sdp
                },

                createdAt: Date.now()

            }
        );

        await set(
            ref(
                rtdb,
                "incomingCalls/" +
                currentChatUserId +
                "/" +
                callId
            ),
            {

                callerId: currentUser.uid,

                callerName:
                    currentUser.displayName || "Mingle User",

                callType,

                createdAt: Date.now()
            }
        );

        setCallPanelVisible(
            true,
            callType === "video"
                ? "Video call — calling…"
                : "Audio call — calling…"
        );

        watchActiveCall(callId);

    } catch (error) {

        console.error(
            "Could not start call:",
            error
        );

        alert(
            "Qo‘ng‘iroqni boshlash imkoni bo‘lmadi. " +
            "Mikrofon/kamera ruxsatini va Firebase Rules sozlamalarini tekshiring.\n" +
            error.message
        );

        await endCall(false);
    }
}


// ==========================================
// 28. LISTEN FOR INCOMING CALLS
// ==========================================

function listenForIncomingCalls() {

    if (!currentUser) return;

    if (unsubscribeIncomingCalls) {

        unsubscribeIncomingCalls();
    }

    const incomingRef = ref(
        rtdb,
        "incomingCalls/" + currentUser.uid
    );

    unsubscribeIncomingCalls = onValue(
        incomingRef,

        (snapshot) => {

            if (!currentUser || activeCall) return;

            const invitations =
                snapshot.val() || {};

            const entry =
                Object.entries(invitations)[0];

            if (!entry) {

                incomingCallId = null;

                stopRingtone();

                setIncomingPanelVisible(false);

                return;
            }

            const [callId, invitation] =
                entry;

            if (incomingCallId === callId) {
                return;
            }

            incomingCallId = callId;

            const callerName =
                invitation.callerName || "Mingle user";

            const callLabel =
                invitation.callType === "video"
                    ? "Incoming video call from " + callerName
                    : "Incoming audio call from " + callerName;

            setIncomingPanelVisible(
                true,
                callLabel
            );

            startRingtone();
        },

        (error) => {

            console.error(
                "Incoming call listener error:",
                error
            );
        }
    );
}


// ==========================================
// 29. ACCEPT INCOMING CALL
// ==========================================

async function acceptIncomingCall() {

    if (
        !incomingCallId ||
        !currentUser ||
        activeCall
    ) return;

    const callId = incomingCallId;

    stopRingtone();

    try {

        const callSnapshot = await get(
            ref(
                rtdb,
                "calls/" + callId
            )
        );

        if (!callSnapshot.exists()) {

            throw new Error(
                "Call no longer exists."
            );
        }

        const call =
            callSnapshot.val();

        if (
            call.calleeId !== currentUser.uid ||
            call.status !== "ringing"
        ) {

            throw new Error(
                "This call is no longer available."
            );
        }

        createCallInterface();

        localMediaStream =
            await getCallMedia(call.callType);

        const localVideo =
            getLocalVideoElement();

        if (localVideo) {

            localVideo.srcObject =
                localMediaStream;

            localVideo.style.display =
                call.callType === "video"
                    ? "block"
                    : "none";
        }

        const remoteVideo =
            getRemoteVideoElement();

        if (remoteVideo) {

            remoteVideo.style.display =
                call.callType === "video"
                    ? "block"
                    : "none";
        }

        if (cameraSwitchButton) {

            cameraSwitchButton.style.display =
                call.callType === "video"
                    ? "inline-block"
                    : "none";

            cameraSwitchButton.textContent =
                "🔄 Use rear camera";
        }

        if (cameraButton) {

            cameraButton.style.display =
                call.callType === "video"
                    ? "inline-block"
                    : "none";
        }

        createPeerConnection(
            callId,
            call.callerId
        );

        localMediaStream.getTracks().forEach(track => {

            peerConnection.addTrack(
                track,
                localMediaStream
            );
        });

        await peerConnection.setRemoteDescription(
            new RTCSessionDescription(call.offer)
        );

        const answer =
            await peerConnection.createAnswer();

        await peerConnection.setLocalDescription(
            answer
        );

        const acceptedAt = Date.now();

        activeCall = {

            id: callId,

            type: call.callType,

            role: "callee",

            remoteUid: call.callerId,

            conversationId: call.conversationId,

            callerId: call.callerId,

            calleeId: currentUser.uid,

            callerName:
                call.callerName || "Mingle User",

            callStartedAt: acceptedAt
        };

        await update(
            getCallRef(callId),
            {

                answer: {
                    type: answer.type,
                    sdp: answer.sdp
                },

                status: "accepted",

                acceptedAt
            }
        );

        await remove(
            ref(
                rtdb,
                "incomingCalls/" +
                currentUser.uid +
                "/" +
                callId
            )
        );

        incomingCallId = null;

        setIncomingPanelVisible(false);

        setCallPanelVisible(
            true,
            call.callType === "video"
                ? "Video call connected"
                : "Audio call connected"
        );

        startCallTimer(acceptedAt);

        watchActiveCall(callId);

    } catch (error) {

        console.error(
            "Could not accept call:",
            error
        );

        alert(
            "Qo‘ng‘iroqqa qo‘shilish imkoni bo‘lmadi: " +
            error.message
        );

        await endCall(false);
    }
}


// ==========================================
// 30. DECLINE INCOMING CALL
// ==========================================

async function declineIncomingCall() {

    if (!incomingCallId) return;

    const callId = incomingCallId;

    stopRingtone();

    incomingCallId = null;

    setIncomingPanelVisible(false);

    try {

        await update(
            getCallRef(callId),
            {
                status: "declined",
                endedAt: Date.now()
            }
        );

        await remove(
            ref(
                rtdb,
                "incomingCalls/" +
                currentUser.uid +
                "/" +
                callId
            )
        );

    } catch (error) {

        console.error(
            "Could not decline call:",
            error
        );
    }
}


// ==========================================
// 31. WATCH ACTIVE CALL
// ==========================================

function watchActiveCall(callId) {

    if (unsubscribeCallState) {

        unsubscribeCallState();
    }

    unsubscribeCallState = onValue(
        getCallRef(callId),

        async (snapshot) => {

            if (
                !snapshot.exists() ||
                !activeCall ||
                activeCall.id !== callId
            ) return;

            const call =
                snapshot.val();


            // CALL ACCEPTED

            if (
                call.status === "accepted" &&
                call.acceptedAt &&
                activeCall.role === "caller" &&
                !activeCall.callStartedAt
            ) {

                activeCall.callStartedAt =
                    Number(call.acceptedAt);

                startCallTimer(
                    activeCall.callStartedAt
                );

                setCallPanelVisible(
                    true,
                    activeCall.type === "video"
                        ? "Video call connected"
                        : "Audio call connected"
                );
            }


            // CALL ENDED / DECLINED / MISSED

            if (
                call.status === "declined" ||
                call.status === "ended" ||
                call.status === "missed"
            ) {

                if (activeCall.role === "caller") {

                    const historyCall = {

                        ...call,

                        id: callId,

                        type: call.callType,

                        callType: call.callType,

                        conversationId:
                            call.conversationId ||
                            activeCall.conversationId,

                        callerId:
                            call.callerId ||
                            activeCall.callerId,

                        calleeId:
                            call.calleeId ||
                            activeCall.calleeId,

                        callerName:
                            call.callerName ||
                            activeCall.callerName,

                        callStartedAt:
                            Number(call.acceptedAt) ||
                            activeCall.callStartedAt ||
                            null
                    };

                    await saveCallHistory(
                        historyCall,
                        Number(call.endedAt) || Date.now(),
                        call.status
                    );
                }

                const message =
                    call.status === "declined"
                        ? "Call declined"
                        : call.status === "missed"
                            ? "Call missed"
                            : "Call ended";

                setCallPanelVisible(false);

                await endCall(false);

                console.log(
                    "MINGLE:",
                    message
                );

                return;
            }


            // RECEIVE ANSWER ON CALLER DEVICE

            if (
                activeCall.role === "caller" &&
                call.answer &&
                peerConnection &&
                !peerConnection.currentRemoteDescription
            ) {

                try {

                    await peerConnection.setRemoteDescription(
                        new RTCSessionDescription(call.answer)
                    );

                } catch (error) {

                    console.error(
                        "Could not set remote answer:",
                        error
                    );
                }
            }
        },

        (error) => {

            console.error(
                "Call state listener error:",
                error
            );
        }
    );
}


// ==========================================
// 32. END CALL
// ==========================================

async function endCall(notifyRemote = true) {

    const oldCall = activeCall;

    const callId = oldCall?.id;

    stopRingtone();

    stopCallTimer();

    if (unsubscribeCallState) {

        unsubscribeCallState();

        unsubscribeCallState = null;
    }

    if (unsubscribeRemoteCandidates) {

        unsubscribeRemoteCandidates();

        unsubscribeRemoteCandidates = null;
    }

    if (
        notifyRemote &&
        callId &&
        oldCall
    ) {

        try {

            const callSnapshot =
                await get(getCallRef(callId));

            const latestCall =
                callSnapshot.exists()
                    ? callSnapshot.val()
                    : {};

            const endedAt = Date.now();

            const acceptedAt =
                Number(latestCall.acceptedAt) ||
                Number(oldCall.callStartedAt) ||
                null;

            await update(
                getCallRef(callId),
                {
                    status: "ended",
                    endedAt
                }
            );

            if (
                currentUser &&
                oldCall.remoteUid
            ) {

                await remove(
                    ref(
                        rtdb,
                        "incomingCalls/" +
                        oldCall.remoteUid +
                        "/" +
                        callId
                    )
                );
            }

            if (oldCall.role === "caller") {

                const historyCall = {

                    ...latestCall,

                    id: callId,

                    type: oldCall.type,

                    callType:
                        latestCall.callType ||
                        oldCall.type,

                    conversationId:
                        latestCall.conversationId ||
                        oldCall.conversationId,

                    callerId:
                        latestCall.callerId ||
                        oldCall.callerId,

                    calleeId:
                        latestCall.calleeId ||
                        oldCall.calleeId,

                    callerName:
                        latestCall.callerName ||
                        oldCall.callerName,

                    callStartedAt: acceptedAt
                };

                await saveCallHistory(
                    historyCall,
                    endedAt,
                    acceptedAt
                        ? "completed"
                        : "canceled"
                );
            }

        } catch (error) {

            console.error(
                "Could not finish or save call:",
                error
            );
        }
    }

    activeCall = null;

    incomingCallId = null;

    if (peerConnection) {

        peerConnection.ontrack = null;

        peerConnection.onicecandidate = null;

        peerConnection.close();

        peerConnection = null;
    }

    if (localMediaStream) {

        localMediaStream.getTracks().forEach(
            track => track.stop()
        );

        localMediaStream = null;
    }

    if (remoteMediaStream) {

        remoteMediaStream.getTracks().forEach(
            track => track.stop()
        );

        remoteMediaStream = null;
    }

    const localVideo =
        getLocalVideoElement();

    const remoteVideo =
        getRemoteVideoElement();

    if (localVideo) {

        localVideo.srcObject = null;
    }

    if (remoteVideo) {

        remoteVideo.srcObject = null;
    }

    currentCameraFacingMode = "user";

    if (cameraSwitchButton) {

        cameraSwitchButton.disabled = false;

        cameraSwitchButton.textContent =
            "🔄 Use rear camera";

        cameraSwitchButton.style.display =
            "none";
    }

    if (microphoneButton) {

        microphoneButton.textContent =
            "🎙 Mute mic";
    }

    if (cameraButton) {

        cameraButton.textContent =
            "📷 Turn camera off";

        cameraButton.style.display =
            "none";
    }

    setCallPanelVisible(false);

    setIncomingPanelVisible(false);
}


// ==========================================
// 33. MICROPHONE CONTROL
// ==========================================

function toggleMicrophone() {

    if (!localMediaStream) return;

    const audioTracks =
        localMediaStream.getAudioTracks();

    if (!audioTracks.length) return;

    const enabled =
        !audioTracks[0].enabled;

    audioTracks.forEach(track => {

        track.enabled = enabled;
    });

    if (microphoneButton) {

        microphoneButton.textContent =
            enabled
                ? "🎙 Mute mic"
                : "🎙 Unmute mic";
    }
}


// ==========================================
// 34. CAMERA CONTROL
// ==========================================

function toggleCamera() {

    if (!localMediaStream) return;

    const videoTracks =
        localMediaStream.getVideoTracks();

    if (!videoTracks.length) return;

    const enabled =
        !videoTracks[0].enabled;

    videoTracks.forEach(track => {

        track.enabled = enabled;
    });

    if (cameraButton) {

        cameraButton.textContent =
            enabled
                ? "📷 Turn camera off"
                : "📷 Turn camera on";
    }
}


// ==========================================
// 35. FINAL INITIALIZATION
// ==========================================

console.log(
    "MINGLE: Chat, persistent login, mobile navigation, " +
    "audio/video calls, camera switching, call timer, " +
    "call history and ringtone systems loaded."
);
