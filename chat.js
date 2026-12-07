
 // ==========================================
 // 1. FIREBASE IMPORTS
 // ==========================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    signOut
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
    get,
    ref,
    set,
    onValue,
    onDisconnect,
    serverTimestamp as rtdbServerTimestamp,
    update,
    push,
    onChildAdded,
    remove
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";


// ==========================================
// 2. FIREBASE CONFIGURATION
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
// 3. INITIALIZE FIREBASE
// ==========================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const rtdb = getDatabase(
    app,
    "https://mingle-5-default-rtdb.asia-southeast1.firebasedatabase.app"
);


// ==========================================
// 4. HTML ELEMENTS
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


// ==========================================
// 5. VARIABLES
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
// 6. CALL VARIABLES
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

const rtcConfiguration = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
    ]
};


// ==========================================
// 7. RINGTON SYSTEM
// ==========================================

let ringtoneAudioContext = null;
let ringtoneTimer = null;
let ringtoneUnlocked = false;

function unlockRingtoneAudio() {

    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
        console.warn("MINGLE: Web Audio API is not supported.");
        return;
    }

    try {

        if (!ringtoneAudioContext) {
            ringtoneAudioContext = new AudioContextClass();
        }

        ringtoneAudioContext.resume().then(() => {

            ringtoneUnlocked = true;

            console.log("MINGLE: Ringtone audio unlocked.");

            if (incomingCallId && !activeCall) {
                startRingtone();
            }

        }).catch(error => {
            console.warn("MINGLE: Audio unlock failed:", error);
        });

    } catch (error) {

        console.error("MINGLE: Audio initialization error:", error);

    }

}


// Unlock audio after user interaction.
// This is needed because browsers can block autoplay.

document.addEventListener(
    "click",
    unlockRingtoneAudio
);

document.addEventListener(
    "keydown",
    unlockRingtoneAudio
);


function playRingtoneTone(frequency, startTime, duration) {

    if (
        !ringtoneAudioContext ||
        ringtoneAudioContext.state !== "running"
    ) {
        return;
    }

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
    ) {
        return;
    }

    const now = ringtoneAudioContext.currentTime;

    playRingtoneTone(660, now, 0.25);
    playRingtoneTone(880, now + 0.3, 0.3);

}


function startRingtone() {

    if (
        ringtoneTimer ||
        !ringtoneUnlocked ||
        !ringtoneAudioContext ||
        ringtoneAudioContext.state !== "running"
    ) {
        return;
    }

    if (!incomingCallId || activeCall) {
        return;
    }

    console.log("MINGLE: Incoming ringtone started.");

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

    console.log("MINGLE: Ringtone stopped.");

}


// ==========================================
// 8. AUTHENTICATION CHECK
// ==========================================

console.log("MINGLE: Chat.js loaded.");

onAuthStateChanged(auth, function(user) {

    console.log("CHAT.JS AUTH CHECK:", user);

    if (user) {

        console.log("CHAT.JS: USER FOUND:", user.uid);

        currentUser = user;

        const username = user.displayName || "Mingle User";

        userName.textContent = username;
        userEmail.textContent = user.email || "";

        userAvatar.textContent =
            username.charAt(0).toUpperCase();

        setupPresence(user.uid);
        listenForChatList(user.uid);

        createCallInterface();
        listenForIncomingCalls();

    } else {

        console.error("CHAT.JS: USER IS NULL.");

        if (unsubscribeIncomingCalls) {
            unsubscribeIncomingCalls();
            unsubscribeIncomingCalls = null;
        }

        stopRingtone();

        endCall(false);

        window.location.href = "index.html";

    }

});


// ==========================================
// 9. ONLINE / OFFLINE PRESENCE
// ==========================================

function setupPresence(uid) {

    if (unsubscribeConnection) {
        unsubscribeConnection();
        unsubscribeConnection = null;
    }

    const connectedRef = ref(rtdb, ".info/connected");

    unsubscribeConnection = onValue(
        connectedRef,
        async function(snapshot) {

            if (snapshot.val() !== true) {
                return;
            }

            const statusRef = ref(rtdb, "status/" + uid);

            try {

                await onDisconnect(statusRef).set({
                    state: "offline",
                    lastChanged: rtdbServerTimestamp()
                });

                await set(statusRef, {
                    state: "online",
                    lastChanged: rtdbServerTimestamp()
                });

                console.log("MINGLE STATUS: ONLINE");

            } catch (error) {

                console.error("Presence setup error:", error);

            }

        },
        function(error) {

            console.error("Connection listener error:", error);

        }
    );

}


