
const express = require('express'); 
const http = require('http'); 
const { Server } = require('socket.io'); 
const path = require('path'); 

const RoomManager = require('./rooms'); 
const DrawingState = require('./drawing-state');
// SERVER CONFIGURATION

const PORT = process.env.PORT || 3000;

// Create Express application instance
const app = express();

// Create HTTP server using Express app
const server = http.createServer(app);

// Create Socket.io instance attached to the HTTP server
const io = new Server(server, {
    cors: {
        origin: process.env.CORS_ORIGIN || "*",  // Allow all origins in dev, specific in production
        methods: ["GET", "POST"], // Allowed HTTP methods
        credentials: true
    },
    transports: ['websocket', 'polling'],  // Support both for maximum compatibility
    allowEIO3: true  // Backwards compatibility
});

// Initialize the room manager to handle multiple drawing rooms
const roomManager = new RoomManager();

// EXPRESS MIDDLEWARE & ROUTES

app.use(express.static(path.join(__dirname, '../client')));

// Route for the root URL - serve the main HTML page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/index.html'));
    console.log('→ Client requested main page');
});

// SOCKET.IO CONNECTION HANDLING

io.on('connection', (socket) => {
    const userId = generateUserId(); // get the unique id

    const userColor = generateRandomColor();

    const roomId = socket.handshake.query.room || 'default';

    const username = socket.handshake.query.username || 'Anonymous';

    const user = {
        userId: userId,
        color: userColor,
        username: username,  // Store username!
        socketId: socket.id
    };

    // Add user to the specified room
    roomManager.addUserToRoom(roomId, user);

    // Join the Socket.io room (for targeted broadcasting)
    socket.join(roomId);

    // Logging the connection
    console.log(` User connected: ${username} (${userId.substring(0, 8)}...)`);
    console.log(`  Socket ID: ${socket.id}`);
    console.log(`  Room: "${roomId}"`);
    console.log(`  Assigned color: ${userColor}`);
    console.log(`  Users in room: ${roomManager.getRoomUsers(roomId).length}`);

    // Send user their own info
    socket.emit('user:self', {
        userId: userId,
        color: userColor,
        username: username,  // Send username back to client
        room: roomId
    });

    // Send current user list to the new user
    const roomUsers = roomManager.getRoomUsers(roomId);
    socket.emit('user:list', roomUsers.map(u => ({
        userId: u.userId,
        color: u.color,
        username: u.username  // Include username in user list
    })));

    // Notify all other users in the room about the new user
    socket.to(roomId).emit('user:joined', {
        userId: userId,
        color: userColor,
        username: username  // Broadcast username to others
    });

    // Send the complete drawing state to the new user (for synchronization)
    const roomState = roomManager.getRoomState(roomId);
    const activeOperations = roomState.getActiveOperations();
    socket.emit('sync:state', {
        operations: activeOperations
    });
    console.log(`→ Sent ${activeOperations.length} operations to new user for sync`);

    socket.on('drawing:operation', (data) => {
        const state = roomManager.getRoomState(roomId);

        if (!state) {
            console.log(`✗ Error: Room "${roomId}" not found`);
            return;
        }

        const operation = {
            id: generateOperationId(), 
            userId: userId, 
            type: data.type, 
            points: data.points, 
            color: data.color, 
            width: data.width, 
            timestamp: Date.now() 
        };

        // Add operation to the room's state
        state.addOperation(operation);

        socket.to(roomId).emit('drawing:operation', operation);

        console.log(`→ Drawing operation from ${userId.substring(0, 8)}... (${data.points.length} points)`);
    });


    socket.on('undo', () => {
        // Get the room state
        const state = roomManager.getRoomState(roomId);

        if (!state) {
            console.log(`✗ Error: Room "${roomId}" not found for undo`);
            return;
        }

        // Perform undo on the shared state
        const undonOperation = state.undoLast();

        if (undonOperation) {
            io.to(roomId).emit('undo:operation', {  // Broadcast to ALL users in the room
                operationId: undonOperation.id,
                triggeredBy: userId
            });

            console.log(`← Undo triggered by ${userId.substring(0, 8)}...`);
        } else {
            // Nothing to undo, notify the user
            socket.emit('undo:empty');
            console.log(`Undo requested by ${userId.substring(0, 8)}... but nothing to undo`);
        }
    });


    socket.on('redo', () => {
        // Get the room state
        const state = roomManager.getRoomState(roomId);

        if (!state) {
            console.log(`Error: Room "${roomId}" not found for redo`);
            return;
        }

        // Perform redo on the shared state
        const redoneOperation = state.redoLast();

        if (redoneOperation) {
            io.to(roomId).emit('redo:operation', {  // Broadcast to ALL users in the room
                operationId: redoneOperation.id,
                triggeredBy: userId
            });

            console.log(`Redo triggered by ${userId.substring(0, 8)}...`);
        } else {
            // Nothing to redo, notify the user
            socket.emit('redo:empty');
            console.log(`Redo requested by ${userId.substring(0, 8)}... but nothing to redo`);
        }
    });

    // Handle clear canvas request
    socket.on('canvas:clear', () => {
        // Get the room state
        const state = roomManager.getRoomState(roomId);

        if (!state) {
            console.log(`Error: Room "${roomId}" not found for clear`);
            return;
        }

        // Clear all operations in room state
        state.clearAll();

        // Broadcast clear to ALL users in the room (including sender)
        io.to(roomId).emit('canvas:clear', {
            triggeredBy: userId,
            username: username  // Send username for notification
        });

        console.log(`Canvas cleared by ${username} in room "${roomId}"`);
    });

    socket.on('cursor:move', (data) => {
        socket.to(roomId).emit('cursor:update', {  // Broadcast to others in the room
            userId: userId,
            x: data.x,
            y: data.y
        });

    });

    socket.on('requestSync', () => {
        // Get current room state
        const state = roomManager.getRoomState(roomId);

        if (!state) {
            console.log(`✗ Error: Room "${roomId}" not found for sync`);
            return;
        }

        // Send full current state to the requesting client
        const activeOperations = state.getActiveOperations();
        socket.emit('sync:state', {
            operations: activeOperations
        });

        console.log(`→ Sent state sync to ${userId.substring(0, 8)}... (${activeOperations.length} operations)`);
    });

    // Handle request for updated user list
    socket.on('requestUserList', () => {
        // Send updated user list to requesting client
        const roomUsers = roomManager.getRoomUsers(roomId);
        socket.emit('user:list', roomUsers.map(u => ({
            userId: u.userId,
            color: u.color,
            username: u.username
        })));

        console.log(`→ User list sent to ${username} (${roomUsers.length} users)`);
    });

    socket.on('disconnect', () => {
        // Remove user from the room
        roomManager.removeUserFromRoom(roomId, userId);

        socket.to(roomId).emit('user:left', {
            userId: userId
        });

        console.log(`User disconnected: ${userId.substring(0, 8)}...`);
        console.log(`  Room: "${roomId}"`);
        console.log(`  Remaining users: ${roomManager.getRoomUsers(roomId).length}`);
    });
});


function generateUserId() {
    return `user-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}


function generateOperationId() {
    return `op-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function generateRandomColor() {
    // Generate hue (0-360 degrees on color wheel)
    const hue = Math.floor(Math.random() * 360);

    const saturation = 70 + Math.floor(Math.random() * 20);

    const lightness = 45 + Math.floor(Math.random() * 20);

    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

// START THE SERVER

server.listen(PORT, () => {
    console.log('\n');
    console.log(' Interactive Diagramming Platform - Server Started ');
    console.log(`\n✓ Server running on http://localhost:${PORT}`);
    console.log(`✓ WebSocket server ready`);
    console.log(`✓ Serving static files from /client`);
    console.log(`\n→ Open http://localhost:${PORT} `);
    console.log(`\n`);
});
