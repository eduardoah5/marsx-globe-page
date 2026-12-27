# Vendored libraries for the paper wallet

These files are pinned copies used by `paper-wallet.html`. The page makes no
CDN or library network requests. Key generation, hashing, address encoding,
and QR rendering all run from this directory.

| Package | Version | License | Role |
| --- | --- | --- | --- |
| `@noble/secp256k1` | 3.3.0 | MIT | secp256k1 public-key derivation |
| `@noble/hashes` | 2.5.1 | MIT | SHA-256 and RIPEMD-160 |
| `qrcode-generator` | 2.0.4 | MIT | Offline QR codes |

`qrcode-generator` ships a classic browser script (`qrcode.js`) and is loaded
directly.

`@noble/secp256k1` and `@noble/hashes` ship ES modules. Browsers block module
loads from `file://`, so `marsx-noble.iife.js` is an IIFE bundle of the pinned
sources. It exposes `window.MarsXNoble` with `getPublicKey`, `secpUtils`,
`sha256`, and `ripemd160`. Rebuild with:

```
npx esbuild@0.25.12 vendor-entry.js --bundle --format=iife --global-name=MarsXNoble --outfile=vendor/marsx-noble.iife.js
```

License texts:

- `vendor/noble-secp256k1-3.3.0/LICENSE`
- `vendor/noble-hashes-2.5.1/LICENSE`
- `qrcode-generator` MIT notice is in the header of `vendor/qrcode-generator-2.0.4/qrcode.js`
