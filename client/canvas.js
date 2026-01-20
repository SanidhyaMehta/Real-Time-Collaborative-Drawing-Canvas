
const CanvasManager = (function () {
    // PRIVATE VARIABLES

    // Canvas DOM element reference
    let canvas = null;

    let ctx = null; // it is used for 2D drawing operations

    let currentTool = 'brush'; // 'brush' or 'eraser'

    let currentColor = '#000000';

    let currentWidth = 3; 
    let isDrawing = false;  // Flag to track

    // Array to store all drawing operations for replay/undo
    let operations = [];
    
    let currentStroke = [];  // Current stroke being drawn (temporary storage during drawing)

    let pointBatch = [];   // Point batching for smooth rendering to reduce rendering calls

    const MAX_BATCH_SIZE = 5;   // Maximum batch size before forcing a draw


    let lastMouseMoveTime = 0;
    const MOUSE_MOVE_THROTTLE_MS = 16; // ~60 FPS Throttling for mouse move events

    
    let animationFrameId = null; // Requested AnimationFrame ID for cancellation initally set to null

    let isAnimationFramePending = false;  // Flag to track if an animation frame is pending
    // INITIALIZATION
    function init() {
        canvas = document.getElementById('drawingCanvas');  // Getting canvas DOM by ID

        // Validating canvas element 
        if (!canvas) {
            console.error('✗ Canvas element not found!');
            return false;
        }

        ctx = canvas.getContext('2d');  // Get 2D rendering context from canvas

        if (!ctx) {
            console.error('✗ Failed to get 2D context!');
            return false;
        }

        resizeCanvas();  // Setting canvas dimensions to fill space

        configureDrawingProperties();

        window.addEventListener('resize', () => {   // Adding window resize listener
            resizeCanvas();
        });

        
        initMouseEvents();  // for mouse event listeners 

        console.log('Canvas initialized successfully');
        console.log(`  Canvas size: ${canvas.width}x${canvas.height}px`);

        return true;
    }

    function resizeCanvas() {
        const container = canvas.parentElement;    // Get the canvas container element for size reference

        const containerWidth = container.clientWidth;
        const containerHeight = container.clientHeight;

        const targetWidth = Math.floor(containerWidth * 0.9);  // setting canvas size to 90%
        const targetHeight = Math.floor(containerHeight * 0.9);

        
        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {     // Only resize if dimensions actually changed 
            const savedOperations = [...operations];
            canvas.width = targetWidth;
            canvas.height = targetHeight;

            configureDrawingProperties();   // Reconfigure drawing properties

            if (savedOperations.length > 0) {     // Redraw all 
                replayOperations(savedOperations);
            }

            console.log(`→ Canvas resized to ${targetWidth}x${targetHeight}px`);
        }
    }

    function configureDrawingProperties() {
        ctx.lineCap = 'round';

        ctx.lineJoin = 'round';
        ctx.strokeStyle = currentColor;
        ctx.lineWidth = currentWidth;

        console.log('✓ Drawing properties configured');
        console.log(`  Line cap: ${ctx.lineCap}, Line join: ${ctx.lineJoin}`);
    }

    // DRAWING FUNCTIONS

    function drawLine(pos) {
        if (currentTool === 'eraser') {     // Set composite operation based on current tool
            ctx.globalCompositeOperation = 'destination-out';
        } else {
            ctx.globalCompositeOperation = 'source-over';  // This is normal drawing behavior
        }

        ctx.lineTo(pos.x, pos.y);

        ctx.stroke();  // This actually renders the path to the canvas
        ctx.beginPath();   // This allows smooth continuous drawing without restarting the entire path
        ctx.moveTo(pos.x, pos.y);
    }

    function drawDot(pos) {
        ctx.save();   // Saving the current canvas state

        // Set composite operation based on current tool
        if (currentTool === 'eraser') {   // Set it  on current tool
            ctx.globalCompositeOperation = 'destination-out';
        } else {
            ctx.globalCompositeOperation = 'source-over';
        }

        ctx.beginPath(); // for new path dot

        const dotRadius = currentWidth / 2;
        ctx.arc(pos.x, pos.y, dotRadius, 0, Math.PI * 2);

        ctx.fillStyle = currentColor;

        // Filling the circle to create a solid dot
        // For eraser:  this removes pixels in circular area
        // For brush:  and this adds colored pixels in circular area
        ctx.fill();

        ctx.restore();  // restore all
    }

    // OPERATION STORAGE & REPLAY FUNCTIONS

    function clearCanvas(clearHistory = false) {
        ctx.save();
        ctx.fillStyle = '#FFFFFF'; // White color
        ctx.fillRect(0, 0, canvas.width, canvas.height); // Filling entire canvas
        ctx.restore();

        // This affects undo/redo functionality
        if (clearHistory) {
            operations = [];
            console.log(' Canvas cleared (history also cleared)');
            console.log(`  Remaining operations: 0`);
        } else {
            console.log(' Canvas cleared (history preserved for undo)');
            console.log(`  Operations still stored: ${operations.length}`);
        }
    }

    function replayOperations(operationsToReplay = null) {
        const ops = operationsToReplay || operations;

        const activeOps = ops.filter(op => !op.undone);

        clearCanvas(false);

        console.log(`  Total operations: ${ops.length}`);
        console.log(`  Active operations: ${activeOps.length}`);

        activeOps.forEach((operation, index) => {   // this Replay each active operation 
            
            const previousTool = currentTool;  // this Temporarily set the tool
            const previousColor = currentColor;
            const previousWidth = currentWidth;

            currentTool = operation.type;
            currentColor = operation.color;
            currentWidth = operation.width;

            ctx.strokeStyle = operation.color;
            ctx.lineWidth = operation.width;

            if (operation.type === 'eraser') {
                ctx.globalCompositeOperation = 'destination-out';
            } else {
                ctx.globalCompositeOperation = 'source-over';
            }

            if (operation.points.length === 1) {
                drawDot(operation.points[0]);   // Replaying as dot
            } else {
                ctx.beginPath(); //new path
                ctx.moveTo(operation.points[0].x, operation.points[0].y);

                for (let i = 1; i < operation.points.length; i++) {   // Draw lines to all subsequent points
                    ctx.lineTo(operation.points[i].x, operation.points[i].y);
                }

                ctx.stroke();
            }

            // This Restore the previous settings
            currentTool = previousTool;
            currentColor = previousColor;
            currentWidth = previousWidth;

            if (activeOps.length > 10 && (index + 1) % 10 === 0) {
                console.log(`  Replayed ${index + 1}/${activeOps.length} operations...`);
            }
        });

        ctx.globalCompositeOperation = 'source-over';

        console.log('Canvas reconstruction complete');
    }

    // MOUSE EVENT HANDLING WILL GET STARTED HERE

    function getMousePosition(event) {
        const rect = canvas.getBoundingClientRect();    // This gives us the exact position of the canvas on the page

        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        return {
            x: x * scaleX,
            y: y * scaleY
        };
    }

    function handleMouseDown(event) {
        event.preventDefault();
        isDrawing = true;

        const pos = getMousePosition(event);  // get mouse position

        currentStroke = [pos];
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);  // Move to the starting position without drawing
  
        ctx.strokeStyle = currentColor;
        ctx.lineWidth = currentWidth;

        console.log(` Drawing started at (${Math.round(pos.x)}, ${Math.round(pos.y)})`);
        console.log(` Tool: ${currentTool}, Color: ${currentColor}, Width: ${currentWidth}`);
    }

    function handleMouseMove(event) {
        
        if (!isDrawing) {   // Only check if its currently drawing
            return;
        }
        event.preventDefault();

        const currentTime = performance.now(); // Throttling mouse move events
        if (currentTime - lastMouseMoveTime < MOUSE_MOVE_THROTTLE_MS) {
            return; // too soon skip this
        }
        lastMouseMoveTime = currentTime;

        const pos = getMousePosition(event);

        currentStroke.push(pos);
        pointBatch.push(pos);  // Batch Points for rendering

        if (!isAnimationFramePending) {  // this is for animation frame not pending
            isAnimationFramePending = true;

            animationFrameId = requestAnimationFrame(() => {
                if (pointBatch.length > 0) {
                    // Draw each point in the batch
                    pointBatch.forEach(point => {
                        drawLine(point);
                    });

                    pointBatch = [];
                }

                isAnimationFramePending = false;  // ALlow next frame to be framed
            });
        }

        if (pointBatch.length >= MAX_BATCH_SIZE) { // This is to make sure we dont get many points
            if (animationFrameId) {
                cancelAnimationFrame(animationFrameId);
                animationFrameId = null;
            }

            pointBatch.forEach(point => {
                drawLine(point);
            });

            pointBatch = [];
            isAnimationFramePending = false;
        }
    }

    function handleMouseUp(event) {
        if (!isDrawing) {  // Check if we are drawing
            return;
        }

        event.preventDefault();
        const pos = getMousePosition(event);

        currentStroke.push(pos);         // Adding final point to stroke

        if (animationFrameId) {  // remove pending animation frame
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }

        if (pointBatch.length > 0) {
            pointBatch.forEach(point => {
                drawLine(point);
            });
            pointBatch = [];
        }
        isAnimationFramePending = false; // Reset to allow new frames

        if (currentStroke.length === 1) {   // Handle single-click case (dot)
            drawDot(pos);
            console.log(`  Single click detected - drew dot at (${Math.round(pos.x)}, ${Math.round(pos.y)})`);
        } else {  // Draw final line segment
            drawLine(pos);
        }

        // Set drawing flag to false
        isDrawing = false;

        console.log(` Drawing ended at (${Math.round(pos.x)}, ${Math.round(pos.y)})`);
        console.log(`  Total points collected: ${currentStroke.length}`);

        // now next is about undo/redo storage

        if (currentStroke.length > 0) {  // works only if stroke has points
            const operation = {
                id: generateOperationId(), // Unique ID for this operation
                type: currentTool, // 'brush' or 'eraser'
                points: [...currentStroke], // Copy of points array 
                color: currentColor, // Color used 
                width: currentWidth, // Stroke width used
                timestamp: Date.now(), // When it will occur
                undone: false // Track undo state (false = active)
            };

            operations.push(operation);

            console.log(` Operation ID: ${operation.id}`);
            console.log(`  Type: ${operation.type}`);
            console.log(`  Points: ${operation.points.length}`);
            console.log(`  Color: ${operation.color}`);
            console.log(`  Width: ${operation.width}px`);
            console.log(`  Total operations stored: ${operations.length}`);

            // Now real time synchronization callback
            if (typeof window.onLocalDrawingComplete === 'function') {
                // Call the callback with a copy of the operation
                window.onLocalDrawingComplete({ ...operation });
            }
        }
        currentStroke = []; // clear current stroke
    }

    function handleMouseLeave(event) {
        if (isDrawing) {
            console.log('Mouse left canvas while drawing - ending stroke');
            handleMouseUp(event);
        }
    }

    function handleMouseEnter(event) {
    }

    function initMouseEvents() {
        // Attach mouse down listener - start drawing
        canvas.addEventListener('mousedown', handleMouseDown);

        canvas.addEventListener('mousemove', handleMouseMove);

        // Attaching mouse up listener - end drawing
        canvas.addEventListener('mouseup', handleMouseUp);

        // Attaching mouse leave listener - handle leaving canvas
        canvas.addEventListener('mouseleave', handleMouseLeave);

        // Attaching mouse enter listener - handle entering canvas
        canvas.addEventListener('mouseenter', handleMouseEnter);

        console.log(' Mouse event listeners attached');
        console.log('  Events: mousedown, mousemove, mouseup, mouseleave, mouseenter');
    }

    
    // NOW Will have UTILITY FUNCTIONS

    function generateOperationId() {
        return `op-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;    // This Create ID using current timestamp random alphanumeric string for additional uniqueness
    }

    function clearCanvas() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // This is to track
        console.log(`Canvas dimensions: ${canvas.width}x${canvas.height}px`);
        console.log(' All pixels cleared to transparent\n');
    }

    function replayOperations(operationsList) {
        console.log(` Total operations to process: ${operationsList.length}`);

        clearCanvas(); // clear the canvas before replaying

        const activeOperations = operationsList.filter(op => !op.undone); // Filter out undone operations
        console.log(` Active operations (not undone): ${activeOperations.length}`);

        activeOperations.sort((a, b) => a.timestamp - b.timestamp); // sort it by timestamp
        console.log('Operations sorted by timestamp');

        // Step 4: Replay each operation
        let successCount = 0; // Track successful renders
        activeOperations.forEach((operation, index) => {
            console.log(`  [${index + 1}/${activeOperations.length}] Replaying: ${operation.type} (${operation.points.length} points)`);

            renderOperation(operation);
            successCount++;
        });
        console.log(` Replay complete: ${successCount} operations rendered`);
    }

    function renderOperation(operation) {
        if (!operation || !operation.points || operation.points.length === 0) { //  validate operation
            console.error('Invalid operation - missing points array');
            return;
        }
        ctx.save();

        if (operation.type === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
        } else {
            ctx.globalCompositeOperation = 'source-over';
        }

        ctx.strokeStyle = operation.color;
        ctx.lineWidth = operation.width;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();

        ctx.moveTo(operation.points[0].x, operation.points[0].y); // Move to starting point

        for (let i = 1; i < operation.points.length; i++) { // now draw lines for all points
            ctx.lineTo(operation.points[i].x, operation.points[i].y);
        }

        ctx.stroke(); // it actually renders the path and applies styles
        ctx.restore(); // restore it
    }

    function drawRemoteOperation(operation) {
        console.log(` Operation ID: ${operation.id}`);
        console.log(`  From user: ${operation.userId ? operation.userId.substring(0, 8) + '...' : 'unknown'}`);
        console.log(`  Type: ${operation.type}`);
        console.log(`  Points: ${operation.points.length}`);
        console.log(`  Color: ${operation.color}`);

        operations.push(operation); // add operations to array which keeps it in sync with server

        renderOperation(operation);

        console.log(` Remote operation rendered and stored`);
        console.log(`  Total operations: ${operations.length}\n`);
    }

    // PUBLIC API

    return {
        // Initialization
        init: init,

        // Canvas management
        resizeCanvas: resizeCanvas,

        // Tool and style setters
        setTool: function (tool) {
            // Validate tool parameter
            if (tool !== 'brush' && tool !== 'eraser') {
                console.error(` Invalid tool: ${tool}. Use 'brush' or 'eraser'`);
                return;
            }

            // Update current tool
            currentTool = tool;

            // Update canvas cursor based on tool
            if (tool === 'eraser') {
                canvas.style.cursor = 'grab'; // Eraser gets grab cursor
            } else {
                canvas.style.cursor = 'crosshair'; // Brush gets crosshair
            }
            console.log(` Tool changed to: ${tool}`);
        },

        setColor: function (color) {
            currentColor = color;
            console.log(`Color changed to: ${color}`);
        },

        setWidth: function (width) {
            currentWidth = width;
            console.log(`Stroke width changed to: ${width}px`);
        },

        // Get canvas state (for debugging)
        getState: function () {
            return {
                tool: currentTool,
                color: currentColor,
                width: currentWidth,
                operationCount: operations.length,
                isDrawing: isDrawing,
                canvasSize: { width: canvas.width, height: canvas.height }
            };
        },

        // Operation storage and replay functions
        clearCanvas: clearCanvas,

        replayOperations: replayOperations,
        getOperations: function () {
            return operations;
        },

        drawRemoteOperation: drawRemoteOperation,

        clearCanvas: clearCanvas,
        replayOperations: replayOperations,

        drawRemoteOperation: drawRemoteOperation,

        getOperations: function () {
            return [...operations];
        },

        getActiveOperations: function () {  // Get all active (non-undone) operations
            // Filter out undone operations and return copy
            return operations.filter(op => !op.undone);
        },

        setOperations: function (newOperations) {
            console.log(`Received ${newOperations.length} operations from server`);

            // Replace local operations with server's version
            operations = [...newOperations];

            // Replay all operations to show current canvas state
            replayOperations(operations);

            console.log(' Operations synchronized with server\n');
        },

        undoOperation: function (operationId) {
            console.log(` Marking operation ${operationId.substring(0, 15)}... as undone`);

            // Find the operation in our array
            const operation = operations.find(op => op.id === operationId);

            if (operation) {
                operation.undone = true;
                console.log('Operation marked as undone');

                replayOperations(operations); // replay all to update canvas
            } else {
                console.error(' Operation not found in local operations array');
            }

        },

        redoOperation: function (operationId) {
            console.log(` Restoring operation ${operationId.substring(0, 15)}...`);

            // Find the operation in our array
            const operation = operations.find(op => op.id === operationId);

            if (operation) {
                // Mark it as active (not undone)
                operation.undone = false;
                console.log('Operation restored');

                replayOperations(operations);
            } else {
                console.error(' Operation not found in local operations array');
            }
        }
    };
})();

// AUTO-INITIALIZATION
// Waiting for DOM to be fully loaded before initializing canvas
document.addEventListener('DOMContentLoaded', function () {
    console.log(' canvas.js - Initializing Canvas Manager...');

    // Initialize the canvas manager
    const success = CanvasManager.init();

    if (success) {
        console.log('✓ Canvas Manager ready');

        // Log current state for debugging
        console.log('Current state:', CanvasManager.getState());
    } else {
        console.error('✗ Canvas Manager initialization failed');
    }
});
