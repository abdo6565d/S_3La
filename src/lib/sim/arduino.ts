/**
 * Arduino sketch interpreter (educational C++ subset).
 *
 * Parses a sketch once, then executes setup()/loop() as a generator so that
 * delay() suspends execution at a virtual time and resumes later with all
 * variable state preserved — like a real board, unlike regex re-execution.
 *
 * Supported: variables/constants, if/else, for, while, do-while, switch,
 * functions, arrays, ternary, compound assignment, ++/--, bitwise ops,
 * strings, and the host API injected by the simulation engine
 * (pinMode/digitalRead/Write/analogRead/Write/pulseIn/tone/Serial/Servo/
 * DHT/OneWire/DallasTemperature/LiquidCrystal_I2C/map/constrain/...).
 */

export interface ArduinoHost {
  pinMode(pin: number, mode: number): void;
  digitalWrite(pin: number, value: number): void;
  digitalRead(pin: number): number;
  analogWrite(pin: number, value: number): void;
  analogRead(pin: number): number;
  pulseIn(pin: number, value: number, timeoutUs?: number): number;
  tone(pin: number, freq: number, durationMs?: number): void;
  noTone(pin: number): void;
  serialBegin(baud: number): void;
  serialPrint(text: string, newline: boolean): void;
  serialAvailable(): number;
  /** Hardware UART (Uno TX=D1 / RX=D0): real bytes on the wire, routed by
   *  the engine only when TX is actually wired to another MCU's RX.
   *  serialPrint above stays the Serial Monitor view of the same stream. */
  serialWriteBytes?(bytes: number[]): void;
  serialRead?(): number;
  serialPeek?(): number;
  /** SoftwareSerial port identified by its (rx, tx) pins. */
  softSerialBegin?(rxPin: number, txPin: number, baud: number): void;
  softSerialWrite?(rxPin: number, txPin: number, bytes: number[]): void;
  softSerialAvailable?(rxPin: number, txPin: number): number;
  softSerialRead?(rxPin: number, txPin: number): number;
  softSerialPeek?(rxPin: number, txPin: number): number;
  /** I2C Wire library (Uno SDA=A4 / SCL=A5). endTransmission returns the
   *  Arduino status code: 0 = ACK, 2 = NACK (no slave at that address on
   *  the wired bus). requestFrom returns how many bytes arrived. */
  wireBegin?(address?: number): void;
  wireBeginTransmission?(address: number): void;
  wireWrite?(bytes: number[]): number;
  wireEndTransmission?(): number;
  wireRequestFrom?(address: number, quantity: number): number;
  wireAvailable?(): number;
  wireRead?(): number;
  wirePeek?(): number;
  wireOnReceive?(handler: (byteCount: number) => void): void;
  wireOnRequest?(handler: () => void): void;
  /** SPI library (Uno MOSI=D11 MISO=D12 SCK=D13 SS=D10). transfer returns
   *  the byte shifted in from the selected slave (0xFF when none answers).
   *  Slave side uses the real AVR registers SPDR/SPSR/SPCR + ISR. */
  spiBegin?(): void;
  spiEnd?(): void;
  spiTransfer?(byte: number): number;
  spiAttachInterrupt?(): void;
  spiRegisterRead?(name: 'SPDR' | 'SPSR' | 'SPCR'): number;
  spiRegisterWrite?(name: 'SPDR' | 'SPSR' | 'SPCR', value: number): void;
  /** nRF24L01 radio (RF24 library), identified by its CE/CSN pins like the
   *  real constructor RF24 radio(CE, CSN). The engine resolves the module
   *  actually wired to those pins (plus SPI D11/D12/D13 and 3.3V power);
   *  packets travel over the air only to a powered module on the same
   *  channel whose reading-pipe address matches the writing pipe.
   *  radioBegin/radioWrite return the real library's bool: false when the
   *  chip does not answer / no receiver ACKs. A packet carries its raw
   *  bytes plus the typed values they encode, so read(&intVar) and
   *  read(&byteArray) both reconstruct what write() sent. */
  radioBegin?(cePin: number, csnPin: number): boolean;
  radioSetChannel?(cePin: number, csnPin: number, channel: number): void;
  radioOpenWritingPipe?(cePin: number, csnPin: number, address: string): void;
  radioOpenReadingPipe?(cePin: number, csnPin: number, pipe: number, address: string): void;
  radioCloseReadingPipe?(cePin: number, csnPin: number, pipe: number): void;
  radioStartListening?(cePin: number, csnPin: number, listening: boolean): void;
  radioWrite?(cePin: number, csnPin: number, packet: RadioPacket): boolean;
  radioAvailable?(cePin: number, csnPin: number): boolean;
  radioRead?(cePin: number, csnPin: number): RadioPacket | null;
  /** setPALevel/setDataRate/setRetries/setAutoAck/powerUp/powerDown/
   *  isChipConnected/flush_tx/flush_rx — action string + numeric arg. */
  radioConfig?(cePin: number, csnPin: number, action: string, arg?: number, arg2?: number): number;
  /**
   * Real logic level on a pin's wired net, or null when nothing is wired to
   * that MCU pin (an unwired pin can never raise an interrupt).
   */
  interruptPinLevel(pin: number): number | null;
  /** Advance virtual time; returns after the delay in virtual ms. */
  nowMs(): number;
  /** Register a servo object bound to a pin (angle writes go through host). */
  servoAttach(pin: number): void;
  servoWrite(pin: number, angle: number): void;
  servoWriteMicroseconds(pin: number, us: number): void;
  servoDetach(pin: number): void;
  /** Sensor library reads, conditioned on real wiring by the engine. */
  dhtRead(pin: number, kind: 'temperature' | 'humidity'): number;
  ds18b20Read(pin: number): number;
  /** MFRC522: action init/isNew/read/halt; read returns UID bytes or null. */
  rfid(ssPin: number, rstPin: number, action: 'init' | 'isNew' | 'read' | 'halt'): number | number[] | null;
  dfplayer(serialRxPin: number, serialTxPin: number, action: string, arg?: number, arg2?: number): number | null;
  /** Keypad getKey: char code of pressed key, 0 = NO_KEY. */
  keypad(rowPins: number[], colPins: number[]): number;
  max30102(action: 'begin' | 'getIR' | 'checkForBeat' | 'getBPM' | 'getSpO2'): number;
  /**
   * GY-87 10-DOF module (MPU6050 + HMC5883L + BMP180 on I2C).
   * Returns the live reading only when a GY-87 is really wired to
   * this board's SDA/SCL pins AND powered; null otherwise, so
   * begin() fails and every read stays at zero like real hardware.
   */
  gy87Read?(): Gy87HostReading | null;
  lcdInit(address: number, cols: number, rows: number): void;
  lcdPrint(text: string): void;
  lcdSetCursor(col: number, row: number): void;
  lcdClear(): void;
}

/** One over-the-air nRF24 payload: raw bytes + the typed values encoded. */
export interface RadioPacket {
  bytes: number[];
  /** Numeric values write() encoded (scalar = one entry, array = each). */
  values?: number[];
  /** True when the single value was a float (4-byte IEEE754 on the air). */
  isFloat?: boolean;
}

/** One GY-87 sample, in the units the real libraries report. */
export interface Gy87HostReading {
  ax: number; ay: number; az: number; // accelerometer m/s^2
  gx: number; gy: number; gz: number; // gyroscope rad/s
  magX: number; magY: number; magZ: number; // magnetometer uT
  headingDeg: number; // compass heading 0..360
  pressurePa: number;
  temperatureC: number;
  altitudeM: number;
  pitchDeg: number; rollDeg: number; yawDeg: number;
}

export type YieldEvent =
  | { type: 'delay'; ms: number }
  | { type: 'budget' };

export class SketchError extends Error {
  line?: number;
  constructor(message: string, line?: number) {
    super(message);
    this.line = line;
  }
}

/* ------------------------------- Lexer ------------------------------- */

interface Token {
  kind: 'num' | 'str' | 'id' | 'punct' | 'eof';
  value: string;
  line: number;
}

const PUNCTS = [
  '<<=', '>>=', '...', '++', '--', '+=', '-=', '*=', '/=', '%=', '==', '!=',
  '<=', '>=', '&&', '||', '<<', '>>', '&=', '|=', '^=', '->', '::',
  '+', '-', '*', '/', '%', '=', '<', '>', '!', '~', '&', '|', '^',
  '(', ')', '{', '}', '[', ']', ';', ',', '.', '?', ':', '#',
];

