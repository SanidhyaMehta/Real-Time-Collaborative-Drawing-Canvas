# ARCHITECTURE.md - Interactive Diagramming Platform

## System Overview

A real-time interactive diagramming platform enabling multiple users to create diagrams simultaneously on a shared HTML5 canvas with WebSocket-based synchronization, global undo/redo functionality, and user presence tracking.

---

## 🏗️ High-Level Architecture

```
┌─────────────┐         ┌─────────────┐         ┌─────────────┐
│  Browser    │         │  Browser    │         │  Browser    │
│  Client A   │         │  Client B   │         │  Client C   │
└──────┬──────┘         └──────┬──────┘         └──────┬──────┘
       │                       │                       │
       │        WebSocket (Socket.io)                  │
       │                       │                       │
       └───────────────────────┼───────────────────────┘
                               │
                   ┌───────────▼───────────┐
                   │   Node.js Server      │
                   │   (Express +          │
                   │    Socket.io)         │
                   └───────────┬───────────┘
                               │
                   ┌───────────▼───────────┐
                   │  Drawing State        │
                   │  (Operation History)  │
                   │  In-Memory Storage    │
                   └───────────────────────┘
```

**Key Design Principles**:
- **Server as Source of Truth**: All operations go through server for consistency
- **Event-Driven**: WebSocket events trigger state changes
- **Operation-Based**: Canvas state is derived from operation history
- **Optimistic UI**: Local drawing happens immediately, server confirms async

---

### Drawing Flow

```
User Action (Mouse Draw)
         │
         ▼
┌─────────────────────┐
│  canvas.js          │ ← Local drawing (immediate feedback)
│  Draw on canvas     │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  main.js            │ ← Collect drawing data
│  Coordinate layers  │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  websocket.js       │ ← Send to server
│  Emit 'draw:move'   │
└──────────┬──────────┘
           │
           │ WebSocket
           ▼
┌─────────────────────────┐
│  server.js              │ ← Receive event
│  Route to state manager │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  drawing-state.js       │ ← Add to operation history
│  Store operation        │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  server.js              │ ← Broadcast to all clients
│  Emit to all in room    │   (except sender)
└──────────┬──────────────┘
           │
           │ WebSocket
           ▼
   All Other Clients
           │
           ▼
┌─────────────────────┐
│  websocket.js       │ ← Receive operation
│  Listener callback  │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  main.js            │ ← Process remote operation
│  Call canvas module │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  canvas.js          │ ← Draw remote user's stroke
│  Render operation   │
└─────────────────────┘
```

### Undo/Redo Flow

```
User Clicks Undo
         │
         ▼
┌─────────────────────┐
│  main.js            │ ← Handle button click
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  websocket.js       │ ← Send undo event
│  Emit 'undo'        │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────────┐
│  server.js              │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  drawing-state.js       │ ← Mark last operation as undone
│  undoLast()             │   (don't delete - needed for redo)
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│  server.js              │ ← Broadcast undo to ALL clients
│  Emit 'undo:operation'  │   (including sender)
└──────────┬──────────────┘
           │
           ▼
   All Clients (including sender)
           │
           ▼
┌─────────────────────┐
│  canvas.js          │ ← Clear and replay all active operations
│  replayOperations() │   (skip undone ones)
└─────────────────────┘
```

---

## 🔌 WebSocket Protocol Specification

### Connection Events

**Client → Server**
```javascript
// User joins (automatic on connect)
{
  event: 'connection',
  data: {
    room: 'room-name' // optional, defaults to 'default'
  }
}
```

**Server → Client**
```javascript
// Welcome message with user info
{
  event: 'user:self',
  data: {
    userId: 'uuid-v4',
    color: '#FF5733', // assigned color
    room: 'room-name'
  }
}

// Current user list
{
  event: 'user:list',
  data: [
    { userId: 'uuid-1', color: '#FF5733' },
    { userId: 'uuid-2', color: '#33FF57' }
  ]
}

// Full state sync (on join/reconnect)
{
  event: 'sync:state',
  data: {
    operations: [ /* array of all active operations */ ]
  }
}
```

### Drawing Events

**Client → Server**
```javascript
// Start drawing
{
  event: 'draw:start',
  data: {
    x: 150,
    y: 200,
    color: '#FF5733',
    width: 3,
    tool: 'brush' // or 'eraser'
  }
}

// Drawing movement (batched, sent every ~50ms)
{
  event: 'draw:move',
  data: {
    points: [
      { x: 151, y: 201 },
      { x: 152, y: 203 },
      // ... batched points
    ]
  }
}

// Stop drawing
{
  event: 'draw:end',
  data: {
    x: 200,
    y: 250
  }
}
```

**Server → Clients**
```javascript
// Broadcast drawing operation to all others
{
  event: 'drawing:operation',
  data: {
    id: 'op-uuid',
    userId: 'user-uuid',
    type: 'draw', // or 'erase'
    points: [ { x, y }, ... ],
    color: '#FF5733',
    width: 3,
    timestamp: 1642531200000
  }
}
```