// ==========================================
// 10. LOGOUT
// ==========================================

logoutButton.addEventListener("click", async function() {

    logoutButton.disabled = true;

    try {

        if (unsubscribeMessages) {
            unsubscribeMessages();
            unsubscribeMessages = null;
        }

        if (unsubscribeChatList) {
            unsubscribeChatList();
            unsubscribeChatList = null;
        }

        if (unsubscribeConnection) {
            unsubscribeConnection();
            unsubscribeConnection = null;
        }

        if (unsubscribeCurrentStatus) {
            unsubscribeCurrentStatus();
            unsubscribeCurrentStatus = null;
        }

        if (unsubscribeIncomingCalls) {
            unsubscribeIncomingCalls();
            unsubscribeIncomingCalls = null;
        }

        clearChatStatusListeners();

        stopRingtone();

        await endCall(true);

        if (currentUser) {

            const statusRef = ref(
                rtdb,
                "status/" + currentUser.uid
            );

            await set(statusRef, {
                state: "offline",
                lastChanged: rtdbServerTimestamp()
            });

        }

        await signOut(auth);

        window.location.href = "index.html";

    } catch (error) {

        console.error("Logout error:", error);

        alert("Could not log out. Please try again.");

        logoutButton.disabled = false;

    }

});


// ==========================================
// 11. USER SEARCH
// ==========================================

userSearchInput.addEventListener("input", async () => {

    const searchText = userSearchInput.value
        .trim()
        .toLowerCase();

    const currentRequest = ++searchRequestNumber;

    searchResults.innerHTML = "";

    if (searchText.length === 0) {
        return;
    }

    try {

        const usersQuery = query(
            collection(db, "publicProfiles"),
            orderBy("usernameLower"),
            startAt(searchText),
            endAt(searchText + "\uf8ff"),
            limit(10)
        );

        const querySnapshot = await getDocs(usersQuery);

        if (currentRequest !== searchRequestNumber) {
            return;
        }

        if (querySnapshot.empty) {

            searchResults.textContent = "No users found.";
            return;

        }

        querySnapshot.forEach((userDoc) => {

            const user = userDoc.data();

            const result = document.createElement("div");
            result.className = "search-result";

            const username = document.createElement("strong");
            username.textContent = user.username;

            const description = document.createElement("small");
            description.textContent = "Mingle user";

            result.appendChild(username);
            result.appendChild(description);

            result.addEventListener("click", () => {

                openPrivateChat({
                    ...user,
                    uid: userDoc.id
                });

            });

            searchResults.appendChild(result);

        });

    } catch (error) {

        console.error("User search error:", error);

        searchResults.textContent =
            "Search failed. Please try again.";

    }

});


// ==========================================
// 12. OPEN PRIVATE CHAT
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

        const conversationId = participants.join("_");

        const conversationRef = doc(
            db,
            "conversations",
            conversationId
        );

        await setDoc(conversationRef, {

            participants: participants,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()

        }, { merge: true });

        currentConversationId = conversationId;
        currentChatUserId = selectedUser.uid;

        const username = selectedUser.username || "Mingle User";

        chatUserName.textContent = username;

        chatUserAvatar.textContent =
            username.charAt(0).toUpperCase();

        chatUserStatus.textContent = "Checking status...";

        listenForMessages(conversationId);
        listenForCurrentChatStatus(selectedUser.uid);

        const welcomeContent =
            document.getElementById("welcomeContent");

        if (welcomeContent) {
            welcomeContent.remove();
        }

        messageInput.disabled = false;
        sendButton.disabled = false;

        searchResults.innerHTML = "";
        userSearchInput.value = "";

        document.querySelectorAll(".chat-list-item").forEach(item => {

            item.classList.remove("active");

            if (item.dataset.conversationId === conversationId) {
                item.classList.add("active");
            }

        });

        console.log("Private chat opened:", conversationId);

    } catch (error) {

        console.error("Private chat error:", error);

        alert("Could not open conversation. Check Console.");

    }

}


// ==========================================
// 13. CURRENT CHAT USER STATUS
// ==========================================