function lex(source: string, macros: Map<string, string>): Token[] {
  // Strip comments, keep line numbers
  let src = '';
  let i = 0;
  while (i < source.length) {
    if (source.startsWith('//', i)) {
      while (i < source.length && source[i] !== '\n') { src += ' '; i++; }
    } else if (source.startsWith('/*', i)) {
      src += '  '; i += 2;
      while (i < source.length && !source.startsWith('*/', i)) {
        src += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      src += '  '; i += 2;
    } else {
      src += source[i++];
    }
  }

  const tokens: Token[] = [];
  let line = 1;
  i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\n') { line++; i++; continue; }
    if (/\s/.test(ch)) { i++; continue; }
    // Preprocessor line
    if (ch === '#') {
      let j = i;
      while (j < src.length && src[j] !== '\n') j++;
      const directive = src.slice(i, j).trim();
      const define = directive.match(/^#define\s+([A-Za-z_]\w*)\s+(.+)$/);
      if (define) macros.set(define[1], define[2].trim());
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i;
      if (src.startsWith('0x', i) || src.startsWith('0X', i)) {
        j = i + 2;
        while (j < src.length && /[0-9a-fA-F]/.test(src[j])) j++;
      } else if (src.startsWith('0b', i)) {
        j = i + 2;
        while (j < src.length && /[01]/.test(src[j])) j++;
      } else {
        while (j < src.length && /[0-9.eE+-]/.test(src[j])) {
          // stop +/- unless part of exponent
          if ((src[j] === '+' || src[j] === '-') && !/[eE]/.test(src[j - 1])) break;
          j++;
        }
      }
      while (j < src.length && /[uUlLfF]/.test(src[j])) j++;
      tokens.push({ kind: 'num', value: src.slice(i, j), line });
      i = j;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      let out = '';
      while (j < src.length && src[j] !== quote) {
        if (src[j] === '\\') {
          const esc = src[j + 1];
          out += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc === 'r' ? '\r' : esc;
          j += 2;
        } else {
          out += src[j++];
        }
      }
      tokens.push({ kind: quote === '"' ? 'str' : 'num', value: quote === '"' ? out : String(out.charCodeAt(0) || 0), line });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      tokens.push({ kind: 'id', value: src.slice(i, j), line });
      i = j;
      continue;
    }
    const punct = PUNCTS.find((p) => src.startsWith(p, i));
    if (punct) {
      tokens.push({ kind: 'punct', value: punct, line });
      i += punct.length;
      continue;
    }
    throw new SketchError(`Unexpected character '${ch}'`, line);
  }
  tokens.push({ kind: 'eof', value: '', line });
  return tokens;
}

/* ------------------------------- Parser ------------------------------ */

type Node = any;

const TYPE_WORDS = new Set([
  'void', 'int', 'long', 'float', 'double', 'bool', 'boolean', 'char', 'byte',
  'short', 'unsigned', 'signed', 'const', 'static', 'volatile', 'uint8_t',
  'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t', 'String',
  'word',
]);

class Parser {
  private pos = 0;
  private tokens: Token[];
  constructor(tokens: Token[]) { this.tokens = tokens; }

  peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }
  next(): Token {
    return this.tokens[this.pos++];
  }
  at(value: string): boolean {
    return this.peek().value === value;
  }
  eat(value: string): boolean {
    if (this.at(value)) { this.pos++; return true; }
    return false;
  }
  expect(value: string): Token {
    const t = this.next();
    if (t.value !== value) throw new SketchError(`Expected '${value}' but found '${t.value || 'end of code'}'`, t.line);
    return t;
  }
  expectId(): Token {
    const t = this.next();
    if (t.kind !== 'id') throw new SketchError(`Expected a name but found '${t.value}'`, t.line);
    return t;
  }

  /** Consume a type (possibly multi-word / pointer / reference). Returns type name or null. */
  tryParseType(): string | null {
    const save = this.pos;
    let type = '';
    let saw = false;
    while (this.peek().kind === 'id' && TYPE_WORDS.has(this.peek().value)) {
      type += (type ? ' ' : '') + this.next().value;
      saw = true;
    }
    if (!saw) { this.pos = save; return null; }
    while (this.at('*') || this.at('&')) this.next();
    return type;
  }

  parseProgram(): { globals: Node[]; functions: Map<string, Node> } {
    const globals: Node[] = [];
    const functions = new Map<string, Node>();
    while (this.peek().kind !== 'eof') {
      if (this.eat(';')) continue;
      const line = this.peek().line;
      const type = this.tryParseType();
      if (type !== null) {
        const nameTok = this.expectId();
        if (this.at('(')) {
          // function definition or prototype
          const params = this.parseParams();
          if (this.eat(';')) continue; // prototype
          const body = this.parseBlock();
          functions.set(nameTok.value, { name: nameTok.value, params, body, line });
        } else {
          globals.push(this.parseDeclarators(type, nameTok));
          this.expect(';');
        }
      } else if (this.at('ISR') && this.peek(1).value === '(') {
        // ISR(SPI_STC_vect) { ... } — stored as a function the engine can
        // invoke when the SPI slave receives a byte.
        this.next(); this.expect('(');
        const vector = this.expectId().value;
        this.expect(')');
        const body = this.parseBlock();
        functions.set(`__isr_${vector}`, { name: `__isr_${vector}`, params: [], body, line });
      } else {
        // Object construction: Servo myServo; DHT dht(8, DHT11);
        // OneWire ow(2); sensors_event_t a, g, temp;
        const classTok = this.expectId();
        const names = [this.expectId().value];
        let args: Node[] = [];
        if (this.eat('=')) this.expectId(); // Keypad keypad = Keypad(...)
        if (this.eat('(')) {
          args = this.parseArgList();
          this.expect(')');
        }
        while (this.eat(',')) names.push(this.expectId().value);
        this.expect(';');
        globals.push({ kind: 'object', className: classTok.value, name: names[0], names, args, line });
      }
    }
    return { globals, functions };
  }

  parseParams(): { name: string; defaultValue?: Node }[] {
    this.expect('(');
    const params: { name: string; defaultValue?: Node }[] = [];
    if (this.eat(')')) return params;
    for (;;) {
      if (this.at('void') && this.peek(1).value === ')') { this.next(); break; }
      this.tryParseType();
      // object-type parameter e.g. (Servo s) — accept a bare identifier as type
      if (this.peek().kind === 'id' && this.peek(1).kind === 'id') this.next();
      while (this.at('*') || this.at('&')) this.next();
      const name = this.expectId().value;
      if (this.eat('[')) this.expect(']');
      let defaultValue: Node | undefined;
      if (this.eat('=')) defaultValue = this.parseExpression();
      params.push({ name, defaultValue });
      if (!this.eat(',')) break;
    }
    this.expect(')');
    return params;
  }

  parseDeclarators(type: string, firstName: Token): Node {
    const decls: Node[] = [];
    let nameTok: Token | null = firstName;
    for (;;) {
      if (!nameTok) nameTok = this.expectId();
      let arraySize: Node | null = null;
      let isArray = false;
      while (this.eat('[')) {
        isArray = true;
        if (!this.at(']')) arraySize = this.parseExpression();
        this.expect(']');
      }
      let init: Node | null = null;
      if (this.eat('=')) {
        init = this.at('{') ? this.parseInitializerList() : this.parseAssignment();
      } else if (this.at('(')) {
        this.next();
        init = this.parseExpression();
        this.expect(')');
      } else if (this.at('{')) {
        init = this.parseInitializerList();
      }
      decls.push({ name: nameTok.value, isArray, arraySize, init });
      nameTok = null;
      if (!this.eat(',')) break;
      while (this.at('*') || this.at('&')) this.next();
    }
    return { kind: 'decl', type, decls, line: firstName.line };
  }

  parseInitializerList(): Node {
    this.expect('{');
    const items: Node[] = [];
    if (!this.eat('}')) {
      for (;;) {
        items.push(this.at('{') ? this.parseInitializerList() : this.parseAssignment());
        if (!this.eat(',')) break;
        if (this.at('}')) break;
      }
      this.expect('}');
    }
    return { kind: 'arrayLit', items };
  }

  parseBlock(): Node {
    const line = this.expect('{').line;
    const stmts: Node[] = [];
    while (!this.at('}')) {
      if (this.peek().kind === 'eof') throw new SketchError("Missing closing '}'", line);
      stmts.push(this.parseStatement());
    }
    this.expect('}');
    return { kind: 'block', stmts, line };
  }

  parseStatement(): Node {
    const t = this.peek();
    if (this.at('{')) return this.parseBlock();
    if (this.eat(';')) return { kind: 'empty' };
    if (t.kind === 'id') {
      switch (t.value) {
        case 'if': {
          this.next(); this.expect('(');
          const cond = this.parseExpression(); this.expect(')');
          const thenBranch = this.parseStatement();
          let elseBranch = null;
          if (this.at('else')) { this.next(); elseBranch = this.parseStatement(); }
          return { kind: 'if', cond, thenBranch, elseBranch, line: t.line };
        }
        case 'while': {
          this.next(); this.expect('(');
          const cond = this.parseExpression(); this.expect(')');
          return { kind: 'while', cond, body: this.parseStatement(), line: t.line };
        }
        case 'do': {
          this.next();
          const body = this.parseStatement();
          this.expect('while'); this.expect('(');
          const cond = this.parseExpression(); this.expect(')'); this.expect(';');
          return { kind: 'doWhile', cond, body, line: t.line };
        }
        case 'for': {
          this.next(); this.expect('(');
          let init: Node = null;
          if (!this.at(';')) {
            const type = this.tryParseType();
            if (type !== null) {
              init = this.parseDeclarators(type, this.expectId());
            } else {
              init = { kind: 'exprStmt', expr: this.parseExpression() };
            }
          }
          this.expect(';');
          const cond = this.at(';') ? null : this.parseExpression();
          this.expect(';');
          const step = this.at(')') ? null : this.parseExpression();
          this.expect(')');
          return { kind: 'for', init, cond, step, body: this.parseStatement(), line: t.line };
        }
        case 'switch': {
          this.next(); this.expect('(');
          const expr = this.parseExpression(); this.expect(')'); this.expect('{');
          const cases: { value: Node | null; stmts: Node[] }[] = [];
          while (!this.at('}')) {
            let value: Node | null = null;
            if (this.at('case')) { this.next(); value = this.parseExpression(); }
            else if (this.at('default')) { this.next(); }
            else throw new SketchError("Expected 'case' or 'default' in switch", this.peek().line);
            this.expect(':');
            const stmts: Node[] = [];
            while (!this.at('case') && !this.at('default') && !this.at('}')) {
              stmts.push(this.parseStatement());
            }
            cases.push({ value, stmts });
          }
          this.expect('}');
          return { kind: 'switch', expr, cases, line: t.line };
        }
        case 'return': {
          this.next();
          const expr = this.at(';') ? null : this.parseExpression();
          this.expect(';');
          return { kind: 'return', expr, line: t.line };
        }
        case 'break': this.next(); this.expect(';'); return { kind: 'break', line: t.line };
        case 'continue': this.next(); this.expect(';'); return { kind: 'continue', line: t.line };
      }
      // Local declaration?
      const save = this.pos;
      const type = this.tryParseType();
      if (type !== null && this.peek().kind === 'id') {
        const decl = this.parseDeclarators(type, this.expectId());
        this.expect(';');
        return decl;
      }
      this.pos = save;
      // Local object: Servo s; (capitalized class name followed by identifier)
      if ((/^[A-Z]/.test(t.value) || t.value === 'sensors_event_t') && this.peek(1).kind === 'id' && [';', '(', '=', ','].includes(this.peek(2).value)) {
        const classTok = this.next();
        const names = [this.next().value];
        let args: Node[] = [];
        if (this.eat('=')) this.expectId();
        if (this.eat('(')) { args = this.parseArgList(); this.expect(')'); }
        while (this.eat(',')) names.push(this.next().value);
        this.expect(';');
        return { kind: 'object', className: classTok.value, name: names[0], names, args, line: t.line };
      }
    }
    const expr = this.parseExpression();
    this.expect(';');
    return { kind: 'exprStmt', expr, line: t.line };
  }

  parseArgList(): Node[] {
    const args: Node[] = [];
    if (this.at(')')) return args;
    for (;;) {
      args.push(this.parseAssignment());
      if (!this.eat(',')) break;
    }
    return args;
  }

  parseExpression(): Node {
    let expr = this.parseAssignment();
    while (this.eat(',')) {
      expr = { kind: 'comma', left: expr, right: this.parseAssignment() };
    }
    return expr;
  }

  parseAssignment(): Node {
    const left = this.parseTernary();
    const op = this.peek().value;
    if (['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(op)) {
      const line = this.next().line;
      const value = this.parseAssignment();
      return { kind: 'assign', op, target: left, value, line };
    }
    return left;
  }

  parseTernary(): Node {
    const cond = this.parseBinary(1);
    if (this.eat('?')) {
      const thenExpr = this.parseExpression();
      this.expect(':');
      const elseExpr = this.parseTernary();
      return { kind: 'ternary', cond, thenExpr, elseExpr };
    }
    return cond;
  }

  private static PRECEDENCE: Record<string, number> = {
    '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5,
    '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7,
    '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10,
  };

  parseBinary(minPrec: number): Node {
    let left = this.parseUnary();
    for (;;) {
      const op = this.peek().value;
      const prec = Parser.PRECEDENCE[op];
      if (prec === undefined || prec < minPrec) break;
      const line = this.next().line;
      const right = this.parseBinary(prec + 1);
      left = { kind: 'binary', op, left, right, line };
    }
    return left;
  }

  parseUnary(): Node {
    const t = this.peek();
    if (['!', '~', '-', '+', '&', '*'].includes(t.value)) {
      this.next();
      return { kind: 'unary', op: t.value, expr: this.parseUnary(), line: t.line };
    }
    if (t.value === '++' || t.value === '--') {
      this.next();
      return { kind: 'preInc', op: t.value, target: this.parseUnary(), line: t.line };
    }
    // C-style cast: (int)expr
    if (t.value === '(') {
      const save = this.pos;
      this.next();
      const type = this.tryParseType();
      if (type !== null && this.eat(')')) {
        return { kind: 'cast', type, expr: this.parseUnary(), line: t.line };
      }
      this.pos = save;
    }
    return this.parsePostfix();
  }

  parsePostfix(): Node {
    let expr = this.parsePrimary();
    for (;;) {
      if (this.at('(')) {
        const line = this.next().line;
        const args = this.parseArgList();
        this.expect(')');
        expr = { kind: 'call', callee: expr, args, line };
      } else if (this.eat('[')) {
        const index = this.parseExpression();
        this.expect(']');
        expr = { kind: 'index', target: expr, index };
      } else if (this.eat('.') || this.eat('->')) {
        const member = this.expectId().value;
        expr = { kind: 'member', target: expr, member };
      } else if (this.at('++') || this.at('--')) {
        const op = this.next().value;
        expr = { kind: 'postInc', op, target: expr };
      } else {
        break;
      }
    }
    return expr;
  }

  parsePrimary(): Node {
    const t = this.next();
    if (t.kind === 'num') {
      const raw = /^0[xX]/.test(t.value) ? t.value.replace(/[uUlL]+$/, '') : t.value.replace(/[uUlLfF]+$/, '');
      const value = /^0[xX]/.test(raw) ? parseInt(raw, 16)
        : /^0[bB]/.test(raw) ? parseInt(raw.slice(2), 2)
        : parseFloat(raw);
      return { kind: 'num', value, line: t.line };
    }
    if (t.kind === 'str') return { kind: 'str', value: t.value, line: t.line };
    if (t.kind === 'id') return { kind: 'id', name: t.value, line: t.line };
    if (t.value === '(') {
      const expr = this.parseExpression();
      this.expect(')');
      return expr;
    }
    if (t.value === '{') {
      this.pos--;
      return this.parseInitializerList();
    }
    throw new SketchError(`Unexpected '${t.value || 'end of code'}'`, t.line);
  }
}

/* ----------------------------- Interpreter ---------------------------- */

class ReturnSignal { value: any; constructor(value: any) { this.value = value; } }
class BreakSignal {}
class ContinueSignal {}

class Env {
  vars = new Map<string, any>();
  parent: Env | null;
  constructor(parent: Env | null = null) { this.parent = parent; }
  lookup(name: string): Env | null {
    if (this.vars.has(name)) return this;
    return this.parent ? this.parent.lookup(name) : null;
  }
  get(name: string): any {
    const env = this.lookup(name);
    return env ? env.vars.get(name) : undefined;
  }
  set(name: string, value: any): void {
    const env = this.lookup(name);
    (env || this).vars.set(name, value);
  }
  declare(name: string, value: any): void {
    this.vars.set(name, value);
  }
}

const BUILTIN_CONSTANTS: Record<string, number> = {
  HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 3,
  A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, A6: 20, A7: 21,
  LED_BUILTIN: 13, true: 1, false: 0, PI: Math.PI, HALF_PI: Math.PI / 2,
  TWO_PI: Math.PI * 2, DEG_TO_RAD: Math.PI / 180, RAD_TO_DEG: 180 / Math.PI,
  DHT11: 11, DHT22: 22, DHT21: 21, CHANGE: 1, FALLING: 2, RISING: 3,
  LSBFIRST: 0, MSBFIRST: 1, DEFAULT: 1, INTERNAL: 2, EXTERNAL: 0,
  HEX: 16, DEC: 10, OCT: 8, BIN: 2,
  // Uno bus pins (Arduino core constants)
  SS: 10, MOSI: 11, MISO: 12, SCK: 13, SDA: 18, SCL: 19,
  // SPI modes / clock dividers
  SPI_MODE0: 0, SPI_MODE1: 4, SPI_MODE2: 8, SPI_MODE3: 12,
  SPI_CLOCK_DIV2: 4, SPI_CLOCK_DIV4: 0, SPI_CLOCK_DIV8: 5,
  SPI_CLOCK_DIV16: 1, SPI_CLOCK_DIV32: 6, SPI_CLOCK_DIV64: 2, SPI_CLOCK_DIV128: 3,
  // AVR SPI register bits (SPCR / SPSR)
  SPIE: 7, SPE: 6, DORD: 5, MSTR: 4, CPOL: 3, CPHA: 2, SPR1: 1, SPR0: 0,
  SPIF: 7, WCOL: 6, SPI2X: 0,
  // RF24 (nRF24L01) PA levels / data rates / CRC lengths
  RF24_PA_MIN: 0, RF24_PA_LOW: 1, RF24_PA_HIGH: 2, RF24_PA_MAX: 3, RF24_PA_ERROR: 4,
  RF24_1MBPS: 0, RF24_2MBPS: 1, RF24_250KBPS: 2,
  RF24_CRC_DISABLED: 0, RF24_CRC_8: 1, RF24_CRC_16: 2,
  // GY-87 libraries: Adafruit_MPU6050 ranges / filter bandwidths
  MPU6050_RANGE_2_G: 0, MPU6050_RANGE_4_G: 1, MPU6050_RANGE_8_G: 2, MPU6050_RANGE_16_G: 3,
  MPU6050_RANGE_250_DEG: 0, MPU6050_RANGE_500_DEG: 1, MPU6050_RANGE_1000_DEG: 2, MPU6050_RANGE_2000_DEG: 3,
  MPU6050_BAND_260_HZ: 0, MPU6050_BAND_184_HZ: 1, MPU6050_BAND_94_HZ: 2,
  MPU6050_BAND_44_HZ: 3, MPU6050_BAND_21_HZ: 4, MPU6050_BAND_10_HZ: 5, MPU6050_BAND_5_HZ: 6,
  // HMC5883L (I2Cdev) gain / mode constants sketches pass to setters
  HMC5883L_GAIN_1090: 1, HMC5883L_MODE_CONTINUOUS: 0, HMC5883L_MODE_SINGLE: 1,
  // BMP085/BMP180 oversampling modes
  BMP085_ULTRALOWPOWER: 0, BMP085_STANDARD: 1, BMP085_HIGHRES: 2, BMP085_ULTRAHIGHRES: 3,
};

function truthy(v: any): boolean {
  if (typeof v === 'string') return v.length > 0;
  return Boolean(v) && v === v; // NaN is falsy here for student code safety
}

function toNumber(v: any): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function formatArduinoValue(v: any): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return 'nan';
    if (Number.isInteger(v)) return String(v);
    return v.toFixed(2);
  }
  return String(v);
}

