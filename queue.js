/**
 * FIFO Queue data structure used to represent the worm's body segments.
 * FRONT = oldest segment (tail), REAR = newest segment (head).
 */
class Queue {
  constructor(maxHistory = 6) {
    this._items = [];
    this._nextId = 1;
    this.maxHistory = maxHistory;
    this.lastEnqueue = null;
    this.lastDequeue = null;
    this.history = [];
  }

  /**
   * Formats a numeric segment ID as a zero-padded two-digit string (e.g., 01, 07).
   * @param {number} id
   * @returns {string}
   */
  static formatId(id) {
    return String(id).padStart(2, '0');
  }

  /**
   * Adds a new segment to the REAR of the queue.
   * @param {{ x: number, y: number }} position
   * @returns {{ id: string, x: number, y: number }}
   */
  enqueue(position) {
    const segment = {
      id: Queue.formatId(this._nextId++),
      x: position.x,
      y: position.y,
    };
    this._items.push(segment);
    this.lastEnqueue = segment.id;
    this._recordHistory('ENQUEUE', segment.id, position);
    return segment;
  }

  /**
   * Removes and returns the oldest segment from the FRONT of the queue.
   * @returns {{ id: string, x: number, y: number } | null}
   */
  dequeue() {
    if (this.isEmpty()) return null;
    const removed = this._items.shift();
    this.lastDequeue = removed.id;
    this._recordHistory('DEQUEUE', removed.id, { x: removed.x, y: removed.y });
    return removed;
  }

  /**
   * Returns the FRONT (oldest) segment without removing it.
   */
  peekFront() {
    return this._items.length > 0 ? this._items[0] : null;
  }

  /**
   * Returns the REAR (newest) segment without removing it.
   */
  peekRear() {
    return this._items.length > 0 ? this._items[this._items.length - 1] : null;
  }

  /**
   * Returns a shallow copy of all segments from FRONT to REAR.
   */
  toArray() {
    return this._items.slice();
  }

  get size() {
    return this._items.length;
  }

  isEmpty() {
    return this._items.length === 0;
  }

  clear() {
    this._items = [];
    this._nextId = 1;
    this.lastEnqueue = null;
    this.lastDequeue = null;
    this.history = [];
  }

  _recordHistory(op, id, pos) {
    this.history.unshift({
      op,
      id,
      pos: `(${pos.x},${pos.y})`,
    });
    if (this.history.length > this.maxHistory) {
      this.history.length = this.maxHistory;
    }
  }
}