### Undo/Redo Events

**Client → Server**
```javascript
{ event: 'undo' }
{ event: 'redo' }
```

**Server → All Clients**
```javascript
{
  event: 'undo:operation',
  data: {
    operationId: 'op-uuid', // which operation was undone
    triggeredBy: 'user-uuid' // who triggered undo
  }
}

{
  event: 'redo:operation',
  data: {
    operationId: 'op-uuid',
    triggeredBy: 'user-uuid'
  }
}
```

### User Presence Events

**Client → Server**
```javascript
// Cursor position (throttled to ~10fps)
{
  event: 'cursor:move',
  data: {
    x: 300,
    y: 400
  }
}
```

**Server → Clients**
```javascript
// User joined
{
  event: 'user:joined',
  data: {
    userId: 'uuid',
    color: '#FF5733'
  }
}

// User left
{
  event: 'user:left',
  data: {
    userId: 'uuid'
  }
}

// Cursor update
{
  event: 'cursor:update',
  data: {
    userId: 'uuid',
    x: 300,
    y: 400
  }
}
```

---

## 📝 Operation History & State Model

### Operation Structure

```javascript
{
  id: 'op-uuid-v4',           // Unique operation ID
  userId: 'user-uuid',         // Who performed this operation
  type: 'draw' | 'erase',      // Operation type
  points: [                    // Array of points in stroke
    { x: 100, y: 200 },
    { x: 101, y: 202 },
    // ...
  ],
  color: '#FF5733',            // Stroke color
  width: 3,                    // Stroke width
  timestamp: 1642531200000,    // Unix timestamp
  undone: false                // Undo state (true if undone)
}
```

### State Management Strategy

**Server-Side** (`drawing-state.js`):
```javascript
class DrawingState {
  constructor() {
    this.operations = [];  // All operations (including undone)
    this.undoStack = [];   // Stack of undone operation IDs
  }

  addOperation(operation) {
    this.operations.push(operation);
    this.undoStack = []; // Clear redo stack on new operation
  }

  undoLast() {
    // Find last non-undone operation
    const operation = findLastActive(this.operations);
    if (operation) {
      operation.undone = true;
      this.undoStack.push(operation.id);
      return operation;
    }
  }

  redoLast() {
    const operationId = this.undoStack.pop();
    const operation = this.operations.find(op => op.id === operationId);
    if (operation) {
      operation.undone = false;
      return operation;
    }
  }

  getActiveOperations() {
    return this.operations.filter(op => !op.undone);
  }
}
```


---

## 🔄 Undo/Redo Strategy & Conflict Resolution

### Design Decision: Global Undo

**Chosen Approach**: Global undo/redo where any user can undo any operation.

**Rationale**:
- Simpler state model (single operation history)
- True collaborative experience (shared canvas = shared control)
- Easier to implement correctly than per-user undo
- Matches requirements specification

**Alternative Considered**: Per-user undo stacks
- More complex: Each user has separate undo stack
- Conflicts: What if User A undoes their line that User B drew over?
- Rejected due to added complexity

### Conflict Resolution Rules

**Scenario 1**: Multiple users drawing simultaneously
- **Resolution**: Operations are timestamped and ordered
- **Effect**: All operations render in timestamp order
- **No conflict**: Canvas can handle overlapping strokes

**Scenario 2**: User A undoes while User B is drawing
- **Resolution**: Undo marks operation as undone, broadcast triggers canvas redraw
- **Effect**: Both users see canvas without undone operation
- **User B's stroke**: Unaffected (it's a newer operation)

**Scenario 3**: Two users click undo simultaneously
- **Resolution**: Server processes sequentially (first undo, then second)
- **Effect**: Last two operations are undone
- **Timestamp**: Server processing order determines which undo happens first

**Scenario 4**: User undoes, then new user joins
- **Resolution**: New user receives `getActiveOperations()` (excludes undone)
- **Effect**: New user sees correct current state
- **No sync issues**: Undone operations not sent to new users

### Canvas State Consistency

**Invariant**: All clients show the same canvas at any given time (accounting for network latency)

**How we maintain this**:
1. Server is single source of truth
2. All clients replay same operation list
3. Operations are deterministic (same input = same output)
4. Broadcasts ensure all clients get all operations

**Canvas Reconstruction**:
```javascript
function reconstructCanvas(operations) {
  clearCanvas();
  operations
    .filter(op => !op.undone)
    .sort((a, b) => a.timestamp - b.timestamp)
    .forEach(op => renderOperation(op));
}
```

---

## ⚡ Performance Decisions & Optimizations

### 1. Event Batching

**Problem**: Mouse move events fire at ~100-200 Hz, overwhelming network and server.

**Solution**: Batch drawing points and send every 50ms
```javascript
// Client-side batching
let pointBuffer = [];
setInterval(() => {
  if (pointBuffer.length > 0) {
    socket.emit('draw:move', { points: pointBuffer });
    pointBuffer = [];
  }
}, 50); // 20 messages/sec max
```