/**
 * Pipe address as written in a sketch -> one canonical string, so the
 * forms students actually use all match each other:
 *   "00001"  ·  const byte address[6] = "00001"  ·  {'0','0','0','0','1'}
 *   0xF0F0F0F0E1LL (the classic GettingStarted address)
 */
export function normalizePipeAddress(value: any): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    if (value.length === 1 && typeof value[0] === 'string') return value[0].trim();
    const bytes = value.map((v) => Math.trunc(toNumber(v)) & 0xff);
    if (bytes.every((b) => b >= 32 && b < 127)) {
      return String.fromCharCode(...bytes).trim();
    }
    return '0x' + bytes.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return '0x' + Math.trunc(value).toString(16).toUpperCase();
  }
  return String(value ?? '').trim();
}

/** Encode a write(&data, size) payload the way it goes over the air. */
function encodeRadioPacket(value: any, size?: number): RadioPacket {
  if (typeof value === 'string') {
    return { bytes: [...new TextEncoder().encode(value)].slice(0, 32) };
  }
  if (Array.isArray(value)) {
    if (value.length === 1 && typeof value[0] === 'string') {
      return { bytes: [...new TextEncoder().encode(value[0])].slice(0, 32) };
    }
    const values = value.map((v) => toNumber(v));
    // byte array: one byte each. int array (values past a byte): each
    // value little-endian 2 bytes, like an AVR int[ ] in memory.
    const wide = values.some((v) => !Number.isInteger(v) || v > 255 || v < 0);
    const bytes: number[] = [];
    for (const v of values) {
      if (wide) {
        const n = Math.trunc(v);
        bytes.push(n & 0xff, (n >> 8) & 0xff);
      } else {
        bytes.push(Math.trunc(v) & 0xff);
      }
    }
    return { bytes: bytes.slice(0, 32), values };
  }
  const n = toNumber(value);
  if (!Number.isInteger(n)) {
    const buf = new DataView(new ArrayBuffer(4));
    buf.setFloat32(0, n, true);
    return { bytes: [...new Uint8Array(buf.buffer)], values: [n], isFloat: true };
  }
  // Integer scalar: little-endian, at least `size` bytes and wide enough
  // for the value (sizeof(int) is 2 on AVR even though the interpreter
  // reports 1 for a scalar, so a value of 300 must still arrive as 300).
  let width = Math.max(1, Math.min(4, size ?? 1));
  while (width < 4 && (n > Math.pow(2, width * 8 - 1) - 1 || n < -Math.pow(2, width * 8 - 1))) width++;
  const bytes: number[] = [];
  for (let i = 0; i < width; i++) bytes.push((n >> (8 * i)) & 0xff);
  return { bytes, values: [n] };
}

/** Decode a packet into a scalar variable (int / byte / float). */
function decodeRadioScalar(packet: RadioPacket): number {
  if (packet.values && packet.values.length >= 1) return packet.values[0];
  if (packet.bytes.length === 0) return 0;
  let n = 0;
  packet.bytes.slice(0, 4).forEach((b, i) => { n |= (b & 0xff) << (8 * i); });
  return n;
}

interface LibraryObject {
  __lib: string;
  pin?: number;
  args: any[];
  attachedPin?: number;
  lastAngle?: number;
  uid?: { size: number; uidByte: number[]; sak: number };
  serialPins?: { rx: number; tx: number };
  // sensors_event_t fields (Adafruit unified sensor, GY-87 libraries)
  acceleration?: { x: number; y: number; z: number };
  gyro?: { x: number; y: number; z: number };
  magnetic?: { x: number; y: number; z: number };
  temperature?: number;
  pressure?: number;
}