function listenForCurrentChatStatus(uid) {

    if (unsubscribeCurrentStatus) {
        unsubscribeCurrentStatus();
        unsubscribeCurrentStatus = null;
    }

    chatUserStatus.textContent = "Checking status...";

    const statusRef = ref(rtdb, "status/" + uid);

    unsubscribeCurrentStatus = onValue(
        statusRef,
        function(snapshot) {

            const status = snapshot.val();

            if (status && status.state === "online") {

                chatUserStatus.textContent = "Online";

            } else {

                chatUserStatus.textContent = "Offline";

            }

        },
        function(error) {

            console.error("User status error:", error);

            chatUserStatus.textContent = "Status unavailable";

        }
    );

}


// ==========================================
// 14. CLEAR STATUS LISTENERS
// ==========================================

function clearChatStatusListeners() {

    chatStatusListeners.forEach(unsubscribe => {
        unsubscribe();
    });

    chatStatusListeners.clear();

}


// ==========================================
// 15. RECENT CHATS
// ==========================================

function listenForChatList(userId) {

    if (unsubscribeChatList) {
        unsubscribeChatList();
        unsubscribeChatList = null;
    }

    const conversationsQuery = query(
        collection(db, "conversations"),
        where("participants", "array-contains", userId)
    );

    unsubscribeChatList = onSnapshot(
        conversationsQuery,

        async function(snapshot) {

            const requestNumber = ++chatListRequestNumber;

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
                    snapshot.docs.map(async (conversationDoc) => {

                        const conversation = conversationDoc.data();

                        const otherUid = conversation.participants.find(
                            uid => uid !== userId
                        );

                        if (!otherUid) {
                            return null;
                        }

                        const profileRef = doc(
                            db,
                            "publicProfiles",
                            otherUid
                        );

                        const profileSnapshot = await getDoc(profileRef);

                        if (!profileSnapshot.exists()) {
                            return null;
                        }

                        const profile = profileSnapshot.data();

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

                        let lastMessageText = "Start a conversation";
                        let lastMessageTime = "";
                        let lastActivityDate = null;

                        if (!lastMessageSnapshot.empty) {

                            const lastMessage =
                                lastMessageSnapshot.docs[0].data();

                            lastMessageText =
                                lastMessage.senderId === userId
                                    ? "You: " + lastMessage.text
                                    : lastMessage.text;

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

                            conversationId: conversationDoc.id,
                            uid: otherUid,
                            username: username,
                            lastMessage: lastMessageText,
                            time: lastMessageTime,
                            activityDate: lastActivityDate

                        };

                    })
                );

                if (requestNumber !== chatListRequestNumber) {
                    return;
                }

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

                    const chatItem = document.createElement("div");

                    chatItem.className = "chat-list-item";

                    chatItem.dataset.conversationId =
                        item.conversationId;

                    if (
                        item.conversationId === currentConversationId
                    ) {
                        chatItem.classList.add("active");
                    }

                    const avatar = document.createElement("div");

                    avatar.className = "chat-list-avatar";

                    avatar.textContent =
                        item.username.charAt(0).toUpperCase();

                    const statusDot = document.createElement("span");

                    statusDot.className = "status-dot offline";

                    avatar.appendChild(statusDot);

                    const info = document.createElement("div");

                    info.className = "chat-list-info";

                    const name = document.createElement("h4");

                    name.textContent = item.username;

                    const lastMessage = document.createElement("p");

                    lastMessage.textContent = item.lastMessage;

                    const time = document.createElement("small");

                    time.textContent = item.time;

                    info.appendChild(name);
                    info.appendChild(lastMessage);
                    info.appendChild(time);

                    chatItem.appendChild(avatar);
                    chatItem.appendChild(info);

                    const statusRef = ref(
                        rtdb,
                        "status/" + item.uid
                    );

                    const unsubscribeStatus = onValue(
                        statusRef,
                        function(statusSnapshot) {

                            const status = statusSnapshot.val();

                            if (status && status.state === "online") {

                                statusDot.className =
                                    "status-dot online";

                            } else {

                                statusDot.className =
                                    "status-dot offline";

                            }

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

                    chatItem.addEventListener("click", () => {

                        openPrivateChat({

                            uid: item.uid,
                            username: item.username

                        });

                    });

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

                console.error("Chat list loading error:", error);

                if (requestNumber === chatListRequestNumber) {

                    chatList.innerHTML = `
                        <div class="chat-list-empty">
                            Could not load conversations.
                        </div>
                    `;

                }

            }

        },

        function(error) {

            console.error("Chat list listener error:", error);

        }

    );

}


