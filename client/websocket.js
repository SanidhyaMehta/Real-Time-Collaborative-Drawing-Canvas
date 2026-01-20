// websocket.js - WebSocket Communication Module


const WebSocketManager = (function () {

    // Socket.IO client instance
    let socket = null;

    // Connection state flag
    let isConnected = false;

    // Current user information (received from server on connect)
    let currentUser = {
        userId: null,
        color: null,
        room: 'default'
    };

    // Callback functions for various events
    let callbacks = {
        onConnect: null,           // Called when connected to server
        onDisconnect: null,        // Called when disconnected from server
        onUserJoined: null,        // Called when another user joins
        onUserLeft: null,          // Called when another user leaves
        onUserList: null,          // Called with list of all users
        onDrawingOperation: null,  // Called when receiving drawing from another user
        onUndo: null,              // Called when undo triggered
        onRedo: null,              // Called when redo triggered
        onClearCanvas: null,       // Called when canvas is cleared
        onSyncState: null,         // Called with full state on reconnect
        onCursorUpdate: null       // Called with other users' cursor positions
    };

    // INITIALIZE IT

    function init(serverUrl = window.location.origin, room = 'default', username = 'Anonymous') {
        if (typeof io === 'undefined') { // check if socket.io library is loaded
            console.error('✗ Socket.IO client library not loaded!');
            console.error('  Make sure <script src="/socket.io/socket.io.js"></script> is included');
            return false;
        }

        // Store the room we're joining
        currentUser.room = room;

        // Connect to Socket.IO server with room AND username
        socket = io(serverUrl, {
            query: {
                room: room,
                username: username  // Send username to server!
            },
            transports: ['websocket', 'polling'], // Trying WebSocket first, fallback to polling
            reconnection: true,                    // Enable automatic reconnection
            reconnectionDelay: 1000,               // Wait for 1s 
            reconnectionDelayMax: 5000,            // Max 5s between reconnect attempts
            reconnectionAttempts: Infinity         // Keep trying to reconnect
        });

        setupEventListeners();

        console.log('✓ WebSocket Manager initialized');
        console.log(`  Connecting to: ${serverUrl}`);
        console.log(`  Room: ${room}`);
        console.log(`  Username: ${username}`);

        return true;
    }

    //  THIS IS EVENT LISTENERS - Receiving events from server


    function setupEventListeners() {

        socket.on('connect', () => {   // Connect events
            isConnected = true;

            console.log(' CONNECTED TO SERVER  ║');
            console.log(` Socket ID: ${socket.id}`);
            console.log(`  Room: ${currentUser.room}`);

            // Update UI connection status
            updateConnectionStatus('connected');

            // Calling user-defined callback
            if (callbacks.onConnect) {
                callbacks.onConnect();
            }
        });

        socket.on('disconnect', (reason) => {
            isConnected = false;

            console.log(' DISCONNECTED FROM SERVER  ');
            console.log(`Reason: ${reason}`);

            updateConnectionStatus('disconnected');

            // Calling user-defined callback
            if (callbacks.onDisconnect) {
                callbacks.onDisconnect(reason);
            }
        });

        socket.on('reconnect_attempt', (attemptNumber) => {
            console.log(`Reconnecting... (attempt ${attemptNumber})`);
            updateConnectionStatus('connecting');
        });

        socket.on('reconnect', (attemptNumber) => {
            console.log(`✓ Reconnected after ${attemptNumber} attempt(s)`);
            updateConnectionStatus('connected');
        });


        socket.on('user:self', (data) => {
            currentUser.userId = data.userId;
            currentUser.color = data.color;
            currentUser.room = data.room;

            console.log('→ User info received from server');
            console.log(`  User ID: ${data.userId.substring(0, 12)}...`);
            console.log(`  Assigned color: ${data.color}`);
            console.log(`  Room: ${data.room}\n`);
        });

        socket.on('user:list', (users) => {
            console.log(`→ User list received: ${users.length} user(s) in room`);

            // Calling user-defined callback to update UI
            if (callbacks.onUserList) {
                callbacks.onUserList(users);
            }
        });

        socket.on('user:joined', (data) => {
            console.log(`✓ User joined: ${data.userId.substring(0, 12)}... (${data.color})`);

            // Calling user-defined callback
            if (callbacks.onUserJoined) {
                callbacks.onUserJoined(data);
            }
        });

        socket.on('user:left', (data) => {
            console.log(`✗ User left: ${data.userId.substring(0, 12)}...`);

            // Call user-defined callback
            if (callbacks.onUserLeft) {
                callbacks.onUserLeft(data);
            }
        });

        // Drawing Events
        socket.on('drawing:operation', (operation) => {
            console.log(`← Received drawing from ${operation.userId.substring(0, 8)}...`);
            console.log(`  Type: ${operation.type}, Points: ${operation.points.length}`);

            // Call user-defined callback to draw on canvas
            if (callbacks.onDrawingOperation) {
                callbacks.onDrawingOperation(operation);
            }
        });

        //  THIS IS ABOUT UNDO/REDO EVENTS

        socket.on('undo:operation', (data) => {
            console.log(`← Undo triggered by ${data.triggeredBy.substring(0, 8)}...`);

            // Call user-defined callback
            if (callbacks.onUndo) {
                callbacks.onUndo(data);
            }
        });

        socket.on('redo:operation', (data) => {
            console.log(`← Redo triggered by ${data.triggeredBy.substring(0, 8)}...`);

            // Call user-defined callback
            if (callbacks.onRedo) {
                callbacks.onRedo(data);
            }
        });

        // Canvas clear event
        socket.on('canvas:clear', (data) => {
            console.log(`← Canvas cleared by ${data.triggeredBy.substring(0, 8)}...`);

            // Call user-defined callback
            if (callbacks.onClearCanvas) {
                callbacks.onClearCanvas(data);
            }
        });

        // THIS IS ABOUT STATE SYNCHRONIZATION EVENTS

        socket.on('sync:state', (data) => {
            console.log('Received full state from server');
            console.log(`  Operations to sync: ${data.operations.length}`);

            // Call user-defined callback to replay all operations
            if (callbacks.onSyncState) {
                callbacks.onSyncState(data.operations);
            }
        });


        socket.on('cursor:update', (data) => {
            // Call user-defined callback to update cursor display
            if (callbacks.onCursorUpdate) {
                callbacks.onCursorUpdate(data);
            }
        });

        console.log('All event listeners registered');
    }


    function sendDrawingOperation(operation) {
        if (!isConnected) {
            console.warn('Cannot send drawing - not connected to server');
            return;
        }

        // Emit drawing event to server
        socket.emit('drawing:operation', operation);

        console.log(` Sent drawing operation to server`);
        console.log(`  Type: ${operation.type}, Points: ${operation.points.length}`);
    }


    function sendUndo() {
        if (!isConnected) {
            console.warn('Cannot send undo - not connected to server');
            return;
        }

        socket.emit('undo');
        console.log('Sent undo request to server');
    }

    function sendRedo() {
        if (!isConnected) {
            console.warn('Cannot send redo - not connected to server');
            return;
        }

        socket.emit('redo');
        console.log('Sent redo request to server');
    }

    function sendClearCanvas() {
        if (!isConnected) {
            console.warn('Cannot send clear canvas - not connected to server');
            return;
        }

        socket.emit('canvas:clear');
        console.log('Sent clear canvas request to server');
    }

    function sendCursorPosition(x, y) {
        if (!isConnected) {
            return; // Silently ignore if not connected
        }

        socket.emit('cursor:move', { x, y });
    }

    function updateConnectionStatus(status) {
        const statusElement = document.getElementById('connectionStatus');
        const statusDot = statusElement?.querySelector('.status-dot');
        const statusText = statusElement?.querySelector('.status-text');

        if (!statusElement) return;

        // Remove all status classes
        statusDot?.classList.remove('connected', 'disconnected');

        // Update based on status
        if (status === 'connected') {
            statusDot?.classList.add('connected');
            statusText.textContent = 'Connected';
        } else if (status === 'disconnected') {
            statusDot?.classList.add('disconnected');
            statusText.textContent = 'Disconnected';
        } else if (status === 'connecting') {
            statusText.textContent = 'Connecting...';
        }
    }


    return {
        init: init,

        // Event emitters (sending to server)
        sendDrawingOperation: sendDrawingOperation,
        sendUndo: sendUndo,
        sendRedo: sendRedo,
        sendClearCanvas: sendClearCanvas,  // Add clear canvas
        sendCursorPosition: sendCursorPosition,

        // Callback setters (for receiving from server)
        setCallbacks: function (newCallbacks) {
            callbacks = { ...callbacks, ...newCallbacks };
        },

        // State getters
        isConnected: function () {
            return isConnected;
        },

        getCurrentUser: function () {
            return currentUser;
        },

        getSocket: function () {
            return socket;
        }
    };
})();

// Wait for DOM to be fully loaded
document.addEventListener('DOMContentLoaded', function () {
    console.log('websocket.js - WebSocket Manager loaded (waiting for main.js to initialize)');
});