type InterruptMode = 'LOW' | 'HIGH' | 'CHANGE' | 'FALLING' | 'RISING';

interface InterruptRegistration {
  handler: string;
  mode: InterruptMode;
  /** Last sampled level; null until the first poll after attach (baseline). */
  lastLevel: number | null;
  /** Poll token at which a level-triggered ISR last fired (once per tick). */
  lastLevelToken?: number;
}

export class ArduinoRuntime {
  private functions: Map<string, Node>;
  private interrupts = new Map<number, InterruptRegistration>();
  private interruptsEnabled = true;
  private inInterrupt = false;
  private globals = new Env();
  private macros: Map<string, string>;
  private generator: Generator<YieldEvent, void, void> | null = null;
  private started = false;
  /** Virtual time (ms) at which the current delay ends. */
  wakeAtMs = 0;
  private virtualNowMs = 0;
  error: SketchError | null = null;
  private ops = 0;
  private static OPS_PER_SLICE = 60000;

  private host: ArduinoHost;
  /** Point the running sketch at the latest circuit snapshot (live slider/wire changes). */
  setHost(host: ArduinoHost): void {
    this.host = host;
  }

  constructor(source: string, host: ArduinoHost) {
    this.host = host;
    this.macros = new Map();
    const tokens = lex(source, this.macros);
    const program = new Parser(tokens).parseProgram();
    this.functions = program.functions;
    this.programGlobals = program.globals;
  }

  private programGlobals: Node[] = [];

  get hasSetupAndLoop(): boolean {
    return this.functions.has('setup') && this.functions.has('loop');
  }

  /**
   * Run the sketch forward until virtual time `untilMs` (or an op budget is
   * hit). Returns serial/log events are delivered through the host.
   */
  advance(untilMs: number): void {
    if (this.error) return;
    try {
      if (!this.generator) {
        this.generator = this.main();
      }
      let guard = 0;
      while (this.wakeAtMs <= untilMs && guard++ < 10000) {
        this.ops = 0;
        const step = this.generator.next();
        if (step.done) {
          // loop() returned without delaying forever — restart loop next slice
          this.generator = this.mainLoopOnly();
          if (this.wakeAtMs > untilMs) break;
          continue;
        }
        const event = step.value as YieldEvent;
        if (event.type === 'delay') {
          this.virtualNowMs = Math.max(this.virtualNowMs, this.wakeAtMs, this.host.nowMs());
          this.wakeAtMs = this.virtualNowMs + event.ms;
          this.virtualNowMs = this.wakeAtMs;
          // host clock is driven by the engine; engine sets nowMs() to the
          // wake time before calling advance again. If the delay ends within
          // this slice, keep running.
          if (this.wakeAtMs > untilMs) break;
        } else if (event.type === 'budget') {
          break; // resume next slice; prevents freezing on tight loops
        }
      }
    } catch (e) {
      if (e instanceof SketchError) this.error = e;
      else this.error = new SketchError(e instanceof Error ? e.message : String(e));
    }
  }

  /**
   * Sample every registered interrupt pin against the real wired circuit and
   * run the ISR for any edge (RISING/FALLING/CHANGE) or active level
   * (LOW/HIGH). The engine calls this before and after each advance() slice,
   * so an edge that arrives while loop() is suspended in delay() still fires
   * — like real hardware. `token` identifies one engine tick so a
   * level-triggered ISR fires at most once per tick. Unwired pins report a
   * null level and never fire.
   */
  pollInterrupts(token?: number): void {
    if (this.error || this.inInterrupt || this.interrupts.size === 0) return;
    for (const [pin, reg] of [...this.interrupts.entries()]) {
      // A detach/re-attach from inside an ISR replaces the registration.
      if (this.interrupts.get(pin) !== reg) continue;
      const level = this.host.interruptPinLevel(pin);
      if (level === null) continue;
      const previous = reg.lastLevel;
      reg.lastLevel = level;
      if (!this.interruptsEnabled) continue;
      let fire = false;
      switch (reg.mode) {
        case 'RISING': fire = previous === 0 && level === 1; break;
        case 'FALLING': fire = previous === 1 && level === 0; break;
        case 'CHANGE': fire = previous !== null && previous !== level; break;
        case 'LOW':
        case 'HIGH': {
          const active = reg.mode === 'LOW' ? level === 0 : level === 1;
          fire = active && reg.lastLevelToken !== token;
          if (fire) reg.lastLevelToken = token;
          break;
        }
      }
      if (fire) this.runInterruptHandler(reg.handler);
      if (this.error) return;
    }
  }

  /** True once setup() has run (engine interleaves first slices until then). */
  get hasStarted(): boolean {
    return this.started;
  }

  /**
   * Run a sketch callback synchronously (Wire.onReceive/onRequest handler,
   * SPI slave ISR) — like real hardware interrupting whatever loop() was
   * doing. delay() yields inside the callback are ignored.
   */
  invokeCallback(name: string, args: any[] = []): void {
    const fn = this.functions.get(name);
    if (!fn || this.error) return;
    const wasInInterrupt = this.inInterrupt;
    this.inInterrupt = true;
    try {
      const gen = this.callFunction(fn, args);
      let guard = 0;
      let step = gen.next();
      while (!step.done && guard++ < 10000) step = gen.next();
    } catch (e) {
      this.error = e instanceof SketchError ? e : new SketchError(e instanceof Error ? e.message : String(e));
    } finally {
      this.inInterrupt = wasInInterrupt;
      this.ops = 0;
    }
  }

  /** Fire ISR(SPI_STC_vect) if the sketch defines one. Returns whether it ran. */
  invokeSpiInterrupt(): boolean {
    if (!this.functions.has('__isr_SPI_STC_vect')) return false;
    this.invokeCallback('__isr_SPI_STC_vect');
    return true;
  }

  private runInterruptHandler(name: string): void {
    const fn = this.functions.get(name);
    if (!fn) {
      this.error = new SketchError(`Interrupt handler '${name}' was not declared in this scope`);
      return;
    }
    this.inInterrupt = true;
    try {
      // Drain the ISR synchronously. delay() inside an ISR is a classic
      // Arduino mistake; here its yield is ignored so the main sketch's
      // virtual clock is never disturbed by interrupt code.
      const gen = this.callFunction(fn, []);
      let guard = 0;
      let step = gen.next();
      while (!step.done && guard++ < 10000) step = gen.next();
    } catch (e) {
      this.error = e instanceof SketchError ? e : new SketchError(e instanceof Error ? e.message : String(e));
    } finally {
      this.inInterrupt = false;
      this.ops = 0;
    }
  }

  /** Uno interrupt numbers: 0 -> pin 2, 1 -> pin 3; a pin number passes through. */
  private interruptPinFromArg(value: number): number {
    const n = Math.trunc(value);
    if (n === 0) return 2;
    if (n === 1) return 3;
    return n;
  }

  private *main(): Generator<YieldEvent, void, void> {
    for (const g of this.programGlobals) yield* this.execStatement(g, this.globals);
    const setup = this.functions.get('setup');
    if (setup) yield* this.callFunction(setup, []);
    this.started = true;
    yield* this.mainLoopOnly();
  }

  private *mainLoopOnly(): Generator<YieldEvent, void, void> {
    const loop = this.functions.get('loop');
    if (!loop) return;
    for (;;) {
      yield* this.callFunction(loop, []);
      // A loop() with no delay would spin forever inside one slice; the op
      // budget in tick() yields control back to the engine periodically.
      if (++this.ops > ArduinoRuntime.OPS_PER_SLICE) {
        this.ops = 0;
        yield { type: 'budget' };
      }
    }
  }

  private *tick(): Generator<YieldEvent, void, void> {
    if (++this.ops > ArduinoRuntime.OPS_PER_SLICE) {
      this.ops = 0;
      yield { type: 'budget' };
    }
  }

  private *callFunction(fn: Node, args: any[]): Generator<YieldEvent, any, void> {
    const env = new Env(this.globals);
    fn.params.forEach((p: any, idx: number) => {
      env.declare(p.name, idx < args.length ? args[idx] : 0);
    });
    try {
      yield* this.execBlock(fn.body, env);
    } catch (e) {
      if (e instanceof ReturnSignal) return e.value;
      throw e;
    }
    return 0;
  }

  private *execBlock(block: Node, env: Env): Generator<YieldEvent, void, void> {
    const scope = new Env(env);
    for (const stmt of block.stmts) yield* this.execStatement(stmt, scope);
  }