// ==========================================
// 16. SEND MESSAGE
// ==========================================

messageForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const messageText = messageInput.value.trim();

    if (!messageText || !currentUser || !currentConversationId) {
        return;
    }

    try {

        const messagesRef = collection(
            db,
            "conversations",
            currentConversationId,
            "messages"
        );

        await addDoc(messagesRef, {

            text: messageText,
            senderId: currentUser.uid,
            senderName: currentUser.displayName || "Mingle User",
            createdAt: serverTimestamp()

        });

        const conversationRef = doc(
            db,
            "conversations",
            currentConversationId
        );

        await setDoc(conversationRef, {

            updatedAt: serverTimestamp()

        }, { merge: true });

        messageInput.value = "";

    } catch (error) {

        console.error("Message sending error:", error);

        alert("Message could not be sent. Please try again.");

    }

});


// ==========================================
// 17. REAL-TIME MESSAGE LISTENER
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

                const message = documentSnapshot.data();

                const messageElement =
                    document.createElement("div");

                const isMyMessage =
                    message.senderId === currentUser.uid;

                messageElement.className = isMyMessage
                    ? "message my-message"
                    : "message other-message";

                const senderElement =
                    document.createElement("div");

                senderElement.className = "message-sender";

                senderElement.textContent = isMyMessage
                    ? "You"
                    : (message.senderName || "Mingle User");

                const textElement =
                    document.createElement("div");

                textElement.className = "message-text";

                textElement.textContent = message.text || "";

                const timeElement =
                    document.createElement("div");

                timeElement.className = "message-time";

                if (
                    message.createdAt &&
                    message.createdAt.toDate
                ) {

                    const messageDate =
                        message.createdAt.toDate();

                    timeElement.textContent =
                        messageDate.toLocaleTimeString(
                            "uz-UZ",
                            {
                                hour: "2-digit",
                                minute: "2-digit"
                            }
                        );

                } else {

                    timeElement.textContent = "Sending...";

                }

                messageElement.appendChild(senderElement);
                messageElement.appendChild(textElement);
                messageElement.appendChild(timeElement);

                messagesContainer.appendChild(messageElement);

            });

            messagesContainer.scrollTop =
                messagesContainer.scrollHeight;

        },

        function(error) {

            console.error("Message loading error:", error);

        }

    );

}


// ==========================================
// 18. CREATE CALL INTERFACE
// ==========================================

