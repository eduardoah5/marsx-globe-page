var MarsXNoble = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // ../../../tmp/marsx-noble-entry.js
  var marsx_noble_entry_exports = {};
  __export(marsx_noble_entry_exports, {
    getPublicKey: () => getPublicKey,
    ripemd160: () => ripemd160,
    secpUtils: () => utils,
    sha256: () => sha256
  });

  // vendor/noble-secp256k1-3.3.0/index.js
  /*! noble-secp256k1 - MIT License (c) 2019 Paul Miller (paulmillr.com) */
  var freeze = Object.freeze;
  var P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
  var N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  var Gx = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
  var Gy = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
  var secp256k1_CURVE = freeze({
    p: P,
    n: N,
    h: 1n,
    a: 0n,
    b: 7n,
    Gx,
    Gy
  });
  var L = 32;
  var isBytes = (a) => {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && a.BYTES_PER_ELEMENT === 1;
  };
  var abytes = (value, length, title = "") => {
    if (isBytes(value) && (length === void 0 || value.length === length))
      return value;
    const bytes = isBytes(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = (title ? `"${title}" ` : "") + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  };
  var abool = (value, title) => {
    if (typeof value !== "boolean")
      throw new TypeError(`"${title}" expected boolean, got type=${typeof value}`);
    return value;
  };
  var padh = (n, pad) => n.toString(16).padStart(pad, "0");
  var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => padh(i, 2));
  var bytesToHex = (bytes) => {
    const batch = [];
    let hex = "";
    for (const byte of abytes(bytes)) {
      batch.push(hexes[byte]);
      if (batch.length === 4096) {
        hex += batch.join("");
        batch.length = 0;
      }
    }
    return hex + batch.join("");
  };
  var hexToBytes = (hex) => {
    const e = "hex invalid";
    if (typeof hex !== "string")
      throw new TypeError(e);
    if (hex.length % 2 || !/^[\da-f]*$/i.test(hex))
      throw new RangeError(e);
    const array = new Uint8Array(hex.length / 2);
    for (let ai = 0, hi = 0; ai < array.length; ai++, hi += 2) {
      const n1 = hex.charCodeAt(hi);
      const n2 = hex.charCodeAt(hi + 1);
      array[ai] = ((n1 & 15) + (n1 >> 6) * 9) * 16 + (n2 & 15) + (n2 >> 6) * 9;
    }
    return array;
  };
  var concatBytes = (...arrays) => {
    let sum = 0;
    for (const a of arrays)
      sum += abytes(a).length;
    const res = new Uint8Array(sum);
    let pad = 0;
    for (const a of arrays) {
      res.set(a, pad);
      pad += a.length;
    }
    return res;
  };
  var randomBytes = (len = L) => {
    if (typeof len !== "number")
      throw new TypeError('"len" expected number, got ' + typeof len);
    if (!Number.isSafeInteger(len) || len < 0)
      throw new RangeError('"len" expected non-negative safe integer, got ' + len);
    const c = globalThis?.crypto;
    if (typeof c?.getRandomValues !== "function")
      throw new Error("crypto.getRandomValues must be defined, consider polyfill");
    return c.getRandomValues(new Uint8Array(len));
  };
  var big = BigInt;
  var arange = (n, min, max, msg = "bad number: out of range") => {
    if (typeof n !== "bigint")
      throw new TypeError("bad number: expected bigint, got " + typeof n);
    if (min <= n && n < max)
      return n;
    throw new RangeError(msg);
  };
  var M = (a, b = P) => (a %= b) >= 0n ? a : b + a;
  var invert = (number, modulo) => {
    if (number === 0n)
      throw new Error("invert: expected non-zero number");
    if (modulo <= 1n)
      throw new Error("invert: expected modulus > 1, got " + modulo);
    let a = M(number, modulo);
    let b = modulo;
    let x = 0n, u = 1n;
    while (a !== 0n) {
      const q = b / a;
      const r = b - a * q;
      const m = x - u * q;
      b = a, a = r, x = u, u = m;
    }
    const gcd = b;
    if (gcd !== 1n)
      throw new Error("invert: does not exist");
    return M(x, modulo);
  };
  var apoint = (p) => {
    if (p instanceof Point)
      return p;
    throw new TypeError("Point expected");
  };
  var E_BADPOINT = "bad point: not on curve";
  var koblitz = (x) => M(M(x * x) * x + 7n);
  var FpIsValid = (n) => arange(n, 0n, P);
  var FpIsValidNot0 = (n) => arange(n, 1n, P);
  var FnIsValidNot0 = (n) => arange(n, 1n, N);
  var isEven = (y) => !(y & 1n);
  var getPrefix = (y) => Uint8Array.of(isEven(y) ? 2 : 3);
  var lift_x = (x) => {
    const c = koblitz(FpIsValidNot0(x));
    let r = 1n;
    for (let num = c, e = (P + 1n) / 4n; e > 0n; e >>= 1n) {
      if (e & 1n)
        r = r * num % P;
      num = num * num % P;
    }
    if (M(r * r) !== c)
      throw new Error("sqrt invalid");
    return new Point(x, isEven(r) ? r : M(-r), 1n);
  };
  var Point = class _Point {
    static BASE;
    static ZERO;
    X;
    Y;
    Z;
    constructor(X, Y, Z) {
      this.X = FpIsValid(X);
      this.Y = FpIsValidNot0(Y);
      this.Z = FpIsValid(Z);
      freeze(this);
    }
    /** Returns the shared curve metadata object by reference.
     * It is readonly only at type level, and mutating it won't retarget arithmetic,
     * which already uses module-load snapshots. */
    static CURVE() {
      return secp256k1_CURVE;
    }
    /** Create 3d xyz point from 2d xy. (0, 0) => (0, 1, 0), not (0, 0, 1) */
    static fromAffine(ap) {
      const { x, y } = ap;
      return x === 0n && y === 0n ? I : new _Point(x, y, 1n);
    }
    /** Convert Uint8Array or hex string to Point. */
    static fromBytes(bytes) {
      abytes(bytes);
      const length = bytes.length;
      const head = bytes[0];
      const x = sliceBytesNumBE(bytes, 1, 33);
      try {
        if (length === 33 && (head === 2 || head === 3)) {
          const p = lift_x(x);
          return head === 3 ? p.negate() : p;
        }
        if (length === 65 && head === 4)
          return new _Point(x, sliceBytesNumBE(bytes, 33, 65), 1n).assertValidity();
      } catch (error) {
        throw new Error(E_BADPOINT);
      }
      throw new Error(E_BADPOINT);
    }
    static fromHex(hex) {
      return _Point.fromBytes(hexToBytes(hex));
    }
    get x() {
      return this.toAffine().x;
    }
    get y() {
      return this.toAffine().y;
    }
    /** Equality check: compare points P&Q. */
    equals(other) {
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const { X: X2, Y: Y2, Z: Z2 } = apoint(other);
      return M(X1 * Z2) === M(X2 * Z1) && M(Y1 * Z2) === M(Y2 * Z1);
    }
    is0() {
      return this.Z === 0n;
    }
    /** Flip point over y coordinate. */
    negate() {
      return new _Point(this.X, M(-this.Y), this.Z);
    }
    /** Point doubling: P+P, complete formula. */
    double() {
      return this.add(this);
    }
    /**
     * Point addition: P+Q, complete, exception-free formula
     * (Renes-Costello-Batina, algo 1 of [2015/1060](https://eprint.iacr.org/2015/1060)).
     * Cost: `12M + 0S + 3*a + 3*b3 + 23add`.
     */
    // prettier-ignore
    add(other) {
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const { X: X2, Y: Y2, Z: Z2 } = apoint(other);
      const a = 0n;
      const b = 7n;
      let X3 = 0n, Y3 = 0n, Z3 = 0n;
      const b3 = M(b * 3n);
      let t0 = M(X1 * X2), t1 = M(Y1 * Y2), t2 = M(Z1 * Z2), t3 = M(X1 + Y1);
      let t4 = M(X2 + Y2);
      t3 = M(t3 * t4);
      t4 = M(t0 + t1);
      t3 = M(t3 - t4);
      t4 = M(X1 + Z1);
      let t5 = M(X2 + Z2);
      t4 = M(t4 * t5);
      t5 = M(t0 + t2);
      t4 = M(t4 - t5);
      t5 = M(Y1 + Z1);
      X3 = M(Y2 + Z2);
      t5 = M(t5 * X3);
      X3 = M(t1 + t2);
      t5 = M(t5 - X3);
      Z3 = M(a * t4);
      X3 = M(b3 * t2);
      Z3 = M(X3 + Z3);
      X3 = M(t1 - Z3);
      Z3 = M(t1 + Z3);
      Y3 = M(X3 * Z3);
      t1 = M(t0 + t0);
      t1 = M(t1 + t0);
      t2 = M(a * t2);
      t4 = M(b3 * t4);
      t1 = M(t1 + t2);
      t2 = M(t0 - t2);
      t2 = M(a * t2);
      t4 = M(t4 + t2);
      t0 = M(t1 * t4);
      Y3 = M(Y3 + t0);
      t0 = M(t5 * t4);
      X3 = M(t3 * X3);
      X3 = M(X3 - t0);
      t0 = M(t3 * t1);
      Z3 = M(t5 * Z3);
      Z3 = M(Z3 + t0);
      return new _Point(X3, Y3, Z3);
    }
    subtract(other) {
      return this.add(apoint(other).negate());
    }
    /**
     * Point-by-scalar multiplication. Scalar must be in range 1 <= n < CURVE.n.
     * Uses {@link wNAF} for base point.
     * Uses fake point to mitigate leakage shape in JS, not as a hard constant-time guarantee.
     * @param n scalar by which point is multiplied
     * @param safe safe mode guards against timing attacks; unsafe mode is faster
     */
    multiply(n, safe = true) {
      abool(safe, "safe");
      if (!safe && n === 0n)
        return I;
      FnIsValidNot0(n);
      if (n === 1n)
        return this;
      if (this.equals(G))
        return wNAF(n).p;
      let p = I;
      let f = I;
      let d = this;
      for (let i = 0; safe ? i < 256 : n > 0n; i++) {
        if (n & 1n)
          p = p.add(d);
        else if (safe)
          f = f.add(d);
        d = d.double();
        n >>= 1n;
      }
      return p;
    }
    multiplyUnsafe(scalar) {
      return this.multiply(scalar, false);
    }
    /** Convert point to 2d xy affine point. (X, Y, Z) ∋ (x=X/Z, y=Y/Z) */
    toAffine() {
      const { X: x, Y: y, Z: z } = this;
      if (z === 0n)
        return { x: 0n, y: 0n };
      if (z === 1n)
        return { x, y };
      const iz = invert(z, P);
      if (M(z * iz) !== 1n)
        throw new Error("inverse invalid");
      return { x: M(x * iz), y: M(y * iz) };
    }
    /** Checks if the point is valid and on-curve. */
    assertValidity() {
      if (this.is0())
        throw new RangeError("bad point: ZERO");
      const { x, y } = this.toAffine();
      FpIsValidNot0(x);
      FpIsValidNot0(y);
      if (M(y * y) !== koblitz(x))
        throw new RangeError(E_BADPOINT);
      return this;
    }
    /** Converts point to 33/65-byte Uint8Array. */
    toBytes(isCompressed = true) {
      abool(isCompressed, "isCompressed");
      const { x, y } = this.assertValidity().toAffine();
      const x32b = numTo32b(x);
      if (isCompressed)
        return concatBytes(getPrefix(y), x32b);
      return concatBytes(Uint8Array.of(4), x32b, numTo32b(y));
    }
    toHex(isCompressed) {
      return bytesToHex(this.toBytes(isCompressed));
    }
  };
  var G = new Point(Gx, Gy, 1n);
  var I = new Point(0n, 1n, 0n);
  Point.BASE = G;
  Point.ZERO = I;
  var bytesToNumBE = (b) => big("0x" + (bytesToHex(b) || "0"));
  var sliceBytesNumBE = (b, from, to) => bytesToNumBE(b.subarray(from, to));
  var numTo32b = (num) => hexToBytes(padh(arange(num, 0n, 2n ** 256n), L * 2));
  var secretKeyToScalar = (secretKey) => {
    const num = bytesToNumBE(abytes(secretKey, L, "secret key"));
    return arange(num, 1n, N, "invalid secret key: outside of range");
  };
  var getPublicKey = (privKey, isCompressed = true) => {
    return G.multiply(secretKeyToScalar(privKey)).toBytes(isCompressed);
  };
  var isValidSecretKey = (secretKey) => {
    try {
      return !!secretKeyToScalar(secretKey);
    } catch (error) {
      return false;
    }
  };
  var isValidPublicKey = (publicKey, isCompressed) => {
    if (isCompressed !== void 0)
      abool(isCompressed, "isCompressed");
    try {
      const l = publicKey.length;
      if (isCompressed === true && l !== 33)
        return false;
      if (isCompressed === false && l !== 65)
        return false;
      return !!Point.fromBytes(publicKey);
    } catch (error) {
      return false;
    }
  };
  var randomSecretKey = (seed) => {
    seed = seed === void 0 ? randomBytes(48) : seed;
    abytes(seed);
    if (seed.length < 48 || seed.length > 1024)
      throw new RangeError("expected 48-1024b");
    const num = M(bytesToNumBE(seed), N - 1n);
    return numTo32b(num + 1n);
  };
  var utils = /* @__PURE__ */ freeze({
    isValidSecretKey,
    isValidPublicKey,
    randomSecretKey
  });
  var precompute = () => {
    const points = [];
    let p = G;
    let b = p;
    for (let w = 0; w < 33; w++) {
      b = p;
      points.push(b);
      for (let i = 1; i < 128; i++) {
        b = b.add(p);
        points.push(b);
      }
      p = b.double();
    }
    return points;
  };
  var Gpows = void 0;
  var ctneg = (cnd, p) => {
    const n = p.negate();
    return cnd ? n : p;
  };
  var wNAF = (n) => {
    const comp = Gpows || (Gpows = precompute());
    let p = I;
    let f = G;
    for (let w = 0; w < 33; w++) {
      let wbits = Number(n & 255n);
      n >>= 8n;
      if (wbits > 128) {
        wbits -= 256;
        n += 1n;
      }
      const off = w * 128;
      const offP = off + Math.abs(wbits) - 1;
      const isOddW = w % 2 !== 0;
      const isNeg = wbits < 0;
      if (wbits === 0) {
        f = f.add(ctneg(isOddW, comp[off]));
      } else {
        p = p.add(ctneg(isNeg, comp[offP]));
      }
    }
    if (n !== 0n)
      throw new Error("invalid wnaf");
    return { p, f };
  };

  // vendor/noble-hashes-2.5.1/_u64.js
  var fromNumH = (n) => n / 2 ** 32 | 0;
  var fromNumL = (n) => n >>> 0;
  function setU64FromNum(view, byteOffset, n, isLE) {
    const h = fromNumH(n);
    const l = fromNumL(n);
    view.setUint32(byteOffset, isLE ? l : h, isLE);
    view.setUint32(byteOffset + 4, isLE ? h : l, isLE);
  }

  // vendor/noble-hashes-2.5.1/utils.js
  function isBytes2(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle = (title) => title ? `"${title}" ` : "";
  function anumber(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function abool2(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abytes2(value, length, title = "") {
    if (isBytes2(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber(length, "length");
    const bytes = isBytes2(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function aexists(instance, checkFinished = true) {
    if (checkFinished !== true && checkFinished !== false)
      throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
    if (instance.destroyed)
      throw new Error("hash was destroyed");
    if (checkFinished && instance.finished)
      throw new Error("digest() was already called");
  }
  function aoutput(out, instance) {
    abytes2(out, void 0, "output");
    const min = instance.outputLen;
    if (!(out.length >= min)) {
      throw new RangeError('"output" expected length >= ' + min);
    }
  }
  function createView(arr) {
    return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
    const U8_PROTOTYPE = Uint8Array.prototype;
    const GET_PROTOTYPE = Object.getPrototypeOf;
    const IS_VIEW = ArrayBuffer.isView;
    const HAS_OWN = Object.prototype.hasOwnProperty;
    const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
    const oneShot = (msg, opts) => (
      // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
      // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
      // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
      onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
    );
    return Object.freeze(Object.assign(oneShot, stateful));
  }
  function _initHasher(hashC, hashCons, info) {
    const tmp = hashCons(void 0);
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.canXOF = tmp.canXOF;
    hashC.create = (opts) => hashCons(opts);
    if (info)
      Object.assign(hashC, info);
    return Object.freeze(hashC);
  }
  function _createHasher(hashCons, info) {
    const hashC = (msg, opts) => {
      const h = hashCons(opts);
      try {
        return h.update(msg).digest();
      } catch (error) {
        h.destroy();
        throw error;
      }
    };
    return _initHasher(hashC, hashCons, info);
  }
  var oidNist = (suffix) => ({
    // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
    // Larger suffix values would need base-128 OID encoding and a different length byte.
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
  });

  // vendor/noble-hashes-2.5.1/_md.js
  var HashMD = class {
    blockLen;
    outputLen;
    canXOF = false;
    padOffset;
    isLE;
    // For partial updates less than block size
    buffer;
    view;
    finished = false;
    length = 0;
    pos = 0;
    destroyed = false;
    constructor(blockLen, outputLen, padOffset, isLE) {
      anumber(blockLen, "blockLen");
      anumber(outputLen, "outputLen");
      anumber(padOffset, "padOffset");
      abool2(isLE, "isLE");
      this.blockLen = blockLen;
      this.outputLen = outputLen;
      this.padOffset = padOffset;
      this.isLE = isLE;
      this.buffer = new Uint8Array(blockLen);
      this.view = createView(this.buffer);
    }
    update(data) {
      aexists(this);
      abytes2(data);
      const { view, buffer, blockLen } = this;
      const len = data.length;
      let processed = false;
      for (let pos = 0; pos < len; ) {
        const take = Math.min(blockLen - this.pos, len - pos);
        if (take === blockLen) {
          if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
            buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
            this.process(view, 0);
            buffer.fill(0);
            pos += blockLen;
            processed = true;
            continue;
          }
          const dataView = createView(data);
          for (; blockLen <= len - pos; pos += blockLen)
            this.process(dataView, pos);
          processed = true;
          continue;
        }
        buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
        this.pos += take;
        pos += take;
        if (this.pos === blockLen) {
          this.process(view, 0);
          this.pos = 0;
          processed = true;
        }
      }
      this.length += data.length;
      if (processed)
        this.roundClean();
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { buffer, view, blockLen, isLE } = this;
      let { pos } = this;
      buffer[pos++] = 128;
      buffer.fill(0, pos);
      if (this.padOffset > blockLen - pos) {
        this.process(view, 0);
        buffer.fill(0);
      }
      setU64FromNum(view, blockLen - 8, this.length * 8, isLE);
      this.process(view, 0);
      this.roundClean();
      const len = this.outputLen;
      const outLen = len / 4;
      const state = this.get();
      if (len % 4 || outLen > state.length)
        throw new Error("invalid outputLen");
      for (let i = 0, p = 0; i < outLen; i++, p += 4) {
        const w = state[i];
        if (isLE) {
          out[p] = w;
          out[p + 1] = w >>> 8;
          out[p + 2] = w >>> 16;
          out[p + 3] = w >>> 24;
        } else {
          out[p] = w >>> 24;
          out[p + 1] = w >>> 16;
          out[p + 2] = w >>> 8;
          out[p + 3] = w;
        }
      }
    }
    digest() {
      const { buffer, outputLen } = this;
      this.digestInto(buffer);
      const res = buffer.slice(0, outputLen);
      this.destroy();
      return res;
    }
    _cloneIntoMeta(to) {
      const { buffer, length, finished, destroyed, pos } = this;
      to.destroyed = destroyed;
      to.finished = finished;
      to.length = length;
      to.pos = pos;
      if (pos)
        to.buffer.set(buffer);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
  };
  function _primeRoots(out, fn, check) {
    let h = 0;
    for (let p = 2, i = 0; i < out.length; p++) {
      let d = 2;
      while (p % d)
        d++;
      if (d === p) {
        const w = fn(p) % 1 * 2 ** 32 | 0;
        out[i++] = w;
        h = (h << 5) - h + w | 0;
      }
    }
    if (h !== check)
      throw new Error("invalid SHA2 constants");
    return out;
  }
  var SHA256_IV = /* @__PURE__ */ _primeRoots(
    /* @__PURE__ */ new Uint32Array(8),
    Math.sqrt,
    -1516613119
  );

  // vendor/noble-hashes-2.5.1/sha2.js
  var SHA256_K = /* @__PURE__ */ _primeRoots(
    /* @__PURE__ */ new Int32Array(64),
    Math.cbrt,
    -366505483
  );
  var SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
  var sha256OneShotBusy = false;
  function setBig32(out, pos, word) {
    out[pos] = word >>> 24;
    out[pos + 1] = word >>> 16;
    out[pos + 2] = word >>> 8;
    out[pos + 3] = word;
  }
  var SHA256_S = /* @__PURE__ */ new Int32Array(8);
  function sha256Compress(S, W) {
    let A = S[0], B = S[1], C = S[2], D = S[3], E = S[4], F = S[5], G2 = S[6], H = S[7];
    let T1 = 0, T2 = 0;
    for (let i = 0; i < 64; i += 2) {
      const j = i & 15;
      let w0 = W[j];
      if (i >= 16) {
        const W15 = W[j + 1 & 15], W2 = W[j + 14 & 15];
        w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
        W[j] = w0;
      }
      T1 = ((H + SHA256_K[i] | 0) + w0 | 0) + (G2 ^ E & (F ^ G2)) | 0;
      T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
      T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
      H = G2;
      G2 = F;
      F = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
      const j1 = i + 1 & 15;
      let w1 = W[j1];
      if (i >= 16) {
        const W15 = W[j1 + 1 & 15], W2 = W[j1 + 14 & 15];
        w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
        W[j1] = w1;
      }
      T1 = ((H + SHA256_K[i + 1] | 0) + w1 | 0) + (G2 ^ E & (F ^ G2)) | 0;
      T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
      T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
      H = G2;
      G2 = F;
      F = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
    }
    S[0] = A + S[0] | 0;
    S[1] = B + S[1] | 0;
    S[2] = C + S[2] | 0;
    S[3] = D + S[3] | 0;
    S[4] = E + S[4] | 0;
    S[5] = F + S[5] | 0;
    S[6] = G2 + S[6] | 0;
    S[7] = H + S[7] | 0;
  }
  function sha256OneShotCore(input, len, IV, outputLen, W, S) {
    S.set(IV);
    for (let start = 0; ; start += 64) {
      const blockLen = Math.min(64, Math.max(0, len - start));
      let pos = 0;
      for (; pos + 4 <= blockLen; pos += 4) {
        const offset = start + pos;
        W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
      }
      for (let i = pos >>> 2; i < 16; i++)
        W[i] = 0;
      let word = 0;
      let shift = 24;
      for (; pos < blockLen; pos++, shift -= 8)
        word |= input[start + pos] << shift;
      if (len >= start && blockLen < 64)
        W[pos >>> 2] = word | 128 << shift;
      const last = len - start < 56;
      if (last)
        W[15] = len * 8;
      sha256Compress(S, W);
      if (last)
        break;
    }
    const out = new Uint8Array(outputLen);
    for (let pos = 0; pos < outputLen; pos += 4)
      setBig32(out, pos, S[pos >>> 2]);
    return out;
  }
  function sha256HashOneShot(input, len, IV, outputLen) {
    const shared = !sha256OneShotBusy;
    const W = shared ? SHA256_W : new Int32Array(16);
    const S = shared ? SHA256_S : new Int32Array(8);
    if (shared)
      sha256OneShotBusy = true;
    try {
      return sha256OneShotCore(input, len, IV, outputLen, W, S);
    } finally {
      for (let i = 0; i < 16; i++)
        W[i] = 0;
      for (let i = 0; i < 8; i++)
        S[i] = 0;
      if (shared)
        sha256OneShotBusy = false;
    }
  }
  function sha256Wrap(stateful, IV) {
    const outputLen = stateful.outputLen;
    return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
  }
  var SHA2_32B = class extends HashMD {
    // Chaining value in one Int32Array(8), updated in place by the shared sha256Compress().
    S;
    constructor(outputLen, IV) {
      super(64, outputLen, 8, false);
      const S = new Int32Array(8);
      S.set(IV);
      this.S = S;
    }
    get() {
      return this.S;
    }
    _cloneInto(to) {
      (to ||= new this.constructor()).S.set(this.S);
      return this._cloneIntoMeta(to);
    }
    process(view, offset) {
      for (let i = 0; i < 16; i++, offset += 4)
        SHA256_W[i] = view.getInt32(offset, false);
      sha256Compress(this.S, SHA256_W);
    }
    roundClean() {
      for (let i = 0; i < 16; i++)
        SHA256_W[i] = 0;
    }
    destroy() {
      this.destroyed = true;
      this.buffer.fill(0);
      for (let i = 0; i < 8; i++)
        this.S[i] = 0;
    }
  };
  var _SHA256 = class extends SHA2_32B {
    constructor() {
      super(32, SHA256_IV);
    }
  };
  var sha256 = /* @__PURE__ */ sha256Wrap(
    /* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)),
    SHA256_IV
  );

  // vendor/noble-hashes-2.5.1/legacy.js
  var BUF_160 = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
  var RIPEMD160_W1 = /* @__PURE__ */ new Int32Array(32);
  var RIPEMD160_S1 = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(20));
  var RIPEMD160_IV = /* @__PURE__ */ Int32Array.from([
    1732584193,
    4023233417,
    2562383102,
    271733878,
    3285377520
  ]);
  function setLittle32(out, pos, word) {
    out[pos] = word;
    out[pos + 1] = word >>> 8;
    out[pos + 2] = word >>> 16;
    out[pos + 3] = word >>> 24;
  }
  function ripemd160Compress(S, W) {
    let al = S[0], ar = al, bl = S[1], br = bl, cl = S[2], cr = cl, dl = S[3], dr = dl, el = S[4], er = el, x, t;
    x = (al + W[0] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[5] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[1] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[14] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[2] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[7] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[3] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[0] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[4] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[9] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[5] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[2] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[6] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[11] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[7] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[4] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[8] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[13] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[9] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[6] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[10] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[15] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[11] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[8] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[12] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[1] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[13] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[10] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[14] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[3] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = (al + W[15] | 0) + (bl ^ (cl ^ dl)) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1352829926 | 0) + W[12] | 0) + (br ^ (cr | ~dr)) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[7] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[6] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[4] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[11] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[13] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[3] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[1] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[7] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[10] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[0] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[6] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[13] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[15] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[5] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[3] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[10] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[12] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[14] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[0] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[15] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[9] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[8] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[5] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[12] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[2] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[4] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[14] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[9] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[11] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[1] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1518500249 | 0) + W[8] | 0) + (dl ^ bl & (cl ^ dl)) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1548603684 | 0) + W[2] | 0) + (br & dr | cr & ~dr) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[3] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[15] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[10] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[5] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[14] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[1] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[4] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[3] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[9] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[7] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[15] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[14] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[8] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[6] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[1] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[9] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[2] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[11] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[7] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[8] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[0] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[12] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[6] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[2] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[13] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[10] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[11] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[0] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[5] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 7 | x >>> 25) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[4] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 7 | x >>> 25) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + 1859775393 | 0) + W[12] | 0) + ((bl | ~cl) ^ dl) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 1836072691 | 0) + W[13] | 0) + ((br | ~cr) ^ dr) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[1] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[8] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[9] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[6] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[11] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[4] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[10] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[1] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[0] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[3] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[8] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[11] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[12] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[15] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[4] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[0] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[13] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[5] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[3] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[12] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[7] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[2] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[15] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[13] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[14] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[9] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[5] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[7] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[6] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[10] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2400959708 | 0) | 0) + W[2] | 0) + (bl & dl | cl & ~dl) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = ((ar + 2053994217 | 0) + W[14] | 0) + (dr ^ br & (cr ^ dr)) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[4] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 9 | x >>> 23) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[12] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[0] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 15 | x >>> 17) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[15] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[5] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[10] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[9] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[4] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 9 | x >>> 23) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[7] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[1] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 12 | x >>> 20) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[12] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[5] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[2] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[8] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 14 | x >>> 18) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[10] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[7] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[14] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[6] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 8 | x >>> 24) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[1] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 12 | x >>> 20) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[2] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[3] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 13 | x >>> 19) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[13] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 6 | x >>> 26) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[8] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 14 | x >>> 18) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[14] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 5 | x >>> 27) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[11] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 11 | x >>> 21) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[0] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 15 | x >>> 17) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[6] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 8 | x >>> 24) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[3] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 13 | x >>> 19) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[15] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 5 | x >>> 27) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[9] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    x = ((al + (2840853838 | 0) | 0) + W[13] | 0) + (bl ^ (cl | ~dl)) | 0;
    t = (x << 6 | x >>> 26) + el | 0;
    al = el;
    el = dl;
    dl = cl << 10 | cl >>> 22;
    cl = bl;
    bl = t;
    x = (ar + W[11] | 0) + (br ^ (cr ^ dr)) | 0;
    t = (x << 11 | x >>> 21) + er | 0;
    ar = er;
    er = dr;
    dr = cr << 10 | cr >>> 22;
    cr = br;
    br = t;
    t = (S[1] + cl | 0) + dr | 0;
    S[1] = (S[2] + dl | 0) + er | 0;
    S[2] = (S[3] + el | 0) + ar | 0;
    S[3] = (S[4] + al | 0) + br | 0;
    S[4] = (S[0] + bl | 0) + cr | 0;
    S[0] = t;
  }
  function ripemd160OneShotCore(input, len, W, S) {
    let pos = 0;
    for (; pos + 4 <= len; pos += 4)
      W[pos >>> 2] = input[pos] | input[pos + 1] << 8 | input[pos + 2] << 16 | input[pos + 3] << 24;
    let word = 0, shift = 0;
    for (; pos < len; pos++, shift += 8)
      word |= input[pos] << shift;
    W[pos >>> 2] = word | 128 << shift;
    const two = len > 55;
    W[two ? 30 : 14] = len * 8;
    S.set(RIPEMD160_IV);
    ripemd160Compress(S, W);
    if (two) {
      for (let i = 0; i < 16; i++)
        W[i] = W[i + 16];
      ripemd160Compress(S, W);
    }
    const out = new Uint8Array(20);
    for (let i = 0; i < 5; i++)
      setLittle32(out, 4 * i, S[i]);
    return out;
  }
  function ripemd160HashOneShot(input, len) {
    try {
      return ripemd160OneShotCore(input, len, RIPEMD160_W1, RIPEMD160_S1);
    } finally {
      const used = len > 55 ? 32 : 16;
      for (let i = 0; i < used; i++)
        RIPEMD160_W1[i] = 0;
      for (let i = 0; i < 5; i++)
        RIPEMD160_S1[i] = 0;
    }
  }
  var _RIPEMD160 = class extends HashMD {
    S = RIPEMD160_IV.slice();
    constructor() {
      super(64, 20, 8, true);
    }
    get() {
      return this.S;
    }
    _cloneInto(to) {
      (to ||= new this.constructor()).S.set(this.S);
      return this._cloneIntoMeta(to);
    }
    process(view, offset) {
      for (let i = 0; i < 16; i++, offset += 4)
        BUF_160[i] = view.getInt32(offset, true);
      ripemd160Compress(this.S, BUF_160);
    }
    roundClean() {
      for (let i = 0; i < 16; i++)
        BUF_160[i] = 0;
    }
    destroy() {
      this.destroyed = true;
      this.buffer.fill(0);
      for (let i = 0; i < 5; i++)
        this.S[i] = 0;
    }
  };
  var ripemd160Stateful = /* @__PURE__ */ _createHasher(() => new _RIPEMD160());
  function ripemd160Wrap(stateful) {
    return _wrapShortHash(stateful, 119, ripemd160HashOneShot);
  }
  var ripemd160 = /* @__PURE__ */ ripemd160Wrap(ripemd160Stateful);
  return __toCommonJS(marsx_noble_entry_exports);
})();
