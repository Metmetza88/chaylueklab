// No caching of customer data, API responses or authenticated screens.
self.addEventListener("install",()=>self.skipWaiting())
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()))
