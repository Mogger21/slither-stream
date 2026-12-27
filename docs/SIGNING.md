# ChatSnake.exe — Windows setup and signing

## Run it

1. Keep `ChatSnake.exe` in the same folder as `index.html`, `style.css`, `game.js`, `config.js`, `sfx.js`, and `panel.html`.
2. Double-click `ChatSnake.exe`. It starts the relay on port 8787 and opens the control panel in your browser.
3. For Twitch chat, run `start-relay.cmd` instead. It asks for your channel name, then starts `ChatSnake.exe`.
4. In OBS, add a Browser Source with URL `http://127.0.0.1:8787/?relay=1`.

The exe needs no Bun or Node.js. It uses the same `relay.mjs` code.

## The exe is signed with a self-made certificate

`ChatSnake.exe` now has a real Windows signature (SHA-256 Authenticode).
It is signed with a **self-signed certificate** named `ChatSnake Self-Signed` from the `signing` folder. The certificate was made by us, not by a trusted authority (CA).

What that means:

- The signature proves the exe file was not changed after we signed it. The signature covers the whole file.
- Windows does **not** trust the signature until you install our certificate once on your PC.
- A self-signed certificate does **not** prove who made the exe. Do not trust a self-signed exe from a stranger.
- SmartScreen may still show a warning for a new exe. If so, click **More info**, then **Run anyway**.

### Make Windows trust it (once)

1. Keep the `signing` folder next to `ChatSnake.exe`.
2. Open PowerShell in the `signing` folder and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\trust-cert.ps1
```

3. Windows may show a security warning dialog. Click **Yes**.
4. Check the signature:

```powershell
Get-AuthenticodeSignature .\ChatSnake.exe
```

After this, `Status` should be `Valid` and the signer name should show `ChatSnake Self-Signed`. No admin rights are needed. The script adds the certificate to your own user stores only.

If you do not want to install the certificate, you can still run the exe: click **More info**, then **Run anyway**.

### Check the files

The certificate in this bundle has these fingerprints:

- SHA-256: `CC:77:B1:88:6E:57:34:9B:DC:57:C6:89:5A:74:B6:B3:25:46:1E:40:DB:1B:4F:87:56:7F:78:19:5F:BD:A5:1D`
- SHA-1: `C9:AA:FE:89:D3:EC:C9:9D:24:B6:5C:73:1F:53:83:87:19:5F:7E:FB`

Check the exe hash:

```powershell
Get-FileHash .\ChatSnake.exe -Algorithm SHA256
```

SHA-256 of the signed `ChatSnake.exe` in this bundle: `099e47cc8e513b8d51993e6566c3aa429c25dae356b8e90208654fffc7151582`.

You can also check the signature without installing anything, using `osslsigncode`:

```sh
osslsigncode verify -in ChatSnake.exe -CAfile signing/ChatSnake-CodeSigning.crt
```

It should print `Signature verification: ok` and `Succeeded`. Without the certificate file, `osslsigncode` reports a self-signed certificate. That is expected.

### The private key

`signing/ChatSnake-CodeSigning.key` is the private key for this certificate. It is **not** in the zip. Keep it private. Anyone with this key can sign files that Windows trusts after you run `trust-cert.ps1`. To re-sign a new build:

```sh
osslsigncode sign -certs signing/ChatSnake-CodeSigning.crt -key signing/ChatSnake-CodeSigning.key -n "ChatSnake Self-Signed" -h sha256 -in new-unsigned.exe -out ChatSnake.exe
```

To stop trusting the certificate later:

```powershell
Get-ChildItem Cert:\CurrentUser\Root, Cert:\CurrentUser\TrustedPublisher | Where-Object Subject -like "*ChatSnake Self-Signed*" | Remove-Item
```

## A fully trusted signed exe (no install needed)

Windows trusts an exe out of the box only when it is signed with a code-signing certificate from a trusted Certificate Authority (CA). Buy an OV or EV certificate from a CA (for example Sectigo, DigiCert, or SSL.com). An OV or EV certificate needs identity checks. Then sign the exe on Windows with `signtool` from the Windows SDK:

```bat
signtool sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /f cert.pfx /p PASSWORD ChatSnake.exe
```

- `cert.pfx` is your certificate file. Keep it private.
- `PASSWORD` is the password for the certificate file.
- After signing, check it with `signtool verify /pa /v ChatSnake.exe`.

An EV certificate also gives a faster SmartScreen reputation. A new OV certificate may still show SmartScreen warnings until the file builds a good reputation. We did not test `ChatSnake.exe` on a real Windows PC, so test `Get-AuthenticodeSignature` on your PC after trusting the certificate.
