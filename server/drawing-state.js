
class DrawingState {

  constructor() {
    this.operations = []; // This will store all drawing operations in chronological order
    
    this.undoStack = []; // This will track the IDs of undone operations for redo
    
    console.log('New DrawingState initialized');
  }

  addOperation(operation) {
    operation.undone = false;
    
    // Add to operations array
    this.operations.push(operation);
    
    this.undoStack = [];
    
    console.log(`  Operation added: ${operation.type} by user ${operation.userId.substring(0, 8)}...`);
    console.log(`  Total operations: ${this.operations.length}, Active: ${this.getActiveOperations().length}`);
    
    return operation;
  }


  undoLast() {
    // Find the last operation that is not already undone
    let lastActiveOperation = null;
    for (let i = this.operations.length - 1; i >= 0; i--) {
      if (!this.operations[i].undone) {
        lastActiveOperation = this.operations[i];
        break;
      }
    }
    
    // If no active operation found, nothing to undo
    if (!lastActiveOperation) {
      console.log('⚠ Undo requested but no active operations found');
      return null;
    }
    
    lastActiveOperation.undone = true;
    
    this.undoStack.push(lastActiveOperation.id);
    
    console.log(`Undo: Operation ${lastActiveOperation.id.substring(0, 8)}... marked as undone`);
    console.log(`Active operations: ${this.getActiveOperations().length}`);
    
    return lastActiveOperation;
  }

  redoLast() {
    // Check if there's anything to redo
    if (this.undoStack.length === 0) {
      console.log('Redo requested but undo stack is empty');
      return null;
    }
    
    // Pop the most recent undo from the stack
    const operationId = this.undoStack.pop();
    
    // Find the operation in the operations array
    const operation = this.operations.find(op => op.id === operationId);
    
    if (!operation) {
      console.log(`✗ Error: Operation ${operationId} not found in history`);
      return null;
    }
    
    operation.undone = false;
    
    console.log(`Redo: Operation ${operation.id.substring(0, 8)}... restored`);
    console.log(`Active operations: ${this.getActiveOperations().length}`);
    
    return operation;
  }


  getActiveOperations() {
    // Filter out undone operations and sort by timestamp
    return this.operations
      .filter(op => !op.undone) // Only include active operations
      .sort((a, b) => a.timestamp - b.timestamp); // Sort chronologically
  }


  getAllOperations() {
    return this.operations;
  }

 
  getOperationCount() {
    return this.operations.length;
  }

 
  clearAll() {
    const previousCount = this.operations.length;
    this.operations = [];
    this.undoStack = [];
    console.log(`Cleared all operations (removed ${previousCount} operations)`);
  }
}

// Export the DrawingState class for use in other modules
module.exports = DrawingState;
