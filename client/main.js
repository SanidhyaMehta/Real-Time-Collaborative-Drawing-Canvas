
// Track whether modules are initialized
let modulesInitialized = false;

// Store username entered by user
let username = '';

// Store list of other users in the room
let otherUsers = [];

let lastCursorSendTime = 0; // This is for throttling cursor updates
const CURSOR_SEND_THROTTLE_MS = 100; // Send cursor updates max 10 times per second

// INITIALIZATION

function initializeApp() {
    console.log(' INTERACTIVE DIAGRAMMING PLATFORM  ');
    console.log('  Initializing Application...  ');

    console.log('Initializing Canvas Manager.');
    const canvasSuccess = CanvasManager.init(); // First initialize canvas
    if (!canvasSuccess) {
        console.error(' Failed to initialize Canvas Manager');
        return;
    }
    console.log('Canvas Manager ready\n');

    console.log('Initializing WebSocket Manager with username:', username);

    const urlParams = new URLSearchParams(window.location.search); // get room URL parameter
    const room = urlParams.get('room') || 'default';

    const wsSuccess = WebSocketManager.init(window.location.origin, room, username); // Pass username!
    if (!wsSuccess) {
        console.error(' Failed to initialize WebSocket Manager');
        return;
    }
    console.log('WebSocket Manager ready\n');

    // Wire up callbacks
    console.log(' Wiring up module callbacks..');
    setupCallbacks();
    console.log('Callbacks configured\n');

    // Set UI event listeners
    console.log(' Setting up UI event listeners...');
    setupUIEventListeners();
    console.log('UI event listeners is ready\n');

    // Mark as initialized
    modulesInitialized = true;
    console.log('Application initialized successfully!');
}


// CALLBACK CONFIGURATION

function setupCallbacks() {
    // When user finishes drawing, send to server
    window.onLocalDrawingComplete = function (operation) { //

        const currentUser = WebSocketManager.getCurrentUser(); // get current user info
        operation.userId = currentUser.userId;

        // Send to server via WebSocket
        WebSocketManager.sendDrawingOperation(operation); // global function called by canvas module

        console.log('Local drawing sent to server');
    };

    WebSocketManager.setCallbacks({
        onConnect: function () {
            console.log(' Connected! Waiting for initial state sync...'); // This handle connections
            updateRoomInfo();
        },

        onDisconnect: function (reason) {
            console.warn(`Disconnected: ${reason}`);
        },

        // This Handle user management
        onUserList: function (users) {
            const currentUser = WebSocketManager.getCurrentUser(); // store users
            otherUsers = users.filter(u => u.userId !== currentUser.userId);
            updateUserList(users);

            console.log(` User list updated: ${users.length} total user(s)`);
        },

        onUserJoined: function (data) {
            console.log(`${data.username} (${data.userId.substring(0, 8)}...) joined the room`);

            // Request updated user list from server
            WebSocketManager.getSocket().emit('requestUserList');

            showNotification(`${data.username} joined`, 'info');
        },

        onUserLeft: function (data) {
            console.log(`${data.userId.substring(0, 8)}... left the room`);

            removeUserCursor(data.userId); // remove cursor indicator

            // Request updated user list from server
            WebSocketManager.getSocket().emit('requestUserList');

            showNotification('User left', 'info');
        },

        // Handle drawing operations from other users
        onDrawingOperation: function (operation) {
            console.log('← Drawing received from remote user, rendering...');
            const currentUser = WebSocketManager.getCurrentUser(); // check previous user
            if (operation.userId === currentUser.userId) {
                console.log('  (Skipping - this is our own operation echoed back)');
                return;
            }

            CanvasManager.drawRemoteOperation(operation);    // Draw the remote operation on canvas
            console.log('Remote drawing rendered on canvas');
        },

        // Handle undo/redo from other users
        onUndo: function (data) {
            console.log(`Undo triggered by ${data.triggeredBy.substring(0, 8)}...`);
            const currentUser = WebSocketManager.getCurrentUser(); // fresh state from server
            const isOwnUndo = data.triggeredBy === currentUser.userId;

            if (!isOwnUndo) {
                showNotification('Undo performed by another user', 'info');
            }

            // Request full state sync from server
            WebSocketManager.getSocket().emit('requestSync');
        },

        onRedo: function (data) {
            console.log(`Redo triggered by ${data.triggeredBy.substring(0, 8)}...`);
            const currentUser = WebSocketManager.getCurrentUser();
            const isOwnRedo = data.triggeredBy === currentUser.userId;

            if (!isOwnRedo) {
                showNotification('Redo performed by another user', 'info');
            }

            // Request full state sync from server
            WebSocketManager.getSocket().emit('requestSync');
        },

        onClearCanvas: function (data) {
            console.log(`Clear canvas triggered by ${data.username}`);

            // Check if this was triggered by current user
            const currentUser = WebSocketManager.getCurrentUser();
            const isOwnClear = data.triggeredBy === currentUser.userId;

            if (!isOwnClear) {
                // Another user cleared the canvas
                CanvasManager.clearCanvas(true);
                showNotification(`Canvas cleared by ${data.username}`, 'info');
            }
        },

        onSyncState: function (operations) {
            console.log('Received full state, reconstructing canvas..');
            CanvasManager.clearCanvas(true); // Clear history too

            // Draw each operation
            operations.forEach(op => {
                CanvasManager.drawRemoteOperation(op);
            });

            console.log('Canvas synchronized with server state');
        },

        // Handle cursor updates from other users
        onCursorUpdate: function (data) {
            const user = otherUsers.find(u => u.userId === data.userId); // find new user
            if (user) {
                user.cursorX = data.x;
                user.cursorY = data.y;
                updateUserCursor(user);
            }
        }
    });
}

