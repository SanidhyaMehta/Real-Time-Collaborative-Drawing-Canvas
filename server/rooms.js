
const DrawingState = require('./drawing-state');
// This module manages rooms for the Interactive Diagramming Platform
class RoomManager {
  
    constructor() {
        // Map to store all rooms: roomId -> Room object
        // Using Map for efficient lookup and management
        this.rooms = new Map();

        // Console output for debugging
        console.log('RoomManager initialized');
    }

    getOrCreateRoom(roomId) {
        // Check if room already exists
        if (!this.rooms.has(roomId)) {
            // Room doesn't exist, create a new one
            const newRoom = {
                roomId: roomId, // Unique room identifier
                users: [], // Array of users currently in this room
                state: new DrawingState(), // Drawing state/operation history for this room
                createdAt: Date.now() // Timestamp of room creation
            };

            // Add the new room to the rooms map
            this.rooms.set(roomId, newRoom);

            // Log room creation
            console.log(` Created new room: "${roomId}"`);
        }

        // Return the room (existing or newly created)
        return this.rooms.get(roomId);
    }

    addUserToRoom(roomId, user) {
        // Get or create the room
        const room = this.getOrCreateRoom(roomId);

        // Check if user is already in the room (prevent duplicates)
        const existingUser = room.users.find(u => u.userId === user.userId);
        if (existingUser) {
            console.log(` User ${user.userId.substring(0, 8)}... already in room "${roomId}"`);
            return room;
        }

        // Add user to the room's user list
        room.users.push(user);

        // Log the join action
        console.log(` User ${user.userId.substring(0, 8)}... joined room "${roomId}"`);
        console.log(`  Users in room: ${room.users.length}`);

        return room;
    }

    removeUserFromRoom(roomId, userId) {
        // Get the room
        const room = this.rooms.get(roomId);

        // If room doesn't exist, nothing to do
        if (!room) {
            console.log(` Attempted to remove user from non-existent room "${roomId}"`);
            return null;
        }

        // Filter out the user from the room's user list
        const initialUserCount = room.users.length;
        room.users = room.users.filter(u => u.userId !== userId);

        // Check if user was actually removed
        if (room.users.length === initialUserCount) {
            console.log(` User ${userId.substring(0, 8)}... not found in room "${roomId}"`);
            return room;
        }

        console.log(` User ${userId.substring(0, 8)}... left room "${roomId}"`);
        console.log(`  Remaining users: ${room.users.length}`);

        // If room is empty and not the default room, delete it to save memory
        if (room.users.length === 0 && roomId !== 'default') {
            this.rooms.delete(roomId);
            console.log(`Room "${roomId}" deleted (empty room cleanup)`);
            return null;
        }

        return room;
    }

    getRoomState(roomId) {
        const room = this.rooms.get(roomId); // Get the room
        return room ? room.state : null;
    }

    getRoomUsers(roomId) {
        const room = this.rooms.get(roomId); // Get the room
        return room ? room.users : []; // Return users or empty array if room doesn't exist
    }

 
    getUserBySocketId(roomId, socketId) {
        const room = this.rooms.get(roomId); 
        if (!room) return null; // Room doesn't exist

        return room.users.find(u => u.socketId === socketId) || null;
    }


    getAllRoomIds() {
        return Array.from(this.rooms.keys()); // Return an array of all room IDs
    }


    getRoomCount() {
        return this.rooms.size;
    }


    getStats() {
        const stats = {
            totalRooms: this.rooms.size, // Total number of rooms
            rooms: []
        };

        // Gather info about each room
        this.rooms.forEach((room, roomId) => {
            stats.rooms.push({
                roomId: roomId,
                userCount: room.users.length,
                operationCount: room.state.getOperationCount(),
                activeOperations: room.state.getActiveOperations().length,
                createdAt: room.createdAt
            });
        });

        return stats;
    }
}

// Export the RoomManager
module.exports = RoomManager;
