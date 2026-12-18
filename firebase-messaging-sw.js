
importScripts(
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js"
);

// MINGLE FIREBASE CONFIGURATION
firebase.initializeApp({
  apiKey: "AIzaSyBWfg0Qs3YrXLTdZWUB-5c_P4NgPTaXl44",
  authDomain: "mingle-5.firebaseapp.com",
  projectId: "mingle-5",
  storageBucket: "mingle-5.firebasestorage.app",
  messagingSenderId: "466995959122",
  appId: "1:466995959122:web:24210de7c7206c80ba568b",
  measurementId: "G-1J9ETMC7KL"
});

const messaging = firebase.messaging();

// BACKGROUND NOTIFICATIONS
messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};

  const title = data.title || "Mingle";
  const options = {
    body: data.body || "You have a new notification.",
    data: {
      url: data.url || "https://raxmadjanovi-pixel.github.io/Mingle/chat.html"
    },
    tag: data.type === "call"
      ? "mingle-call-" + (data.callId || "")
      : "mingle-message-" + (data.conversationId || ""),
    renotify: true,
    requireInteraction: data.type === "call"
  };

  return self.registration.showNotification(title, options);
});

// WHEN USER CLICKS A NOTIFICATION
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl =
    event.notification.data?.url ||
    "https://raxmadjanovi-pixel.github.io/Mingle/chat.html";

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          return client.focus().then(() => {
            if ("navigate" in client) {
              return client.navigate(targetUrl);
            }
          });
        }
      }

      return clients.openWindow(targetUrl);
    })
  );
});
