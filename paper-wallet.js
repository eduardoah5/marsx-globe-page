/* MarsX paper wallet — fully offline key generation. No network calls. */
(function () {
  "use strict";

  var HRP = "marsx";
  var WIF_VERSION = 0x5f;
  var BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  var BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  var BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

  var selfTestOk = false;
  var current = null;

  function $(id) {
    return document.getElementById(id);
  }

  function hexToBytes(hex) {
    if (hex.length % 2) throw new Error("odd hex");
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) {
      out[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return out;
  }

  function bytesToHex(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) {
      s += (bytes[i] >>> 4).toString(16) + (bytes[i] & 15).toString(16);
    }
    return s;
  }

  function concatBytes(a, b) {
    var out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  function sha256(bytes) {
    return MarsXNoble.sha256(bytes);
  }

  function hash160(bytes) {
    return MarsXNoble.ripemd160(sha256(bytes));
  }

  function hash256(bytes) {
    return sha256(sha256(bytes));
  }

  /* ---------- Bech32 (BIP173) ---------- */
  function bech32Polymod(values) {
    var chk = 1;
    for (var i = 0; i < values.length; i++) {
      var top = chk >>> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ values[i];
      for (var j = 0; j < 5; j++) {
        if ((top >>> j) & 1) chk ^= BECH32_GEN[j];
      }
    }
    return chk >>> 0;
  }

  function bech32HrpExpand(hrp) {
    var out = [];
    var i;
    for (i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) >>> 5);
    out.push(0);
    for (i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) & 31);
    return out;
  }

  function convertBits(data, from, to, pad) {
    var acc = 0;
    var bits = 0;
    var out = [];
    var maxv = (1 << to) - 1;
    for (var i = 0; i < data.length; i++) {
      var value = data[i];
      if (value < 0 || value >> from) throw new Error("invalid convertBits value");
      acc = (acc << from) | value;
      bits += from;
      while (bits >= to) {
        bits -= to;
        out.push((acc >> bits) & maxv);
      }
    }
    if (pad) {
      if (bits) out.push((acc << (to - bits)) & maxv);
    } else if (bits >= from || ((acc << (to - bits)) & maxv)) {
      throw new Error("invalid padding in convertBits");
    }
    return out;
  }

  function bech32CreateChecksum(hrp, data) {
    var values = bech32HrpExpand(hrp).concat(data).concat([0, 0, 0, 0, 0, 0]);
    var polymod = bech32Polymod(values) ^ 1;
    var out = [];
    for (var i = 0; i < 6; i++) out.push((polymod >>> (5 * (5 - i))) & 31);
    return out;
  }

  function bech32VerifyChecksum(hrp, data) {
    return bech32Polymod(bech32HrpExpand(hrp).concat(data)) === 1;
  }

  function bech32Encode(hrp, data) {
    var combined = data.concat(bech32CreateChecksum(hrp, data));
    var out = hrp + "1";
    for (var i = 0; i < combined.length; i++) out += BECH32_CHARSET.charAt(combined[i]);
    return out;
  }

  function bech32Decode(addr) {
    if (typeof addr !== "string" || addr.length < 8 || addr.length > 90) return null;
    var lower = addr.toLowerCase();
    var upper = addr.toUpperCase();
    if (addr !== lower && addr !== upper) return null;
    addr = lower;
    var pos = addr.lastIndexOf("1");
    if (pos < 1 || pos + 7 > addr.length) return null;
    var hrp = addr.slice(0, pos);
    var data = [];
    for (var i = pos + 1; i < addr.length; i++) {
      var idx = BECH32_CHARSET.indexOf(addr.charAt(i));
      if (idx === -1) return null;
      data.push(idx);
    }
    if (!bech32VerifyChecksum(hrp, data)) return null;
    return { hrp: hrp, data: data.slice(0, data.length - 6) };
  }

  function encodeP2wpkh(hash160Bytes) {
    if (hash160Bytes.length !== 20) throw new Error("P2WPKH program must be 20 bytes");
    var data = [0].concat(convertBits(hash160Bytes, 8, 5, true));
    return bech32Encode(HRP, data);
  }

  function decodeSegwit(addr, expectedHrp) {
    var decoded = bech32Decode(addr);
    if (!decoded || decoded.hrp !== expectedHrp) return null;
    if (!decoded.data.length) return null;
    var version = decoded.data[0];
    if (version > 16) return null;
    var program = convertBits(decoded.data.slice(1), 5, 8, false);
    if (program.length < 2 || program.length > 40) return null;
    if (version === 0 && program.length !== 20 && program.length !== 32) return null;
    return { version: version, program: new Uint8Array(program) };
  }

  function decodeMarsxAddress(addr) {
    var decoded = decodeSegwit(addr, HRP);
    if (!decoded || decoded.version !== 0 || decoded.program.length !== 20) return null;
    return decoded;
  }

  /* ---------- Base58Check / WIF ---------- */
  function base58Encode(bytes) {
    var zeros = 0;
    while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
    var digits = [0];
    for (var i = zeros; i < bytes.length; i++) {
      var carry = bytes[i];
      for (var j = 0; j < digits.length; j++) {
        carry += digits[j] << 8;
        digits[j] = carry % 58;
        carry = (carry / 58) | 0;
      }
      while (carry) {
        digits.push(carry % 58);
        carry = (carry / 58) | 0;
      }
    }
    var out = "";
    for (var z = 0; z < zeros; z++) out += "1";
    for (var k = digits.length - 1; k >= 0; k--) out += BASE58_ALPHABET.charAt(digits[k]);
    return out;
  }

  function base58Decode(str) {
    if (!str || typeof str !== "string") return null;
    var zeros = 0;
    while (zeros < str.length && str.charAt(zeros) === "1") zeros++;
    var bytes = [0];
    for (var i = zeros; i < str.length; i++) {
      var value = BASE58_ALPHABET.indexOf(str.charAt(i));
      if (value === -1) return null;
      var carry = value;
      for (var j = 0; j < bytes.length; j++) {
        carry += bytes[j] * 58;
        bytes[j] = carry & 255;
        carry >>= 8;
      }
      while (carry) {
        bytes.push(carry & 255);
        carry >>= 8;
      }
    }
    var out = new Uint8Array(zeros + bytes.length);
    for (var z = 0; z < zeros; z++) out[z] = 0;
    for (var k = 0; k < bytes.length; k++) out[zeros + k] = bytes[bytes.length - 1 - k];
    return out;
  }

  function encodeWif(priv32) {
    var payload = new Uint8Array(34);
    payload[0] = WIF_VERSION;
    payload.set(priv32, 1);
    payload[33] = 0x01;
    var checksum = hash256(payload).slice(0, 4);
    return base58Encode(concatBytes(payload, checksum));
  }

  function decodeWif(wif) {
    var raw = base58Decode(String(wif || "").trim());
    if (!raw || raw.length !== 38) return { error: "WIF must be compressed mainnet Base58Check (38 bytes)." };
    var payload = raw.slice(0, 34);
    var checksum = raw.slice(34);
    var expect = hash256(payload).slice(0, 4);
    for (var i = 0; i < 4; i++) {
      if (checksum[i] !== expect[i]) return { error: "WIF checksum is invalid." };
    }
    if (payload[0] !== WIF_VERSION) return { error: "WIF version byte is not MarsX mainnet (0x5f)." };
    if (payload[33] !== 0x01) return { error: "WIF must use the compressed-key flag (0x01)." };
    var priv = payload.slice(1, 33);
    if (!MarsXNoble.secpUtils.isValidSecretKey(priv)) return { error: "Private key is outside the secp256k1 range." };
    return { priv: priv };
  }

  /* ---------- Descriptor checksum (Bitcoin Core) ---------- */
  var DESC_INPUT = "0123456789()[],'/*abcdefgh@:$%{}" +
    "IJKLMNOPQRSTUVWXYZ&+-.;<=>?!^_|~" +
    "ijklmnopqrstuvwxyzABCDEFGH`#\"\\ ";
  var DESC_CHECKSUM = BECH32_CHARSET;
  var DESC_GEN = [0xf5dee51989n, 0xa9fdca3312n, 0x1bab10e32dn, 0x3706b1677an, 0x644d626ffdn];

  function descsumPolymod(symbols) {
    var chk = 1n;
    for (var i = 0; i < symbols.length; i++) {
      var top = chk >> 35n;
      chk = ((chk & 0x7ffffffffn) << 5n) ^ BigInt(symbols[i]);
      for (var j = 0; j < 5; j++) {
        if ((top >> BigInt(j)) & 1n) chk ^= DESC_GEN[j];
      }
    }
    return chk;
  }

  function descsumExpand(s) {
    var groups = [];
    var symbols = [];
    for (var i = 0; i < s.length; i++) {
      var v = DESC_INPUT.indexOf(s.charAt(i));
      if (v === -1) return null;
      symbols.push(v & 31);
      groups.push(v >> 5);
      if (groups.length === 3) {
        symbols.push(groups[0] * 9 + groups[1] * 3 + groups[2]);
        groups = [];
      }
    }
    if (groups.length === 1) symbols.push(groups[0]);
    else if (groups.length === 2) symbols.push(groups[0] * 3 + groups[1]);
    return symbols;
  }

  function descriptorWithChecksum(desc) {
    var symbols = descsumExpand(desc);
    if (!symbols) return desc;
    var checksum = descsumPolymod(symbols.concat([0, 0, 0, 0, 0, 0, 0, 0])) ^ 1n;
    var out = desc + "#";
    for (var i = 0; i < 8; i++) {
      out += DESC_CHECKSUM.charAt(Number((checksum >> BigInt(5 * (7 - i))) & 31n));
    }
    return out;
  }

  /* ---------- Wallet assembly ---------- */
  function walletFromPriv(priv) {
    var pub = MarsXNoble.getPublicKey(priv, true);
    var h160 = hash160(pub);
    var address = encodeP2wpkh(h160);
    var decoded = decodeMarsxAddress(address);
    if (!decoded || decoded.program.length !== 20) {
      throw new Error("generated address failed bech32 decode");
    }
    var wif = encodeWif(priv);
    var descriptor = descriptorWithChecksum("wpkh(" + wif + ")");
    return {
      address: address,
      wif: wif,
      descriptor: descriptor,
      hash160: bytesToHex(h160),
      pubkey: bytesToHex(pub)
    };
  }

  function randomSecretKey() {
    if (!window.crypto || typeof window.crypto.getRandomValues !== "function") {
      throw new Error("crypto.getRandomValues is not available in this browser.");
    }
    var key = new Uint8Array(32);
    for (var i = 0; i < 128; i++) {
      window.crypto.getRandomValues(key);
      if (MarsXNoble.secpUtils.isValidSecretKey(key)) return key;
    }
    throw new Error("Could not generate a valid secp256k1 key.");
  }

  /* ---------- QR ---------- */
  function drawQr(canvas, text) {
    var qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    var modules = qr.getModuleCount();
    var margin = 4;
    var scale = 6;
    var size = (modules + margin * 2) * scale;
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#000000";
    for (var r = 0; r < modules; r++) {
      for (var c = 0; c < modules; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
  }

  /* ---------- Self-test ---------- */
  function assertEqual(actual, expected, label) {
    if (actual !== expected) {
      throw new Error(label + " failed: got " + actual + ", expected " + expected);
    }
  }

  function runSelfTest() {
    var abc = new TextEncoder().encode("abc");
    assertEqual(bytesToHex(sha256(abc)), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "SHA-256");
    assertEqual(bytesToHex(MarsXNoble.ripemd160(abc)), "8eb208f7e05d987a9b044a8e98c6b087f15a0bfc", "RIPEMD-160");

    var priv1 = new Uint8Array(32);
    priv1[31] = 1;
    var pub1 = MarsXNoble.getPublicKey(priv1, true);
    assertEqual(
      bytesToHex(pub1),
      "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
      "secp256k1 generator"
    );
    var h160 = hash160(pub1);
    assertEqual(bytesToHex(h160), "751e76e8199196d454941c45d1b3a323f1433bd6", "HASH160(G)");

    /* BIP173 valid vectors, original HRP, then the same programs under marsx. */
    var bip173 = [
      {
        addr: "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4",
        version: 0,
        program: "751e76e8199196d454941c45d1b3a323f1433bd6"
      },
      {
        addr: "tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7",
        version: 0,
        program: "1863143c14c5166804bd19203356da136c985678cd4d27a1b8c6329604903262"
      }
    ];
    for (var i = 0; i < bip173.length; i++) {
      var decoded = bech32Decode(bip173[i].addr);
      if (!decoded) throw new Error("BIP173 decode failed for " + bip173[i].addr);
      if (decoded.data[0] !== bip173[i].version) throw new Error("BIP173 witness version mismatch");
      var program = convertBits(decoded.data.slice(1), 5, 8, false);
      assertEqual(bytesToHex(new Uint8Array(program)), bip173[i].program, "BIP173 program");

      var swapped = encodeProgram(HRP, bip173[i].version, hexToBytes(bip173[i].program));
      var round = decodeSegwit(swapped, HRP);
      if (!round) throw new Error("HRP-swapped BIP173 vector failed to decode: " + swapped);
      assertEqual(bytesToHex(round.program), bip173[i].program, "HRP-swapped program");
      if (round.program.length === 20 && swapped.indexOf("marsx1q") !== 0) {
        throw new Error("HRP-swapped P2WPKH address missing marsx1q prefix");
      }
    }

    var invalid = [
      "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5",
      "BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4x",
      "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4 "
    ];
    for (var j = 0; j < invalid.length; j++) {
      if (bech32Decode(invalid[j]) !== null) throw new Error("invalid BIP173 vector was accepted");
    }

    var marsxFromG = encodeP2wpkh(h160);
    if (marsxFromG.indexOf("marsx1q") !== 0) throw new Error("generator address missing marsx1q prefix");
    var decodedG = decodeMarsxAddress(marsxFromG);
    if (!decodedG || decodedG.version !== 0 || decodedG.program.length !== 20) {
      throw new Error("generator address is not valid bech32 v0 / 20-byte");
    }
    assertEqual(bytesToHex(decodedG.program), "751e76e8199196d454941c45d1b3a323f1433bd6", "generator program");

    var wif1 = encodeWif(priv1);
    var decodedWif = decodeWif(wif1);
    if (decodedWif.error) throw new Error("WIF roundtrip failed: " + decodedWif.error);
    assertEqual(bytesToHex(decodedWif.priv), bytesToHex(priv1), "WIF private key");

    var desc = descriptorWithChecksum("wpkh(" + wif1 + ")");
    if (desc.indexOf("wpkh(" + wif1 + ")#") !== 0 || desc.split("#")[1].length !== 8) {
      throw new Error("descriptor checksum format failed");
    }
    /* Known Bitcoin Core checksum: raw(deadbeef)#89f8spxm */
    assertEqual(descriptorWithChecksum("raw(deadbeef)"), "raw(deadbeef)#89f8spxm", "descriptor checksum");
  }

  function encodeProgram(hrp, version, programBytes) {
    var data = [version].concat(convertBits(programBytes, 8, 5, true));
    return bech32Encode(hrp, data);
  }

  /* ---------- UI ---------- */
  function setStatus(kind, text) {
    var el = $("selftest-status");
    el.className = "wallet-status wallet-status-" + kind + " no-print";
    el.textContent = text;
  }

  function showError(msg) {
    $("wallet-error").hidden = false;
    $("wallet-error").textContent = msg;
    $("wallet-sheet").hidden = true;
    $("btn-generate").disabled = true;
    $("btn-print").disabled = true;
  }

  function renderWallet(wallet) {
    current = wallet;
    $("wallet-error").hidden = true;
    $("wallet-sheet").hidden = false;
    $("pub-address").textContent = wallet.address;
    $("priv-wif").textContent = wallet.wif;
    $("priv-descriptor").textContent = wallet.descriptor;
    drawQr($("qr-address"), wallet.address.toUpperCase());
    drawQr($("qr-wif"), wallet.wif);
    $("btn-generate").disabled = false;
    $("btn-print").disabled = false;
  }

  function generate() {
    if (!selfTestOk) return;
    try {
      renderWallet(walletFromPriv(randomSecretKey()));
    } catch (err) {
      showError(err && err.message ? err.message : String(err));
    }
  }

  function verifyWif() {
    var resultEl = $("verify-result");
    var input = $("verify-wif").value;
    if (!selfTestOk) {
      resultEl.textContent = "Self-test failed; verification is disabled.";
      return;
    }
    var decoded = decodeWif(input);
    if (decoded.error) {
      resultEl.textContent = decoded.error;
      resultEl.className = "verify-result verify-bad";
      return;
    }
    try {
      var wallet = walletFromPriv(decoded.priv);
      resultEl.className = "verify-result verify-ok";
      resultEl.textContent = "Valid MarsX WIF. Address: " + wallet.address;
    } catch (err) {
      resultEl.className = "verify-result verify-bad";
      resultEl.textContent = err && err.message ? err.message : String(err);
    }
  }

  function boot() {
    try {
      if (!window.MarsXNoble || !window.qrcode) {
        throw new Error("Vendored crypto or QR library failed to load.");
      }
      runSelfTest();
      selfTestOk = true;
      setStatus("ok", "Self-test passed: secp256k1, HASH160, BIP173/bech32, WIF, and descriptor checksum.");
      generate();
    } catch (err) {
      selfTestOk = false;
      setStatus("fail", "Self-test failed. Key generation is disabled. " + (err && err.message ? err.message : String(err)));
      showError("This page refused to generate keys because a known test vector failed.");
    }

    $("btn-generate").addEventListener("click", generate);
    $("btn-print").addEventListener("click", function () {
      window.print();
    });
    $("btn-verify").addEventListener("click", verifyWif);
    $("verify-wif").addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") verifyWif();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