// UI EVENT
function setupUIEventListeners() {
    const brushBtn = document.getElementById('brushTool');
    if (brushBtn) {
        brushBtn.addEventListener('click', () => {
            CanvasManager.setTool('brush');
            setActiveToolButton('brushTool');
        });
    }

    // Eraser tool button
    const eraserBtn = document.getElementById('eraserTool');
    if (eraserBtn) {
        eraserBtn.addEventListener('click', () => {
            CanvasManager.setTool('eraser');
            setActiveToolButton('eraserTool');
        });
    }

    // Color picker
    const colorPicker = document.getElementById('colorPicker');
    if (colorPicker) {
        colorPicker.addEventListener('input', (e) => {
            const color = e.target.value;
            CanvasManager.setColor(color);

            // Update the color display text
            const colorDisplay = document.getElementById('colorDisplay');
            if (colorDisplay) {
                colorDisplay.textContent = color;
            }

            console.log(` Color changed to: ${color}`);
        });
    }

    // Stroke width slider
    const widthSlider = document.getElementById('strokeWidth');
    const widthValue = document.getElementById('strokeWidthValue'); // Fixed: was 'widthValue'
    if (widthSlider) {
        widthSlider.addEventListener('input', (e) => {
            const width = parseInt(e.target.value);
            CanvasManager.setWidth(width);
            if (widthValue) {
                widthValue.textContent = width;
            }
        });
    }


    // Clear canvas button
    const clearBtn = document.getElementById('clearBtn'); // Fixed: was 'clearCanvas'
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (confirm('Clear the entire canvas? This will clear for all users!')) {
                // Clear locally
                CanvasManager.clearCanvas(true);

                // Broadcast to all other users via server
                WebSocketManager.sendClearCanvas();

                console.log('Canvas cleared locally and broadcast to server');
            }
        });
    }

    // Undo button
    const undoBtn = document.getElementById('undoBtn');
    if (undoBtn) {
        undoBtn.addEventListener('click', () => {
            WebSocketManager.sendUndo();
            console.log('→ Undo request sent to server');
        });
    }

    // Redo button
    const redoBtn = document.getElementById('redoBtn');
    if (redoBtn) {
        redoBtn.addEventListener('click', () => {
            WebSocketManager.sendRedo();
            console.log('→ Redo request sent to server');
        });
    }

    const canvas = document.getElementById('drawingCanvas'); // It is for cursor tracking
    if (canvas) {
        canvas.addEventListener('mousemove', (e) => {
            const now = performance.now(); // this will throttle cursor updates
            if (now - lastCursorSendTime < CURSOR_SEND_THROTTLE_MS) {
                return; // Too soon since last update
            }
            lastCursorSendTime = now;

            // Get canvas bounding rect for coordinate conversion
            const rect = canvas.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100; // Percentage
            const y = ((e.clientY - rect.top) / rect.height) * 100; // Percentage

            // Send cursor position to server
            WebSocketManager.sendCursorPosition(x, y);
        });

        canvas.addEventListener('mouseleave', () => {  // this will stop showing the cursor indicator
        });
    }

    console.log('UI event listeners attached');
}

// UI UPDATE

function updateUserList(users) {
    const userListElement = document.getElementById('userList');
    if (!userListElement) return;

    // Clear existing list
    userListElement.innerHTML = '';

    // Get current user ID to mark ourselves
    const currentUser = WebSocketManager.getCurrentUser();

    // Add each user to the list
    users.forEach(user => {
        const userItem = document.createElement('li');

        // Color indicator dot
        const colorDot = document.createElement('span');
        colorDot.className = 'user-color';
        colorDot.style.backgroundColor = user.color;
        console.log(`→ User ${user.userId.substring(0, 12)}...: Color = ${user.color}`);

        const userName = document.createElement('span');

        userName.className = 'user-name';

        // Check if this is the current user
        const isCurrentUser = user.userId === currentUser.userId;

        // Display actual username
        userName.textContent = isCurrentUser ? `You (${user.username})` : user.username;

        if (isCurrentUser) {
            userItem.classList.add('current-user');
            console.log('Current user highlighted with "current-user" class');
        }

        // Assemble the user item: dot + name
        userItem.appendChild(colorDot);
        userItem.appendChild(userName);

        // Add it to the user list
        userListElement.appendChild(userItem);
    });

    // Update the count
    updateRoomInfo();
}

