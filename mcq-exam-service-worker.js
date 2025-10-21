const CACHE_NAME = 'exam-platform-v1';
const STATIC_CACHE_URLS = [
    './',
    './index.html',
    './manifest.json'
];

// Install event - cache static resources
self.addEventListener('install', event => {
    console.log('Service Worker installing...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                console.log('Caching static resources');
                return cache.addAll(STATIC_CACHE_URLS);
            })
            .then(() => {
                console.log('Static resources cached successfully');
                return self.skipWaiting();
            })
            .catch(error => {
                console.error('Failed to cache static resources:', error);
            })
    );
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
    console.log('Service Worker activating...');
    event.waitUntil(
        caches.keys()
            .then(cacheNames => {
                return Promise.all(
                    cacheNames.map(cacheName => {
                        if (cacheName !== CACHE_NAME) {
                            console.log('Deleting old cache:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
            .then(() => {
                console.log('Service Worker activated');
                return self.clients.claim();
            })
    );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', event => {
    // Skip cross-origin requests
    if (!event.request.url.startsWith(self.location.origin)) {
        return;
    }

    event.respondWith(
        caches.match(event.request)
            .then(cachedResponse => {
                if (cachedResponse) {
                    console.log('Serving from cache:', event.request.url);
                    return cachedResponse;
                }

                console.log('Fetching from network:', event.request.url);
                return fetch(event.request)
                    .then(response => {
                        // Check if response is valid
                        if (!response || response.status !== 200 || response.type !== 'basic') {
                            return response;
                        }

                        // Clone response for caching
                        const responseToCache = response.clone();

                        // Cache successful responses
                        caches.open(CACHE_NAME)
                            .then(cache => {
                                cache.put(event.request, responseToCache);
                            });

                        return response;
                    });
            })
            .catch(error => {
                console.error('Fetch failed:', error);

                // Return offline page for navigation requests
                if (event.request.destination === 'document') {
                    return caches.match('./index.html');
                }

                // For other requests, you could return a default response
                return new Response('Offline - Content not available', {
                    status: 503,
                    statusText: 'Service Unavailable',
                    headers: new Headers({
                        'Content-Type': 'text/plain'
                    })
                });
            })
    );
});

// Handle background sync for exam submissions
self.addEventListener('sync', event => {
    if (event.tag === 'exam-submission') {
        event.waitUntil(syncExamData());
    }
});

// Background sync function
async function syncExamData() {
    try {
        // Get pending exam data from IndexedDB
        const examData = await getStoredExamData();

        if (examData) {
            // Send to server when online
            const response = await fetch('/api/submit-exam', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(examData)
            });

            if (response.ok) {
                // Clear stored data after successful submission
                await clearStoredExamData();
                console.log('Exam data synced successfully');
            }
        }
    } catch (error) {
        console.error('Background sync failed:', error);
    }
}

// Helper functions for IndexedDB operations
async function getStoredExamData() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ExamPlatformDB', 1);

        request.onerror = () => reject(request.error);

        request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction(['examData'], 'readonly');
            const store = transaction.objectStore('examData');
            const getRequest = store.get('pendingSubmission');

            getRequest.onsuccess = () => resolve(getRequest.result);
            getRequest.onerror = () => reject(getRequest.error);
        };

        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains('examData')) {
                db.createObjectStore('examData');
            }
        };
    });
}

async function clearStoredExamData() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ExamPlatformDB', 1);

        request.onerror = () => reject(request.error);

        request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction(['examData'], 'readwrite');
            const store = transaction.objectStore('examData');
            const deleteRequest = store.delete('pendingSubmission');

            deleteRequest.onsuccess = () => resolve();
            deleteRequest.onerror = () => reject(deleteRequest.error);
        };
    });
}

// Handle push notifications (if needed for exam reminders)
self.addEventListener('push', event => {
    const options = {
        body: event.data ? event.data.text() : 'Exam reminder',
        icon: './manifest.json',
        badge: './manifest.json',
        vibrate: [200, 100, 200],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: 1
        },
        actions: [
            {
                action: 'explore',
                title: 'Start Exam',
                icon: './manifest.json'
            },
            {
                action: 'close',
                title: 'Close',
                icon: './manifest.json'
            }
        ]
    };

    event.waitUntil(
        self.registration.showNotification('Exam Platform', options)
    );
});

// Handle notification clicks
self.addEventListener('notificationclick', event => {
    event.notification.close();

    if (event.action === 'explore') {
        // Open or focus the app
        event.waitUntil(
            clients.matchAll()
                .then(clientList => {
                    if (clientList.length > 0) {
                        return clientList[0].focus();
                    }
                    return clients.openWindow('./');
                })
        );
    }
});

console.log('Service Worker loaded');