**Trade-off**: ~50ms latency vs. 80% reduction in messages

### 2. Client-Side Prediction

**Problem**: Waiting for server round-trip makes drawing feel laggy.

**Solution**: Draw locally immediately, server confirms asynchronously
```javascript
// Optimistic update
canvas.drawLocally(point);
socket.emit('draw:move', point); // Server will broadcast to others
```

**Trade-off**: Rare case of needing to rollback if server rejects (unlikely)

### 3. Cursor Position Throttling

**Problem**: Cursor moves generate excessive events.

**Solution**: Throttle cursor broadcasts to 10fps (100ms)
```javascript
throttle(sendCursorPosition, 100);
```

**Trade-off**: Cursor position slightly delayed, but acceptable UX

### 4. Canvas Rendering Optimization

**Problem**: Redrawing entire canvas on every undo is expensive.

**Solution**: Use `requestAnimationFrame()` and efficient path operations
```javascript
function replayOperations(operations) {
  requestAnimationFrame(() => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    operations.forEach(op => {
      ctx.beginPath();
      ctx.moveTo(op.points[0].x, op.points[0].y);
      op.points.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.width;
      ctx.stroke();
    });
  });
}
```

**Trade-off**: None - this is just best practice

### 5. Operation History Limit

**Future optimization** (not implemented yet):
- Limit history to last 100 operations
- Undo depth limited to last 50 operations
- For MVP: Unlimited (acceptable for short sessions)

### 6. Room Isolation

**Problem**: Broadcasting to all users doesn't scale.

**Solution**: Socket.io rooms - only broadcast within same room
```javascript
socket.to(roomName).emit('drawing:operation', data);
```

**Benefit**: O(n) where n = users in room, not all connected users

---

##  Room System Architecture

### Room Model

```javascript
{
  roomId: 'room-name',
  users: [
    { userId: 'uuid', color: '#FF5733', socketId: 'socket-id' }
  ],
  state: DrawingState // Separate operation history per room
}
```

### URL-Based Rooms

- Access: `http://localhost:3000/?room=myroom`
- Default: If no room specified, join "default"
- Isolation: Each room has independent canvas and operation history

### Implementation (`rooms.js`)

```javascript
class RoomManager {
  constructor() {
    this.rooms = new Map(); // roomId -> Room
  }

  joinRoom(userId, roomId = 'default') {
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, {
        roomId,
        users: [],
        state: new DrawingState()
      });
    }
    // Add user to room
  }

  getRoomState(roomId) {
    return this.rooms.get(roomId)?.state;
  }
}
```

---

##  Error Handling & Edge Cases

### Network Failures

**Disconnection**:
- Client detects disconnect event
- Show "Reconnecting..." indicator to user
- Queue local operations in memory
- On reconnect: Request full state sync, discard queue

**Slow Network**:
- Events may arrive out of order
- Solution: Timestamp-based ordering on server
- Client always trusts server's operation order

### Invalid Operations

**Server validation**:
- Check required fields exist
- Validate data types and ranges
- Reject malformed operations
- Log errors to console

**Client handling**:
- Graceful degradation if server rejects
- Show error message to user
- Continue functioning with local operations

### Edge Cases

**Empty strokes** (click without drag):
- Minimum 1 point required to draw
- Filter out empty operations on server

**Out-of-bounds drawing**:
- Canvas clips automatically (browser behavior)
- No special handling needed

**Rapid undo/redo**:
- Queue undo operations on server
- Process sequentially to avoid race conditions

**Many simultaneous users**:
- Socket.io handles connection scaling
- Performance testing: 10 users recommended max for smooth experience
- Could optimize further with operational transformation if needed (future)

---

## 🎯 Technical Decisions Summary

| **WebSocket Library** | Socket.io | Easier than native WebSockets, handles reconnection |
| **Language** | Vanilla JavaScript | Simplicity, readability, no build step |
| **State Storage** | In-memory | No database needed for MVP, fast access |
| **Undo Model** | Global | Simpler, matches requirements |
| **Event Batching** | 50ms batching | Balance between latency and bandwidth |
| **Cursor Updates** | 100ms throttle | Acceptable delay, reduces traffic |
| **Operation Limit** | Unlimited (MVP) | Can add later if needed |
| **Conflict Resolution** | Timestamp ordering | Simple, deterministic |

---

## Technology Stack

**Frontend**:
- HTML5 Canvas API
- Vanilla JavaScript (ES6+)
- Socket.io Client

**Backend**:
- Node.js
- Express (static file serving)
- Socket.io (WebSocket server)

**No databases, no frameworks** - Keep it simple and focused on core functionality.

---

## Future Enhancements (Out of Scope)

- Operational Transformation for better conflict resolution
- Database persistence (MongoDB, PostgreSQL)
- Authentication (user accounts)
- Drawing history/playback
- Export canvas as image
- Advanced drawing tools (shapes, text, fill)
- Layers support
- Mobile/touch support optimization