  private *execStatement(node: Node, env: Env): Generator<YieldEvent, void, void> {
    yield* this.tick();
    switch (node.kind) {
      case 'empty': return;
      case 'block': yield* this.execBlock(node, env); return;
      case 'decl': {
        for (const d of node.decls) {
          let value: any = 0;
          if (d.init) value = yield* this.evalExpr(d.init, env);
          else if (d.isArray) {
            const size = d.arraySize ? toNumber(yield* this.evalExpr(d.arraySize, env)) : 0;
            value = new Array(Math.max(0, size)).fill(0);
          }
          if (d.isArray && !Array.isArray(value)) value = [value];
          env.declare(d.name, value);
        }
        return;
      }
      case 'object': {
        const args: any[] = [];
        for (const a of node.args) args.push(yield* this.evalExpr(a, env));
        for (const name of node.names || [node.name]) {
          const obj: LibraryObject = { __lib: node.className, args, pin: args.length ? toNumber(args[0]) : undefined };
          if (node.className === 'sensors_event_t') {
            // Adafruit unified-sensor event: getEvent() fills these in.
            obj.acceleration = { x: 0, y: 0, z: 0 };
            obj.gyro = { x: 0, y: 0, z: 0 };
            obj.magnetic = { x: 0, y: 0, z: 0 };
            obj.temperature = 0;
            obj.pressure = 0;
          }
          env.declare(name, obj);
        }
        if (node.className === 'LiquidCrystal_I2C') {
          this.host.lcdInit(toNumber(args[0] ?? 0x27), toNumber(args[1] ?? 16), toNumber(args[2] ?? 2));
        }
        return;
      }
      case 'exprStmt': yield* this.evalExpr(node.expr, env); return;
      case 'if': {
        const cond = yield* this.evalExpr(node.cond, env);
        if (truthy(cond)) yield* this.execStatement(node.thenBranch, env);
        else if (node.elseBranch) yield* this.execStatement(node.elseBranch, env);
        return;
      }
      case 'while': {
        while (truthy(yield* this.evalExpr(node.cond, env))) {
          yield* this.tick();
          try { yield* this.execStatement(node.body, env); }
          catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) continue;
            throw e;
          }
        }
        return;
      }
      case 'doWhile': {
        for (;;) {
          yield* this.tick();
          try { yield* this.execStatement(node.body, env); }
          catch (e) {
            if (e instanceof BreakSignal) break;
            if (!(e instanceof ContinueSignal)) throw e;
          }
          if (!truthy(yield* this.evalExpr(node.cond, env))) break;
        }
        return;
      }
      case 'for': {
        const scope = new Env(env);
        if (node.init) yield* this.execStatement(node.init, scope);
        for (;;) {
          yield* this.tick();
          if (node.cond && !truthy(yield* this.evalExpr(node.cond, scope))) break;
          try { yield* this.execStatement(node.body, scope); }
          catch (e) {
            if (e instanceof BreakSignal) break;
            if (!(e instanceof ContinueSignal)) throw e;
          }
          if (node.step) yield* this.evalExpr(node.step, scope);
        }
        return;
      }
      case 'switch': {
        const value = yield* this.evalExpr(node.expr, env);
        let start = node.cases.findIndex((c: Node) => c.value === null);
        for (let idx = 0; idx < node.cases.length; idx++) {
          const c = node.cases[idx];
          if (c.value !== null && (yield* this.evalExpr(c.value, env)) === value) { start = idx; break; }
        }
        if (start < 0) return;
        try {
          for (let idx = start; idx < node.cases.length; idx++) {
            for (const stmt of node.cases[idx].stmts) yield* this.execStatement(stmt, env);
          }
        } catch (e) {
          if (!(e instanceof BreakSignal)) throw e;
        }
        return;
      }
      case 'return': {
        const value = node.expr ? yield* this.evalExpr(node.expr, env) : 0;
        throw new ReturnSignal(value);
      }
      case 'break': throw new BreakSignal();
      case 'continue': throw new ContinueSignal();
      default:
        throw new SketchError(`Unsupported statement '${node.kind}'`, node.line);
    }
  }

  private resolveName(name: string, env: Env): any {
    const value = env.get(name);
    if (value !== undefined) return value;
    // AVR SPI registers are hardware, not variables: SPDR/SPSR/SPCR.
    if ((name === 'SPDR' || name === 'SPSR' || name === 'SPCR') && this.host.spiRegisterRead) {
      return this.host.spiRegisterRead(name);
    }
    if (name in BUILTIN_CONSTANTS) return BUILTIN_CONSTANTS[name];
    if (this.macros.has(name)) {
      const raw = this.macros.get(name)!;
      const num = Number(raw);
      if (Number.isFinite(num)) return num;
      const inner = env.get(raw);
      if (inner !== undefined) return inner;
      if (raw in BUILTIN_CONSTANTS) return BUILTIN_CONSTANTS[raw];
      return raw.replace(/^"|"$/g, '');
    }
    throw new SketchError(`'${name}' was not declared in this scope`);
  }

  private *evalExpr(node: Node, env: Env): Generator<YieldEvent, any, void> {
    switch (node.kind) {
      case 'num': return node.value;
      case 'str': return node.value;
      case 'id': return this.resolveName(node.name, env);
      case 'arrayLit': {
        const out: any[] = [];
        for (const item of node.items) out.push(yield* this.evalExpr(item, env));
        return out;
      }
      case 'comma':
        yield* this.evalExpr(node.left, env);
        return yield* this.evalExpr(node.right, env);
      case 'ternary':
        return truthy(yield* this.evalExpr(node.cond, env))
          ? yield* this.evalExpr(node.thenExpr, env)
          : yield* this.evalExpr(node.elseExpr, env);
      case 'cast': {
        const v = yield* this.evalExpr(node.expr, env);
        if (/float|double/.test(node.type)) return toNumber(v);
        if (/char|byte|uint8/.test(node.type)) return Math.trunc(toNumber(v)) & 0xff;
        if (/bool/.test(node.type)) return truthy(v) ? 1 : 0;
        return Math.trunc(toNumber(v));
      }
      case 'unary': {
        const v = yield* this.evalExpr(node.expr, env);
        switch (node.op) {
          case '!': return truthy(v) ? 0 : 1;
          case '~': return ~Math.trunc(toNumber(v));
          case '-': return -toNumber(v);
          case '+': return toNumber(v);
          case '&': return v; // address-of: library objects pass by reference here
          case '*': return v; // dereference
        }
        return 0;
      }
      case 'binary': return yield* this.evalBinary(node, env);
      case 'assign': {
        let value = yield* this.evalExpr(node.value, env);
        if (node.op !== '=') {
          const current = yield* this.evalExpr(node.target, env);
          value = this.applyBinary(node.op.slice(0, -1), current, value);
        }
        yield* this.assignTo(node.target, value, env);
        return value;
      }
      case 'preInc': {
        const current = toNumber(yield* this.evalExpr(node.target, env));
        const value = current + (node.op === '++' ? 1 : -1);
        yield* this.assignTo(node.target, value, env);
        return value;
      }
      case 'postInc': {
        const current = toNumber(yield* this.evalExpr(node.target, env));
        yield* this.assignTo(node.target, current + (node.op === '++' ? 1 : -1), env);
        return current;
      }
      case 'index': {
        const target = yield* this.evalExpr(node.target, env);
        const index = Math.trunc(toNumber(yield* this.evalExpr(node.index, env)));
        if (Array.isArray(target)) return target[index] ?? 0;
        if (typeof target === 'string') return target.charCodeAt(index) || 0;
        return 0;
      }
      case 'member': {
        // Member access without call (rare in sketches) — return object marker
        const target = yield* this.evalExpr(node.target, env);
        if (target && typeof target === 'object' && node.member in target) return target[node.member];
        return 0;
      }
      case 'call': return yield* this.evalCall(node, env);
      default:
        throw new SketchError(`Unsupported expression '${node.kind}'`, node.line);
    }
  }

  private *assignTo(target: Node, value: any, env: Env): Generator<YieldEvent, void, void> {
    if (target.kind === 'id') {
      if ((target.name === 'SPDR' || target.name === 'SPSR' || target.name === 'SPCR') &&
          !env.lookup(target.name) && this.host.spiRegisterWrite) {
        this.host.spiRegisterWrite(target.name, Math.trunc(toNumber(value)) & 0xff);
        return;
      }
      if (env.lookup(target.name)) env.set(target.name, value);
      else env.declare(target.name, value);
      return;
    }
    if (target.kind === 'index') {
      const arr = yield* this.evalExpr(target.target, env);
      const index = Math.trunc(toNumber(yield* this.evalExpr(target.index, env)));
      if (Array.isArray(arr)) arr[index] = value;
      return;
    }
    if (target.kind === 'member') {
      const obj = yield* this.evalExpr(target.target, env);
      if (obj && typeof obj === 'object') obj[target.member] = value;
      return;
    }
    throw new SketchError('Invalid assignment target', target.line);
  }

  private applyBinary(op: string, a: any, b: any): any {
    switch (op) {
      case '+':
        if (typeof a === 'string' || typeof b === 'string') {
          return formatArduinoValue(a) + formatArduinoValue(b);
        }
        return toNumber(a) + toNumber(b);
      case '-': return toNumber(a) - toNumber(b);
      case '*': return toNumber(a) * toNumber(b);
      case '/': {
        const divisor = toNumber(b);
        if (divisor === 0) return 0;
        const result = toNumber(a) / divisor;
        // Arduino integer division when both sides are integers
        return Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(result) : result;
      }
      case '%': {
        const divisor = Math.trunc(toNumber(b));
        return divisor === 0 ? 0 : Math.trunc(toNumber(a)) % divisor;
      }
      case '==': return a === b || toNumber(a) === toNumber(b) ? 1 : 0;
      case '!=': return a !== b && toNumber(a) !== toNumber(b) ? 1 : 0;
      case '<': return toNumber(a) < toNumber(b) ? 1 : 0;
      case '>': return toNumber(a) > toNumber(b) ? 1 : 0;
      case '<=': return toNumber(a) <= toNumber(b) ? 1 : 0;
      case '>=': return toNumber(a) >= toNumber(b) ? 1 : 0;
      case '<<': return Math.trunc(toNumber(a)) << Math.trunc(toNumber(b));
      case '>>': return Math.trunc(toNumber(a)) >> Math.trunc(toNumber(b));
      case '&': return Math.trunc(toNumber(a)) & Math.trunc(toNumber(b));
      case '|': return Math.trunc(toNumber(a)) | Math.trunc(toNumber(b));
      case '^': return Math.trunc(toNumber(a)) ^ Math.trunc(toNumber(b));
      default: return 0;
    }
  }

  private *evalBinary(node: Node, env: Env): Generator<YieldEvent, any, void> {
    if (node.op === '&&') {
      const left = yield* this.evalExpr(node.left, env);
      if (!truthy(left)) return 0;
      return truthy(yield* this.evalExpr(node.right, env)) ? 1 : 0;
    }
    if (node.op === '||') {
      const left = yield* this.evalExpr(node.left, env);
      if (truthy(left)) return 1;
      return truthy(yield* this.evalExpr(node.right, env)) ? 1 : 0;
    }
    const a = yield* this.evalExpr(node.left, env);
    const b = yield* this.evalExpr(node.right, env);
    return this.applyBinary(node.op, a, b);
  }

  private *evalCall(node: Node, env: Env): Generator<YieldEvent, any, void> {
    const callee = node.callee;

    // Interrupt registration: the ISR argument is a function name, not a
    // value, so it must be read from the AST before generic arg evaluation
    // (which would throw "'onPress' was not declared"). The mode is also
    // read by name when possible, because HIGH (1) and CHANGE (1) share a
    // numeric value on AVR but mean different trigger conditions.
    if (callee.kind === 'id' && (callee.name === 'attachInterrupt' || callee.name === 'detachInterrupt' || callee.name === 'digitalPinToInterrupt')) {
      const pinArg = node.args.length ? toNumber(yield* this.evalExpr(node.args[0], env)) : 0;
      if (callee.name === 'digitalPinToInterrupt') {
        const pin = Math.trunc(pinArg);
        return pin === 2 ? 0 : pin === 3 ? 1 : -1;
      }
      const pin = this.interruptPinFromArg(pinArg);
      if (callee.name === 'detachInterrupt') {
        this.interrupts.delete(pin);
        return 0;
      }
      const handlerNode = node.args[1];
      const handler = handlerNode?.kind === 'id' ? handlerNode.name
        : handlerNode?.kind === 'unary' && handlerNode.expr?.kind === 'id' ? handlerNode.expr.name
        : null;
      if (!handler || !this.functions.has(handler)) {
        throw new SketchError(`attachInterrupt: '${handler ?? '?'}' is not a function in this sketch`, node.line);
      }
      const modeNode = node.args[2];
      let mode: InterruptMode = 'CHANGE';
      if (modeNode?.kind === 'id' && ['LOW', 'HIGH', 'CHANGE', 'FALLING', 'RISING'].includes(modeNode.name)) {
        mode = modeNode.name as InterruptMode;
      } else if (modeNode) {
        const numeric = Math.trunc(toNumber(yield* this.evalExpr(modeNode, env)));
        mode = numeric === 0 ? 'LOW' : numeric === 2 ? 'FALLING' : numeric === 3 ? 'RISING' : 'CHANGE';
      }
      // lastLevel stays null: the first poll after attach only records the
      // baseline, so attaching while the button is already pressed (or
      // before pinMode(INPUT_PULLUP) takes effect) fires nothing spurious.
      this.interrupts.set(pin, { handler, mode, lastLevel: null });
      return 0;
    }

    // Wire.onReceive(handler) / Wire.onRequest(handler): the argument is a
    // function name, read from the AST like attachInterrupt's ISR.
    if (callee.kind === 'member' && callee.target.kind === 'id' && callee.target.name === 'Wire' &&
        (callee.member === 'onReceive' || callee.member === 'onRequest')) {
      const handlerNode = node.args[0];
      const handler = handlerNode?.kind === 'id' ? handlerNode.name
        : handlerNode?.kind === 'unary' && handlerNode.expr?.kind === 'id' ? handlerNode.expr.name
        : null;
      if (!handler || !this.functions.has(handler)) {
        throw new SketchError(`Wire.${callee.member}: '${handler ?? '?'}' is not a function in this sketch`, node.line);
      }
      if (callee.member === 'onReceive') {
        this.host.wireOnReceive?.((byteCount) => this.invokeCallback(handler, [byteCount]));
      } else {
        this.host.wireOnRequest?.(() => this.invokeCallback(handler, []));
      }
      return 0;
    }

    // RF24 read(&data, sizeof(data)): the first argument is the ADDRESS of
    // the receiving variable, so it must be read from the AST — the packet
    // is assigned into that variable, like the real library memcpy's into
    // it. write(&data, sizeof(data)) likewise encodes the variable itself.
    if (callee.kind === 'member' && (callee.member === 'read' || callee.member === 'write') &&
        !(callee.target.kind === 'id' && ['Serial', 'Wire', 'SPI'].includes(callee.target.name))) {
      const target = yield* this.evalExpr(callee.target, env);
      if (target && typeof target === 'object' && target.__lib === 'RF24') {
        const cePin = Math.trunc(toNumber(target.args[0] ?? 7));
        const csnPin = Math.trunc(toNumber(target.args[1] ?? 8));
        const varNode = node.args[0]?.kind === 'unary' && node.args[0].op === '&'
          ? node.args[0].expr : node.args[0];
        if (callee.member === 'write') {
          const value = node.args.length ? yield* this.evalExpr(node.args[0], env) : 0;
          const size = node.args.length > 1
            ? Math.trunc(toNumber(yield* this.evalExpr(node.args[1], env))) : undefined;
          const packet = encodeRadioPacket(value, size);
          return this.host.radioWrite?.(cePin, csnPin, packet) ? 1 : 0;
        }
        const packet = this.host.radioRead?.(cePin, csnPin) ?? null;
        if (!packet) return 0;
        if (varNode?.kind === 'id') {
          const current = env.get(varNode.name);
          const decoded = Array.isArray(current)
            ? (packet.values && packet.values.length > 1 ? [...packet.values] : [...packet.bytes])
            : decodeRadioScalar(packet);
          yield* this.assignTo(varNode, decoded, env);
        }
        return 1;
      }
      // Not a radio: fall through to the generic path (Wire.read, Serial…).
      // The target was already evaluated once; evaluating it again below is
      // side-effect free for library objects.
    }

    if (callee.kind === 'member' &&
        ['getAcceleration', 'getRotation', 'getMotion6'].includes(callee.member)) {
      const target = yield* this.evalExpr(callee.target, env);
      if (target && typeof target === 'object' &&
          (target.__lib === 'MPU6050' || target.__lib === 'Adafruit_MPU6050')) {
        const reading = this.host.gy87Read?.() ?? null;
        const raw = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v)));
        const values = callee.member === 'getAcceleration'
          ? [raw((reading?.ax ?? 0) / 9.80665 * 16384), raw((reading?.ay ?? 0) / 9.80665 * 16384), raw((reading?.az ?? 0) / 9.80665 * 16384)]
          : callee.member === 'getRotation'
            ? [raw((reading?.gx ?? 0) * 180 / Math.PI * 131), raw((reading?.gy ?? 0) * 180 / Math.PI * 131), raw((reading?.gz ?? 0) * 180 / Math.PI * 131)]
            : [raw((reading?.ax ?? 0) / 9.80665 * 16384), raw((reading?.ay ?? 0) / 9.80665 * 16384), raw((reading?.az ?? 0) / 9.80665 * 16384),
               raw((reading?.gx ?? 0) * 180 / Math.PI * 131), raw((reading?.gy ?? 0) * 180 / Math.PI * 131), raw((reading?.gz ?? 0) * 180 / Math.PI * 131)];
        for (let i = 0; i < values.length && i < node.args.length; i++) {
          const varNode = node.args[i]?.kind === 'unary' && node.args[i].op === '&'
            ? node.args[i].expr : node.args[i];
          if (varNode?.kind === 'id') yield* this.assignTo(varNode, values[i], env);
        }
        return 0;
      }
    }

    const args: any[] = [];
    for (const a of node.args) args.push(yield* this.evalExpr(a, env));
    const num = (idx: number, fallback = 0) => (idx < args.length ? toNumber(args[idx]) : fallback);

    // Method calls: Serial.println, servo.write, dht.readTemperature, lcd.print
    if (callee.kind === 'member') {
      const method = callee.member as string;
      if (callee.target.kind === 'id' && callee.target.name === 'SPI') return this.spiCall(method, args);
      if (callee.target.kind === 'id' && callee.target.name === 'Wire') return this.wireCall(method, args);
      if (callee.target.kind === 'id' && callee.target.name === 'Serial') {
        return this.serialCall(method, args);
      }
      const target = (yield* this.evalExpr(callee.target, env)) as LibraryObject | string | any[];
      return this.libraryCall(target, method, args, node.line);
    }

    if (callee.kind !== 'id') throw new SketchError('Unsupported function call', node.line);
    const name = callee.name as string;

    switch (name) {
      case 'pinMode': this.host.pinMode(Math.trunc(num(0)), Math.trunc(num(1))); return 0;
      case 'digitalWrite': this.host.digitalWrite(Math.trunc(num(0)), num(1) ? 1 : 0); return 0;
      case 'digitalRead': return this.host.digitalRead(Math.trunc(num(0)));
      case 'analogWrite': this.host.analogWrite(Math.trunc(num(0)), Math.trunc(num(1))); return 0;
      case 'analogRead': return this.host.analogRead(Math.trunc(num(0)));
      case 'analogReference': return 0;
      case 'pulseIn': return this.host.pulseIn(Math.trunc(num(0)), num(1) ? 1 : 0, args.length > 2 ? num(2) : undefined);
      case 'pulseInLong': return this.host.pulseIn(Math.trunc(num(0)), num(1) ? 1 : 0, args.length > 2 ? num(2) : undefined);
      case 'tone': this.host.tone(Math.trunc(num(0)), num(1), args.length > 2 ? num(2) : undefined); return 0;
      case 'noTone': this.host.noTone(Math.trunc(num(0))); return 0;
      case 'delay': yield { type: 'delay', ms: Math.max(0, num(0)) }; return 0;
      case 'delayMicroseconds': yield { type: 'delay', ms: Math.max(0, num(0)) / 1000 }; return 0;
      case 'millis': return Math.floor(Math.max(this.host.nowMs(), this.virtualNowMs));
      case 'micros': return Math.floor(Math.max(this.host.nowMs(), this.virtualNowMs) * 1000);
      case 'map': {
        const [x, inMin, inMax, outMin, outMax] = [num(0), num(1), num(2), num(3), num(4)];
        if (inMax === inMin) return outMin;
        return Math.trunc((x - inMin) * (outMax - outMin) / (inMax - inMin) + outMin);
      }
      case 'constrain': return Math.min(num(2), Math.max(num(1), num(0)));
      case 'min': return Math.min(num(0), num(1));
      case 'max': return Math.max(num(0), num(1));
      case 'abs': return Math.abs(num(0));
      case 'sqrt': return Math.sqrt(num(0));
      case 'pow': return Math.pow(num(0), num(1));
      case 'sq': return num(0) * num(0);
      case 'sin': return Math.sin(num(0));
      case 'cos': return Math.cos(num(0));
      case 'tan': return Math.tan(num(0));
      case 'floor': return Math.floor(num(0));
      case 'ceil': return Math.ceil(num(0));
      case 'round': return Math.round(num(0));
      case 'random': {
        if (args.length === 1) return Math.floor(Math.random() * num(0));
        return Math.floor(num(0) + Math.random() * (num(1) - num(0)));
      }
      case 'randomSeed': return 0;
      case 'isnan': return Number.isNaN(toNumber(args[0])) || args[0] === null ? 1 : 0;
      case 'bitRead': return (Math.trunc(num(0)) >> Math.trunc(num(1))) & 1;
      case 'bit': return 1 << Math.trunc(num(0));
      case '_BV': return 1 << Math.trunc(num(0));
      case 'lowByte': return Math.trunc(num(0)) & 0xff;
      case 'highByte': return (Math.trunc(num(0)) >> 8) & 0xff;
      case 'interrupts': this.interruptsEnabled = true; return 0;
      case 'noInterrupts': this.interruptsEnabled = false; return 0;
      case 'shiftOut': case 'shiftIn': return 0;
      case 'String': return formatArduinoValue(args[0]);
      case 'makeKeymap': return args[0] ?? 0;
      case 'checkForBeat': return this.host.max30102('checkForBeat');
      case 'sizeof': return Array.isArray(args[0]) ? args[0].length : 1;
      case 'int': case 'long': case 'byte': case 'char': return Math.trunc(num(0));
      case 'float': case 'double': return num(0);
    }

    const fn = this.functions.get(name);
    if (fn) return yield* this.callFunction(fn, args);
    throw new SketchError(`'${name}' was not declared in this scope`, node.line);
  }

  /** Text/byte/array argument -> raw bytes, like Arduino Stream.write. */
  private toBytes(value: any): number[] {
    if (typeof value === 'string') return [...new TextEncoder().encode(value)];
    if (Array.isArray(value)) return value.map((v) => Math.trunc(toNumber(v)) & 0xff);
    return [Math.trunc(toNumber(value)) & 0xff];
  }

  private serialCall(method: string, args: any[]): any {
    switch (method) {
      case 'begin': this.host.serialBegin(toNumber(args[0] ?? 9600)); return 0;
      case 'print': {
        const text = this.formatSerialArg(args);
        this.host.serialPrint(text, false);
        this.host.serialWriteBytes?.([...new TextEncoder().encode(text)]);
        return text.length;
      }
      case 'println': {
        const text = this.formatSerialArg(args);
        this.host.serialPrint(text, true);
        // Real println puts CR LF on the wire (the monitor shows one line).
        this.host.serialWriteBytes?.([...new TextEncoder().encode(text + '\r\n')]);
        return text.length + 2;
      }
      case 'write': {
        const bytes = this.toBytes(args[0]);
        // The monitor shows the same characters the wire carries.
        this.host.serialPrint(new TextDecoder().decode(new Uint8Array(bytes)), false);
        this.host.serialWriteBytes?.(bytes);
        return bytes.length;
      }
      case 'available': return this.host.serialAvailable();
      case 'read': return this.host.serialRead?.() ?? -1;
      case 'peek': return this.host.serialPeek?.() ?? -1;
      case 'parseInt': {
        // Consume an optionally-signed integer from the RX buffer.
        let sign = 1; let value = 0; let seenDigit = false;
        for (;;) {
          const b = this.host.serialPeek?.() ?? -1;
          if (b === -1) break;
          const ch = String.fromCharCode(b);
          if (/[0-9]/.test(ch)) { seenDigit = true; value = value * 10 + (b - 48); this.host.serialRead?.(); }
          else if (ch === '-' && !seenDigit) { sign = -1; this.host.serialRead?.(); }
          else if (seenDigit) break;
          else this.host.serialRead?.(); // skip leading junk like real parseInt
        }
        return sign * value;
      }
      case 'readString': {
        let out = '';
        for (;;) {
          const b = this.host.serialRead?.() ?? -1;
          if (b === -1) break;
          out += String.fromCharCode(b);
        }
        return out;
      }
      case 'readStringUntil': {
        const terminator = typeof args[0] === 'string' ? args[0].charCodeAt(0) : Math.trunc(toNumber(args[0]));
        let out = '';
        for (;;) {
          const b = this.host.serialRead?.() ?? -1;
          if (b === -1 || b === terminator) break;
          out += String.fromCharCode(b);
        }
        return out;
      }
      case 'flush': case 'end': return 0;
      default: return 0;
    }
  }

  private wireCall(method: string, args: any[]): any {
    const num = (idx: number, fallback = 0) => (idx < args.length ? toNumber(args[idx]) : fallback);
    switch (method) {
      case 'begin':
        this.host.wireBegin?.(args.length ? Math.trunc(num(0)) : undefined);
        return 0;
      case 'beginTransmission':
        this.host.wireBeginTransmission?.(Math.trunc(num(0)));
        return 0;
      case 'write': return this.host.wireWrite?.(this.toBytes(args[0])) ?? 0;
      case 'print': return this.host.wireWrite?.([...new TextEncoder().encode(this.formatSerialArg(args))]) ?? 0;
      case 'println': return this.host.wireWrite?.([...new TextEncoder().encode(this.formatSerialArg(args) + '\r\n')]) ?? 0;
      case 'endTransmission': return this.host.wireEndTransmission?.() ?? 2;
      case 'requestFrom': return this.host.wireRequestFrom?.(Math.trunc(num(0)), Math.trunc(num(1))) ?? 0;
      case 'available': return this.host.wireAvailable?.() ?? 0;
      case 'read': return this.host.wireRead?.() ?? -1;
      case 'peek': return this.host.wirePeek?.() ?? -1;
      case 'setClock': case 'setWireTimeout': case 'end': return 0;
      default: return 0;
    }
  }

  private spiCall(method: string, args: any[]): any {
    switch (method) {
      case 'begin': this.host.spiBegin?.(); return 0;
      case 'end': this.host.spiEnd?.(); return 0;
      case 'transfer': return this.host.spiTransfer?.(Math.trunc(toNumber(args[0])) & 0xff) ?? 0xff;
      case 'transfer16': {
        const value = Math.trunc(toNumber(args[0])) & 0xffff;
        const hi = this.host.spiTransfer?.((value >> 8) & 0xff) ?? 0xff;
        const lo = this.host.spiTransfer?.(value & 0xff) ?? 0xff;
        return (hi << 8) | lo;
      }
      case 'attachInterrupt': this.host.spiAttachInterrupt?.(); return 0;
      // Transaction/settings calls configure clock/mode; the simulated bus
      // transfers whole bytes, so they are accepted as no-ops.
      case 'beginTransaction': case 'endTransaction': case 'setClockDivider':
      case 'setBitOrder': case 'setDataMode': case 'usingInterrupt':
      case 'detachInterrupt': return 0;
      default: return 0;
    }
  }

  private formatSerialArg(args: any[]): string {
    if (args.length === 0) return '';
    const value = args[0];
    if (typeof value === 'number' && args.length > 1) {
      const baseOrDecimals = toNumber(args[1]);
      if (baseOrDecimals === 16) return Math.trunc(value).toString(16).toUpperCase();
      if (baseOrDecimals === 2) return Math.trunc(value).toString(2);
      if (baseOrDecimals === 8) return Math.trunc(value).toString(8);
      if (baseOrDecimals >= 0 && baseOrDecimals <= 6 && !Number.isInteger(value)) {
        return value.toFixed(baseOrDecimals);
      }
    }
    return formatArduinoValue(value);
  }

  private libraryCall(target: any, method: string, args: any[], line?: number): any {
    const num = (idx: number, fallback = 0) => (idx < args.length ? toNumber(args[idx]) : fallback);
    if (typeof target === 'string') {
      switch (method) {
        case 'length': return target.length;
        case 'toInt': return parseInt(target, 10) || 0;
        case 'toFloat': return parseFloat(target) || 0;
        case 'charAt': return target.charCodeAt(Math.trunc(num(0))) || 0;
        default: return 0;
      }
    }
    const obj = target as LibraryObject;
    if (!obj || typeof obj !== 'object' || !('__lib' in obj)) {
      throw new SketchError(`Cannot call .${method}() on this value`, line);
    }
    switch (obj.__lib) {
      case 'Servo': {
        if (method === 'attach') {
          obj.attachedPin = Math.trunc(num(0));
          this.host.servoAttach(obj.attachedPin);
          return 1;
        }
        if (method === 'write' && obj.attachedPin !== undefined) {
          obj.lastAngle = Math.max(0, Math.min(180, num(0)));
          this.host.servoWrite(obj.attachedPin, obj.lastAngle);
          return 0;
        }
        if (method === 'writeMicroseconds' && obj.attachedPin !== undefined) {
          obj.lastAngle = Math.max(0, Math.min(180, (num(0) - 544) / (2400 - 544) * 180));
          this.host.servoWriteMicroseconds(obj.attachedPin, num(0));
          return 0;
        }
        if (method === 'read') return Math.round(obj.lastAngle ?? 90);
        if (method === 'detach') {
          if (obj.attachedPin !== undefined) this.host.servoDetach(obj.attachedPin);
          obj.attachedPin = undefined;
          return 0;
        }
        if (method === 'attached') return obj.attachedPin !== undefined ? 1 : 0;
        return 0;
      }
      case 'DHT': {
        if (method === 'begin') return 0;
        if (method === 'readTemperature') return this.host.dhtRead(obj.pin ?? 0, 'temperature');
        if (method === 'readHumidity') return this.host.dhtRead(obj.pin ?? 0, 'humidity');
        if (method === 'computeHeatIndex') return num(0);
        return 0;
      }
      case 'OneWire': {
        return 0;
      }
      case 'DallasTemperature': {
        // The OneWire bus pin comes from the OneWire object passed in; the
        // engine resolves it through the stored constructor argument.
        const busPin = obj.args.length && typeof obj.args[0] === 'object'
          ? toNumber((obj.args[0] as LibraryObject).pin ?? 0)
          : 0;
        if (method === 'begin' || method === 'requestTemperatures') return 0;
        if (method === 'getTempCByIndex' || method === 'getTempC') return this.host.ds18b20Read(busPin);
        if (method === 'getTempFByIndex') return this.host.ds18b20Read(busPin) * 9 / 5 + 32;
        return 0;
      }
      case 'LiquidCrystal_I2C':
      case 'LiquidCrystal': {
        if (method === 'init' || method === 'begin') {
          if (args.length >= 2) this.host.lcdInit(0x27, Math.trunc(num(0)), Math.trunc(num(1)));
          return 0;
        }
        if (method === 'backlight' || method === 'noBacklight' || method === 'display' || method === 'noDisplay') return 0;
        if (method === 'clear') { this.host.lcdClear(); return 0; }
        if (method === 'setCursor') { this.host.lcdSetCursor(Math.trunc(num(0)), Math.trunc(num(1))); return 0; }
        if (method === 'print' || method === 'println' || method === 'write') {
          this.host.lcdPrint(formatArduinoValue(args[0]));
          return 0;
        }
        if (method === 'home') { this.host.lcdSetCursor(0, 0); return 0; }
        return 0;
      }
      case 'MAX30105':
      case 'MAX30102': {
        if (method === 'begin') return this.host.max30102('begin');
        if (method === 'getIR') return this.host.max30102('getIR');
        if (method === 'checkForBeat') return this.host.max30102('checkForBeat');
        if (method === 'getBPM' || method === 'getHeartRate') return this.host.max30102('getBPM');
        if (method === 'getSpO2' || method === 'readSpO2' || method === 'getOxygen') return this.host.max30102('getSpO2');
        return 0; // setup(), setPulseAmplitudeRed(), etc.
      }
      case 'Keypad': {
        if (method === 'getKey') {
          const rows = Array.isArray(obj.args[1]) ? obj.args[1].map((v: any) => Math.trunc(toNumber(v))) : [9, 8, 7, 6];
          const cols = Array.isArray(obj.args[2]) ? obj.args[2].map((v: any) => Math.trunc(toNumber(v))) : [5, 4, 3, 2];
          return this.host.keypad(rows, cols);
        }
        return 0;
      }
      case 'SoftwareSerial': {
        // A real second UART on the constructor pins (rx, tx): bytes leave
        // on the TX pin and arrive on the RX pin only when wired to the
        // other board. It does not print to the Serial Monitor.
        const rxPin = Math.trunc(toNumber(obj.args[0] ?? 10));
        const txPin = Math.trunc(toNumber(obj.args[1] ?? 11));
        switch (method) {
          case 'begin': this.host.softSerialBegin?.(rxPin, txPin, Math.trunc(num(0, 9600))); return 0;
          case 'print': {
            const bytes = [...new TextEncoder().encode(this.formatSerialArg(args))];
            this.host.softSerialWrite?.(rxPin, txPin, bytes);
            return bytes.length;
          }
          case 'println': {
            const bytes = [...new TextEncoder().encode(this.formatSerialArg(args) + '\r\n')];
            this.host.softSerialWrite?.(rxPin, txPin, bytes);
            return bytes.length;
          }
          case 'write': {
            const bytes = this.toBytes(args[0]);
            this.host.softSerialWrite?.(rxPin, txPin, bytes);
            return bytes.length;
          }
          case 'available': return this.host.softSerialAvailable?.(rxPin, txPin) ?? 0;
          case 'read': return this.host.softSerialRead?.(rxPin, txPin) ?? -1;
          case 'peek': return this.host.softSerialPeek?.(rxPin, txPin) ?? -1;
          case 'listen': return 1;
          case 'isListening': return 1;
          case 'flush': case 'end': case 'stopListening': return 0;
          default: return 0;
        }
      }
      case 'RF24': {
        // nRF24L01 radio: RF24 radio(CE, CSN). write/read are handled in
        // evalCall (they need the variable, not just its value).
        const cePin = Math.trunc(toNumber(obj.args[0] ?? 7));
        const csnPin = Math.trunc(toNumber(obj.args[1] ?? 8));
        switch (method) {
          case 'begin': return this.host.radioBegin?.(cePin, csnPin) ? 1 : 0;
          case 'setChannel': this.host.radioSetChannel?.(cePin, csnPin, Math.trunc(num(0))); return 0;
          case 'getChannel': return this.host.radioConfig?.(cePin, csnPin, 'getChannel') ?? 76;
          case 'openWritingPipe':
            this.host.radioOpenWritingPipe?.(cePin, csnPin, normalizePipeAddress(args[0]));
            return 0;
          case 'openReadingPipe':
            this.host.radioOpenReadingPipe?.(cePin, csnPin, Math.trunc(num(0)), normalizePipeAddress(args[1]));
            return 0;
          case 'closeReadingPipe':
            this.host.radioCloseReadingPipe?.(cePin, csnPin, Math.trunc(num(0)));
            return 0;
          case 'startListening': this.host.radioStartListening?.(cePin, csnPin, true); return 0;
          case 'stopListening': this.host.radioStartListening?.(cePin, csnPin, false); return 0;
          case 'available': return this.host.radioAvailable?.(cePin, csnPin) ? 1 : 0;
          case 'setPALevel': return this.host.radioConfig?.(cePin, csnPin, 'setPALevel', Math.trunc(num(0))) ?? 0;
          case 'getPALevel': return this.host.radioConfig?.(cePin, csnPin, 'getPALevel') ?? 1;
          case 'setDataRate': return this.host.radioConfig?.(cePin, csnPin, 'setDataRate', Math.trunc(num(0))) ?? 1;
          case 'setRetries': return this.host.radioConfig?.(cePin, csnPin, 'setRetries', Math.trunc(num(0)), Math.trunc(num(1))) ?? 0;
          case 'setAutoAck': return this.host.radioConfig?.(cePin, csnPin, 'setAutoAck', num(0) ? 1 : 0) ?? 0;
          case 'setCRCLength': case 'setPayloadSize': case 'setAddressWidth':
          case 'enableDynamicPayloads': case 'disableDynamicPayloads':
            return this.host.radioConfig?.(cePin, csnPin, method, Math.trunc(num(0))) ?? 0;
          case 'powerUp': return this.host.radioConfig?.(cePin, csnPin, 'powerUp') ?? 0;
          case 'powerDown': return this.host.radioConfig?.(cePin, csnPin, 'powerDown') ?? 0;
          case 'isChipConnected': return this.host.radioConfig?.(cePin, csnPin, 'isChipConnected') ?? 0;
          case 'flush_tx': case 'flush_rx':
            return this.host.radioConfig?.(cePin, csnPin, method) ?? 0;
          case 'printDetails': case 'printPrettyDetails':
            return this.host.radioConfig?.(cePin, csnPin, 'printDetails') ?? 0;
          default: return 0;
        }
      }
      case 'DFRobotDFPlayerMini': {
        const pins = obj.serialPins || { rx: 10, tx: 11 };
        const num = (i: number, d: number) => Math.trunc(toNumber(args[i] ?? d));
        if (method === 'begin') {
          const serialObj = args[0] as LibraryObject | undefined;
          if (serialObj && serialObj.__lib === 'SoftwareSerial') {
            obj.serialPins = { rx: Math.trunc(toNumber(serialObj.args[0] ?? 10)), tx: Math.trunc(toNumber(serialObj.args[1] ?? 11)) };
          }
          const p2 = obj.serialPins || pins;
          return this.host.dfplayer(p2.rx, p2.tx, 'begin') ? 1 : 0;
        }
        if (method === 'volume') return this.host.dfplayer(pins.rx, pins.tx, 'volume', num(0, 20)) ?? 0;
        if (method === 'play') return this.host.dfplayer(pins.rx, pins.tx, 'play', num(0, 1)) ?? 0;
        if (method === 'playFolder') return this.host.dfplayer(pins.rx, pins.tx, 'playFolder', num(0, 1), num(1, 1)) ?? 0;
        if (method === 'next') return this.host.dfplayer(pins.rx, pins.tx, 'next') ?? 0;
        if (method === 'previous') return this.host.dfplayer(pins.rx, pins.tx, 'previous') ?? 0;
        if (method === 'pause') return this.host.dfplayer(pins.rx, pins.tx, 'pause') ?? 0;
        if (method === 'start') return this.host.dfplayer(pins.rx, pins.tx, 'start') ?? 0;
        if (method === 'stop') return this.host.dfplayer(pins.rx, pins.tx, 'stop') ?? 0;
        return 0;
      }
      case 'MFRC522': {
        const ssPin = Math.trunc(toNumber(obj.args[0] ?? 10));
        const rstPin = Math.trunc(toNumber(obj.args[1] ?? 9));
        if (!obj.uid) obj.uid = { size: 0, uidByte: [], sak: 0 };
        if (method === 'PCD_Init' || method === 'PCD_Reset') return this.host.rfid(ssPin, rstPin, 'init') ?? 0;
        if (method === 'PICC_IsNewCardPresent') return this.host.rfid(ssPin, rstPin, 'isNew') ? 1 : 0;
        if (method === 'PICC_ReadCardSerial') {
          const bytes = this.host.rfid(ssPin, rstPin, 'read');
          if (!Array.isArray(bytes) || bytes.length === 0) return 0;
          obj.uid = { size: bytes.length, uidByte: bytes, sak: 0x08 };
          return 1;
        }
        if (method === 'PICC_HaltA') { this.host.rfid(ssPin, rstPin, 'halt'); return 0; }
        if (method === 'PCD_StopCrypto1' || method === 'PCD_SetAntennaGain') return 0;
        return 0;
      }
      case 'Adafruit_MPU6050':
      case 'MPU6050': {
        // GY-87's MPU6050. Adafruit style: begin() -> bool,
        // getEvent(&accel, &gyro, &temp) fills sensors_event_t in
        // m/s^2 + rad/s + C. I2Cdev style: initialize(),
        // testConnection() -> bool, getAcceleration/getRotation/
        // getMotion6 (handled in evalCall, raw int16 counts),
        // getTemperature() raw. getAccelerationX() etc. are the
        // float helpers some sketches use (m/s^2, deg/s).
        const r = this.host.gy87Read?.() ?? null;
        switch (method) {
          case 'begin': case 'testConnection': return r ? 1 : 0;
          case 'initialize': case 'setI2CBypassEnabled': case 'setSleepEnabled':
          case 'setAccelerometerRange': case 'setGyroRange': case 'setFilterBandwidth':
          case 'setFullScaleAccelRange': case 'setFullScaleGyroRange':
            return 0; // configuration accepted; model ranges are fixed
          case 'getEvent': {
            const fill = (ev: any, x: number, y: number, z: number, key: string) => {
              if (ev && typeof ev === 'object') ev[key] = { x, y, z };
            };
            fill(args[0], r?.ax ?? 0, r?.ay ?? 0, r?.az ?? 0, 'acceleration');
            fill(args[1], r?.gx ?? 0, r?.gy ?? 0, r?.gz ?? 0, 'gyro');
            if (args[2] && typeof args[2] === 'object') args[2].temperature = r?.temperatureC ?? 0;
            return r ? 1 : 0;
          }
          case 'getAccelerationX': return r?.ax ?? 0;
          case 'getAccelerationY': return r?.ay ?? 0;
          case 'getAccelerationZ': return r?.az ?? 0;
          case 'getRotationX': return (r?.gx ?? 0) * 180 / Math.PI;
          case 'getRotationY': return (r?.gy ?? 0) * 180 / Math.PI;
          case 'getRotationZ': return (r?.gz ?? 0) * 180 / Math.PI;
          case 'getTemperature':
            // I2Cdev raw register value; C = raw/340 + 36.53.
            return r ? Math.round((r.temperatureC - 36.53) * 340) : 0;
          case 'getTempC': case 'readTemperature': return r?.temperatureC ?? 0;
          default: return 0;
        }
      }
      case 'Adafruit_HMC5883_Unified':
      case 'HMC5883L':
      case 'HMC5883L_Simple': {
        // GY-87's compass. Adafruit style: begin() + getEvent(&event)
        // with event.magnetic in uT. Simple style: getHeading()
        // returns compass degrees 0..360 (0 = North).
        const r = this.host.gy87Read?.() ?? null;
        switch (method) {
          case 'begin': case 'testConnection': return r ? 1 : 0;
          case 'initialize': case 'setGain': case 'setMode': case 'setDeclination':
          case 'setSamplingMode': case 'setScale': case 'setMeasurementMode':
            return 0;
          case 'getEvent': {
            const ev = args[0];
            if (ev && typeof ev === 'object') {
              ev.magnetic = { x: r?.magX ?? 0, y: r?.magY ?? 0, z: r?.magZ ?? 0 };
            }
            return r ? 1 : 0;
          }
          case 'getHeading': case 'readHeading': case 'getHeadingDegrees':
            return r?.headingDeg ?? 0;
          case 'getHeadingRadians': case 'getHeadingRad':
            return (r?.headingDeg ?? 0) * Math.PI / 180;
          case 'getX': return r?.magX ?? 0;
          case 'getY': return r?.magY ?? 0;
          case 'getZ': return r?.magZ ?? 0;
          default: return 0;
        }
      }
      case 'Adafruit_BMP085':
      case 'Adafruit_BMP180':
      case 'BMP180':
      case 'BMP085': {
        // GY-87's barometer, Adafruit_BMP085 API: readTemperature()
        // C, readPressure() Pa, readAltitude(seaLevelPa) m,
        // readSealevelPressure(altitudeM) Pa.
        const r = this.host.gy87Read?.() ?? null;
        switch (method) {
          case 'begin': return r ? 1 : 0;
          case 'readTemperature': case 'getTemperature': return r?.temperatureC ?? 0;
          case 'readPressure': case 'getPressure': return r?.pressurePa ?? 0;
          case 'readAltitude': {
            if (!r) return 0;
            const seaLevel = args.length ? num(0, 101325) : 101325;
            return 44330 * (1 - Math.pow(r.pressurePa / seaLevel, 1 / 5.25588));
          }
          case 'readSealevelPressure': {
            if (!r) return 0;
            const alt = args.length ? num(0, 0) : 0;
            return r.pressurePa / Math.pow(1 - alt / 44330, 5.25588);
          }
          default: return 0;
        }
      }
      default:
        // Unknown library object: accept begin()-style calls silently so
        // sketches using extra libraries still run their core logic.
        return 0;
    }
  }
}