function updateRoomInfo() {
    const currentUser = WebSocketManager.getCurrentUser();
    const roomNameElement = document.getElementById('roomName');
    const userCountElement = document.getElementById('userCount');

    if (roomNameElement) {
        roomNameElement.textContent = currentUser.room;
    }

    if (userCountElement) {
        const totalUsers = otherUsers.length + 1; // +1 for current user
        userCountElement.textContent = `${totalUsers} user${totalUsers !== 1 ? 's' : ''}`;
    }
}

function setActiveToolButton(toolId) {
    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.classList.remove('active');
    });

    // Add active class to selected tool
    const activeBtn = document.getElementById(toolId);
    if (activeBtn) {
        activeBtn.classList.add('active');
    }
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;

    // Add it to body
    document.body.appendChild(notification);

    setTimeout(() => {
        notification.classList.add('show');
    }, 10);

    // Remove it after 3 seconds
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}


function updateUserCursor(user) {
    // Get canvas container for positioning
    const canvasContainer = document.querySelector('.canvas-container');
    if (!canvasContainer) return;

    // Check if cursor has valid coordinates
    if (user.cursorX === undefined || user.cursorY === undefined) {
        return;
    }

    // Find existing cursor element or create new one
    const cursorId = `cursor-${user.userId}`;
    let cursorElement = document.getElementById(cursorId);

    if (!cursorElement) {
        // Create new cursor element
        cursorElement = document.createElement('div');
        cursorElement.id = cursorId;
        cursorElement.className = 'user-cursor';

        // Create cursor dot
        const dot = document.createElement('div');
        dot.className = 'cursor-dot';
        dot.style.backgroundColor = user.color;

        // Create user label
        const label = document.createElement('div');
        label.className = 'cursor-label';

        // Display actual username
        label.textContent = user.username;
        label.style.backgroundColor = user.color;

        // Assemble cursor
        cursorElement.appendChild(dot);
        cursorElement.appendChild(label);
        canvasContainer.appendChild(cursorElement);

        console.log(`→ Created cursor indicator for ${user.userId.substring(0, 8)}...`);
    }

    // Update cursor position (convert percentage to pixels)
    cursorElement.style.left = `${user.cursorX}%`; // update cursor position from percentage to pixels
    cursorElement.style.top = `${user.cursorY}%`;

    // Make cursor visible
    cursorElement.style.display = 'block';
}


function removeUserCursor(userId) {
    const cursorId = `cursor-${userId}`;
    const cursorElement = document.getElementById(cursorId);

    if (cursorElement) {
        cursorElement.remove();
        console.log(`→ Removed cursor indicator for ${userId.substring(0, 8)}...`);
    }
}


function initializeCursorTracking() {
    // This is automatically handled by onUserLeft callback

    console.log('Cursor tracking initialized');
}


function setupCanvasIntegration() {
    console.log('Canvas integration ready');
}


function showWelcomeBanner() {
    const banner = document.getElementById('welcomeBanner');
    const input = document.getElementById('usernameInput');
    const joinBtn = document.getElementById('joinButton');

    if (!banner || !input || !joinBtn) {
        console.error('Welcome banner elements not found!');
        return;
    }

    setTimeout(() => input.focus(), 100);

    joinBtn.addEventListener('click', handleJoinCanvas);

    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleJoinCanvas();
        }
    });
}

function handleJoinCanvas() {
    const input = document.getElementById('usernameInput');
    const banner = document.getElementById('welcomeBanner');

    // Get username from input (trim whitespace)
    username = input.value.trim();

    // Validating username
    if (!username || username.length === 0) {
        input.style.animation = 'shake 0.5s';
        setTimeout(() => {
            input.style.animation = '';
        }, 500);
        input.focus();
        return;
    }

    console.log(`Username entered: ${username}`);

    banner.classList.add('hiding');  // hide the banner

    setTimeout(() => {
        banner.style.display = 'none';
        initializeApp();
    }, 500);
}

const styleSheet = document.createElement('style'); // Adding CSS dynamically
styleSheet.textContent = `
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  10%, 30%, 50%, 70%, 90% { transform: translateX(-10px); }
  20%, 40%, 60%, 80% { transform: translateX(10px); }
}
`;
document.head.appendChild(styleSheet);

// AUTO-INITIALIZATION

document.addEventListener('DOMContentLoaded', function () {
    console.log('main.js - Application Coordinator loaded');
    console.log(' Showing welcome banner...\n');
    showWelcomeBanner();
});


// Catch any uncaught errors and log them
window.addEventListener('error', function (e) {
    console.error('UNCAUGHT ERROR');
    console.error('Message:', e.message);
    console.error('File:', e.filename);
    console.error('Line:', e.lineno);
});

console.log('main.js loaded - waiting for DOMContentLoaded');