function createCallInterface() {

    if (callUi) return;

    const header =
        document.querySelector(".chat-header") ||
        chatUserName.parentElement;

    if (!header) {
        console.error("MINGLE CALL: Chat header was not found.");
        return;
    }

    callButtons = document.createElement("div");

    callButtons.id = "mingleCallButtons";

    callButtons.style.cssText =
        "display:flex;gap:8px;align-items:center;margin-left:auto;flex-wrap:wrap;";

    const audioButton = document.createElement("button");

    audioButton.type = "button";
    audioButton.textContent = "📞 Audio";
    audioButton.style.cssText = callButtonStyle();

    audioButton.addEventListener("click", () => {
        startOutgoingCall("audio");
    });

    const videoButton = document.createElement("button");

    videoButton.type = "button";
    videoButton.textContent = "📹 Video";
    videoButton.style.cssText = callButtonStyle();

    videoButton.addEventListener("click", () => {
        startOutgoingCall("video");
    });

    callButtons.append(audioButton, videoButton);

    header.appendChild(callButtons);


    // Main call panel

    callUi = document.createElement("section");

    callUi.id = "mingleCallPanel";

    callUi.style.cssText =
        "display:none;position:fixed;z-index:9999;inset:0;background:rgba(0,0,0,.88);color:white;padding:24px;box-sizing:border-box;align-items:center;justify-content:center;flex-direction:column;gap:14px;";

    const title = document.createElement("h2");

    title.id = "mingleCallTitle";
    title.textContent = "Mingle call";

    title.style.cssText =
        "margin:0;font:600 22px Arial,sans-serif;";

    const videoWrap = document.createElement("div");

    videoWrap.style.cssText =
        "display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap;max-width:100%;";

    const remoteVideo = document.createElement("video");

    remoteVideo.id = "mingleRemoteVideo";
    remoteVideo.autoplay = true;
    remoteVideo.playsInline = true;

    remoteVideo.style.cssText =
        "width:min(70vw,640px);max-height:55vh;background:#222;border-radius:12px;object-fit:cover;";

    const localVideo = document.createElement("video");

    localVideo.id = "mingleLocalVideo";
    localVideo.autoplay = true;
    localVideo.muted = true;
    localVideo.playsInline = true;

    localVideo.style.cssText =
        "width:min(28vw,220px);max-height:25vh;background:#333;border-radius:12px;object-fit:cover;";

    videoWrap.append(remoteVideo, localVideo);

    const controls = document.createElement("div");

    controls.style.cssText =
        "display:flex;gap:10px;flex-wrap:wrap;justify-content:center;";

    const micButton = document.createElement("button");

    micButton.type = "button";
    micButton.textContent = "🎙 Mute mic";
    micButton.style.cssText = callButtonStyle();

    micButton.addEventListener("click", toggleMicrophone);

    const cameraButton = document.createElement("button");

    cameraButton.type = "button";
    cameraButton.textContent = "📷 Turn camera off";
    cameraButton.style.cssText = callButtonStyle();

    cameraButton.addEventListener("click", toggleCamera);

    const endButton = document.createElement("button");

    endButton.type = "button";
    endButton.textContent = "End call";

    endButton.style.cssText =
        callButtonStyle() + "background:#c62828;";

    endButton.addEventListener("click", () => {
        endCall(true);
    });

    controls.append(micButton, cameraButton, endButton);

    callUi.append(title, videoWrap, controls);

    document.body.appendChild(callUi);


    // Incoming call panel

    incomingCallPanel = document.createElement("div");

    incomingCallPanel.id = "mingleIncomingCall";

    incomingCallPanel.style.cssText =
        "display:none;position:fixed;z-index:10000;right:20px;bottom:20px;max-width:calc(100vw - 40px);background:#202b3b;color:white;padding:18px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:14px Arial,sans-serif;";

    const incomingText = document.createElement("p");

    incomingText.id = "mingleIncomingText";

    incomingText.style.cssText =
        "margin:0 0 12px;";

    const acceptButton = document.createElement("button");

    acceptButton.type = "button";
    acceptButton.textContent = "Accept";

    acceptButton.style.cssText =
        callButtonStyle() + "background:#218838;margin-right:8px;";

    acceptButton.addEventListener("click", acceptIncomingCall);

    const declineButton = document.createElement("button");

    declineButton.type = "button";
    declineButton.textContent = "Decline";

    declineButton.style.cssText =
        callButtonStyle() + "background:#c62828;";

    declineButton.addEventListener("click", declineIncomingCall);

    incomingCallPanel.append(
        incomingText,
        acceptButton,
        declineButton
    );

    document.body.appendChild(incomingCallPanel);

}


// ==========================================
// 19. CALL INTERFACE HELPERS
// ==========================================

function callButtonStyle() {

    return "border:0;border-radius:9px;padding:10px 14px;background:#315efb;color:white;font-weight:600;cursor:pointer;font-size:14px;";

}


function setCallPanelVisible(
    visible,
    titleText = "Mingle call"
) {

    if (!callUi) return;

    callUi.style.display = visible ? "flex" : "none";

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

    return ref(rtdb, "calls/" + callId);

}


function getRemoteVideoElement() {

    return document.getElementById("mingleRemoteVideo");

}


function getLocalVideoElement() {

    return document.getElementById("mingleLocalVideo");

}


// ==========================================
// 20. GET MICROPHONE / CAMERA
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

    const constraints = callType === "video"

        ? {
            audio: true,
            video: {
                facingMode: "user"
            }
        }

        : {
            audio: true,
            video: false
        };

    return navigator.mediaDevices.getUserMedia(constraints);

}


// ==========================================
// 21. CREATE WEBRTC CONNECTION
// ==========================================

