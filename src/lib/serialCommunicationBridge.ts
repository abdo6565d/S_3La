import { 
  BaudRate, 
  LineEnding, 
  SerialMessage, 
  SerialMessageType, 
  LINE_ENDING_OPTIONS 
} from '../types/serialMonitor';

type SerialMessageListener = (message: SerialMessage) => void;
type SerialStateListener = (state: { isConnected: boolean; baudRate: BaudRate }) => void;

class SerialCommunicationBridge {
  private messages: SerialMessage[] = [];
  private inputQueue: string[] = []; // legacy single-board FIFO (first MCU)
  // Per-board input queues for multi-Arduino projects, keyed by MCU id:
  // text typed into Arduino 2's monitor must reach only Arduino 2's RX.
  private inputQueuesByMcu = new Map<string, string[]>();
  private messageListeners: Set<SerialMessageListener> = new Set();
  private stateListeners: Set<SerialStateListener> = new Set();
  private baudRate: BaudRate = 9600;
  private lineEnding: LineEnding = 'nl';
  private isConnected: boolean = false;
  private portName: string = 'COM3 (Arduino Uno / ATmega328P)';

  constructor() {
    this.addSystemMessage(`Virtual Serial Bridge initialized on port ${this.portName}. Ready.`);
  }

  // --- Subscription Management ---
  public subscribeMessages(listener: SerialMessageListener): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  public subscribeState(listener: SerialStateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private notifyMessage(msg: SerialMessage) {
    this.messages.push(msg);
    // Limit memory history to 500 messages
    if (this.messages.length > 500) {
      this.messages = this.messages.slice(-500);
    }
    this.messageListeners.forEach(fn => fn(msg));
  }

  private notifyState() {
    this.stateListeners.forEach(fn => fn({
      isConnected: this.isConnected,
      baudRate: this.baudRate
    }));
  }

  // --- Connection & Simulation State ---
  public setConnected(connected: boolean, sketchBaudRate?: number) {
    const wasConnected = this.isConnected;
    this.isConnected = connected;

    if (connected && !wasConnected) {
      const actualBaud = sketchBaudRate || this.baudRate;
      this.addSystemMessage(`--- Connection opened at ${actualBaud} baud (${this.portName}) ---`);
      if (sketchBaudRate && sketchBaudRate !== this.baudRate) {
        this.addWarningMessage(
          `Baud rate mismatch: Sketch configured for ${sketchBaudRate} baud, but Serial Monitor is at ${this.baudRate} baud.`
        );
      }
    } else if (!connected && wasConnected) {
      this.addSystemMessage(`--- Connection closed (${this.portName}) ---`);
    }

    this.notifyState();
  }

  public getIsConnected(): boolean {
    return this.isConnected;
  }

  public getBaudRate(): BaudRate {
    return this.baudRate;
  }

  public setBaudRate(baud: BaudRate) {
    const prev = this.baudRate;
    this.baudRate = baud;
    if (prev !== baud && this.isConnected) {
      this.addSystemMessage(`Baud rate switched to ${baud} bps.`);
    }
    this.notifyState();
  }

  public getLineEnding(): LineEnding {
    return this.lineEnding;
  }

  public setLineEnding(ending: LineEnding) {
    this.lineEnding = ending;
  }

  public getMessages(mcuId?: string): SerialMessage[] {
    if (!mcuId) return [...this.messages];
    // A board's monitor shows its own lines plus system messages.
    return this.messages.filter(m => !m.mcuId || m.mcuId === mcuId);
  }

  public clearMessages(mcuId?: string) {
    this.messages = mcuId
      ? this.messages.filter(m => m.mcuId && m.mcuId !== mcuId)
      : [];
  }

  // --- Message Sending & Ingestion ---

  /**
   * Called when a user types data into the Serial Monitor input bar and clicks Send or presses Enter.
   * Delivers the string to the input queue for the running simulation loop to consume via Serial.read().
   */
  public sendFromUser(rawText: string, overrideEnding?: LineEnding, mcuId?: string): SerialMessage {
    const endingMode = overrideEnding ?? this.lineEnding;
    const option = LINE_ENDING_OPTIONS.find(o => o.id === endingMode);
    const suffix = option ? option.suffix : '\n';
    const finalPayload = rawText + suffix;

    // Push into that board's input queue for the MCU interpreter
    if (mcuId) {
      const queue = this.inputQueuesByMcu.get(mcuId) || [];
      queue.push(finalPayload);
      this.inputQueuesByMcu.set(mcuId, queue);
    } else {
      this.inputQueue.push(finalPayload);
    }

    // Create Outgoing message record
    const msg: SerialMessage = {
      id: `out-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: this.formatCurrentTime(),
      rawTime: Date.now(),
      text: rawText,
      type: 'outgoing',
      bytesCount: new TextEncoder().encode(finalPayload).length,
      mcuId
    };

    this.notifyMessage(msg);
    return msg;
  }

  /**
   * Called by the microcontroller simulation loop when Serial.print() or Serial.println() executes.
   */
  public writeFromMcu(text: string, type: SerialMessageType = 'incoming', mcuId?: string): SerialMessage {
    const msg: SerialMessage = {
      id: `in-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: this.formatCurrentTime(),
      rawTime: Date.now(),
      text: text,
      type: type,
      bytesCount: new TextEncoder().encode(text).length,
      mcuId
    };

    this.notifyMessage(msg);
    return msg;
  }

  public addSystemMessage(text: string): SerialMessage {
    const msg: SerialMessage = {
      id: `sys-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: this.formatCurrentTime(),
      rawTime: Date.now(),
      text: text,
      type: 'system'
    };
    this.notifyMessage(msg);
    return msg;
  }

  public addWarningMessage(text: string, mcuId?: string): SerialMessage {
    const msg: SerialMessage = {
      id: `warn-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: this.formatCurrentTime(),
      rawTime: Date.now(),
      text: text,
      type: 'warning',
      mcuId
    };
    this.notifyMessage(msg);
    return msg;
  }

  public addErrorMessage(text: string, mcuId?: string): SerialMessage {
    const msg: SerialMessage = {
      id: `err-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: this.formatCurrentTime(),
      rawTime: Date.now(),
      text: text,
      type: 'error',
      mcuId
    };
    this.notifyMessage(msg);
    return msg;
  }

  // --- MCU Input Queue Access (For Simulation Loop) ---

  /**
   * Check if there are user-sent bytes pending in the buffer (Serial.available())
   */
  public hasAvailableInput(): boolean {
    return this.inputQueue.length > 0;
  }

  /**
   * Peek next input without removing
   */
  public peekInput(): string | undefined {
    return this.inputQueue[0];
  }

  /**
   * Dequeue and consume the next incoming user string (Serial.read() / Serial.readString())
   */
  public consumeNextInput(): string | undefined {
    return this.inputQueue.shift();
  }

  /**
   * Clear all pending input queue bytes
   */
  public clearInputQueue() {
    this.inputQueue = [];
    this.inputQueuesByMcu.clear();
  }

  /**
   * Take everything typed into one board's monitor since the last drain,
   * as one string for the engine's serialInputByMcu. The legacy queue
   * (no board chosen) drains into the first board.
   */
  public drainInputForMcu(mcuId: string, isFirstMcu: boolean): string {
    const queue = this.inputQueuesByMcu.get(mcuId) || [];
    this.inputQueuesByMcu.set(mcuId, []);
    const legacy = isFirstMcu ? this.inputQueue.splice(0) : [];
    return [...legacy, ...queue].join('');
  }

  private formatCurrentTime(): string {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    return `${hours}:${minutes}:${seconds}.${ms}`;
  }
}

// Global Singleton Instance
export const serialBridge = new SerialCommunicationBridge();
