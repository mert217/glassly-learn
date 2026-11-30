// The application requires an internet connection for learner data and AI.
// Do not cache API responses or any other learner's private information.
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",()=>{});