function createPeerConnection(callId, remoteUid) {

    peerConnection = new RTCPeerConnection(rtcConfiguration);

    remoteMediaStream = new MediaStream();

    const remoteVideo = getRemoteVideoElement();

    if (remoteVideo) {
        remoteVideo.srcObject = remoteMediaStream;
    }

    peerConnection.ontrack = (event) => {

        event.streams[0]?.getTracks().forEach(track => {

            if (
                !remoteMediaStream
                    .getTracks()
                    .some(existing => existing.id === track.id)
            ) {

                remoteMediaStream.addTrack(track);

            }

        });

        if (remoteVideo) {
            remoteVideo.play().catch(() => {});
        }

    };


    // Send local ICE candidates

    peerConnection.onicecandidate = async (event) => {

        if (!event.candidate || !currentUser) return;

        try {

            const candidateRef = push(
                ref(
                    rtdb,
                    "calls/" + callId +
                    "/candidates/" + currentUser.uid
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


    // Receive remote ICE candidates

    const remoteCandidatesRef = ref(
        rtdb,
        "calls/" + callId +
        "/candidates/" + remoteUid
    );

    if (unsubscribeRemoteCandidates) {
        unsubscribeRemoteCandidates();
    }

    unsubscribeRemoteCandidates = onChildAdded(
        remoteCandidatesRef,
        async (snapshot) => {

            if (!peerConnection || !snapshot.exists()) {
                return;
            }

            try {

                await peerConnection.addIceCandidate(
                    new RTCIceCandidate(snapshot.val())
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
// 22. START OUTGOING CALL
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

        localMediaStream = await getCallMedia(callType);

        const localVideo = getLocalVideoElement();

        if (localVideo) {

            localVideo.srcObject = localMediaStream;

            localVideo.style.display =
                callType === "video" ? "block" : "none";

        }

        const remoteVideo = getRemoteVideoElement();

        if (remoteVideo) {

            remoteVideo.style.display =
                callType === "video" ? "block" : "none";

        }

        const newCallRef = push(ref(rtdb, "calls"));

        const callId = newCallRef.key;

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

        const offer = await peerConnection.createOffer();

        await peerConnection.setLocalDescription(offer);

        activeCall = {

            id: callId,
            type: callType,
            role: "caller",
            remoteUid: currentChatUserId

        };

        await set(newCallRef, {

            callerId: currentUser.uid,
            calleeId: currentChatUserId,
            conversationId: currentConversationId,

            callType: callType,
            status: "ringing",

            offer: {
                type: offer.type,
                sdp: offer.sdp
            },

            createdAt: Date.now()

        });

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
                callType: callType,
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
            "Qo‘ng‘iroqni boshlash imkoni bo‘lmadi. Mikrofon/kamera ruxsatini va Firebase Rules sozlamalarini tekshiring.\n" +
            error.message
        );

        await endCall(false);

    }

}


// ==========================================
// 23. LISTEN FOR INCOMING CALLS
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

            if (!currentUser || activeCall) {
                return;
            }

            const invitations = snapshot.val() || {};

            const entry = Object.entries(invitations)[0];

            if (!entry) {

                incomingCallId = null;

                stopRingtone();

                setIncomingPanelVisible(false);

                return;

            }

            const [callId, invitation] = entry;

            if (incomingCallId === callId) {
                return;
            }

            incomingCallId = callId;

            const callerName =
                invitation.callType === "video"
                    ? "Incoming video call"
                    : "Incoming audio call";

            setIncomingPanelVisible(
                true,
                callerName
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
// 24. ACCEPT INCOMING CALL
// ==========================================

async function acceptIncomingCall() {

    if (
        !incomingCallId ||
        !currentUser ||
        activeCall
    ) {
        return;
    }

    const callId = incomingCallId;

    stopRingtone();

    try {

        const callSnapshot = await get(
            ref(rtdb, "calls/" + callId)
        );

        if (!callSnapshot.exists()) {
            throw new Error("Call no longer exists.");
        }

        const call = callSnapshot.val();

        if (
            call.calleeId !== currentUser.uid ||
            call.status !== "ringing"
        ) {

            throw new Error(
                "This call is no longer available."
            );

        }

        createCallInterface();

        localMediaStream = await getCallMedia(
            call.callType
        );

        const localVideo = getLocalVideoElement();

        if (localVideo) {

            localVideo.srcObject = localMediaStream;

            localVideo.style.display =
                call.callType === "video"
                    ? "block"
                    : "none";

        }

        const remoteVideo = getRemoteVideoElement();

        if (remoteVideo) {

            remoteVideo.style.display =
                call.callType === "video"
                    ? "block"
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

        const answer = await peerConnection.createAnswer();

        await peerConnection.setLocalDescription(answer);

        activeCall = {

            id: callId,
            type: call.callType,
            role: "callee",
            remoteUid: call.callerId

        };

        await update(
            getCallRef(callId),
            {

                answer: {
                    type: answer.type,
                    sdp: answer.sdp
                },

                status: "accepted",
                acceptedAt: Date.now()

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

        setIncomingPanelVisible(false);

        setCallPanelVisible(
            true,
            call.callType === "video"
                ? "Video call connected"
                : "Audio call connected"
        );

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
// 25. DECLINE INCOMING CALL
// ==========================================

async function declineIncomingCall() {

    if (!incomingCallId) {
        return;
    }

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
// 26. WATCH ACTIVE CALL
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
            ) {
                return;
            }

            const call = snapshot.val();

            if (
                call.status === "declined" ||
                call.status === "ended" ||
                call.status === "missed"
            ) {

                const message =
                    call.status === "declined"
                        ? "Call declined"
                        : "Call ended";

                setCallPanelVisible(false);

                alert(message);

                await endCall(false);

                return;

            }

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

                    setCallPanelVisible(
                        true,
                        activeCall.type === "video"
                            ? "Video call connected"
                            : "Audio call connected"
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
// 27. END CALL
// ==========================================

async function endCall(notifyRemote = true) {

    const oldCall = activeCall;

    const callId = oldCall?.id;

    stopRingtone();

    activeCall = null;
    incomingCallId = null;

    if (unsubscribeCallState) {

        unsubscribeCallState();

        unsubscribeCallState = null;

    }

    if (unsubscribeRemoteCandidates) {

        unsubscribeRemoteCandidates();

        unsubscribeRemoteCandidates = null;

    }

    if (notifyRemote && callId) {

        try {

            await update(
                getCallRef(callId),
                {
                    status: "ended",
                    endedAt: Date.now()
                }
            );

            if (
                currentUser &&
                oldCall?.remoteUid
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

        } catch (error) {

            console.error(
                "Could not notify other participant:",
                error
            );

        }

    }

    if (peerConnection) {

        peerConnection.ontrack = null;
        peerConnection.onicecandidate = null;

        peerConnection.close();

        peerConnection = null;

    }

    if (localMediaStream) {

        localMediaStream.getTracks().forEach(track => {
            track.stop();
        });

        localMediaStream = null;

    }

    if (remoteMediaStream) {

        remoteMediaStream.getTracks().forEach(track => {
            track.stop();
        });

        remoteMediaStream = null;

    }

    const localVideo = getLocalVideoElement();

    const remoteVideo = getRemoteVideoElement();

    if (localVideo) {
        localVideo.srcObject = null;
    }

    if (remoteVideo) {
        remoteVideo.srcObject = null;
    }

    setCallPanelVisible(false);

    setIncomingPanelVisible(false);

}


// ==========================================
// 28. MICROPHONE CONTROL
// ==========================================

function toggleMicrophone() {

    if (!localMediaStream) {
        return;
    }

    const audioTracks =
        localMediaStream.getAudioTracks();

    if (!audioTracks.length) {
        return;
    }

    const enabled = !audioTracks[0].enabled;

    audioTracks.forEach(track => {
        track.enabled = enabled;
    });

    const button = [
        ...callUi.querySelectorAll("button")
    ].find(item => item.textContent.includes("mic"));

    if (button) {

        button.textContent = enabled
            ? "🎙 Mute mic"
            : "🎙 Unmute mic";

    }

}


// ==========================================
// 29. CAMERA CONTROL
// ==========================================

function toggleCamera() {

    if (!localMediaStream) {
        return;
    }

    const videoTracks =
        localMediaStream.getVideoTracks();

    if (!videoTracks.length) {
        return;
    }

    const enabled = !videoTracks[0].enabled;

    videoTracks.forEach(track => {
        track.enabled = enabled;
    });

    const button = [
        ...callUi.querySelectorAll("button")
    ].find(item => item.textContent.includes("camera"));

    if (button) {

        button.textContent = enabled
            ? "📷 Turn camera off"
            : "📷 Turn camera on";

    }

}


// ==========================================
// 30. INITIALIZE CALL INTERFACE
// ==========================================

createCallInterface();

console.log("MINGLE: Audio, video and ringtone systems loaded.");
