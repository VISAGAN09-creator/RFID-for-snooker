# RFID Hardware Integration

The reader model is not known. The current app advertises a keyboard-wedge reader in its README, but another screen claims MIFARE 13.56 MHz; treat both as unverified until the purchased device is tested.

## Current seam

- `public/assets/js/rfid.js` emits `rfid:scan` with a normalized UID and a source (`keyboard` or `simulation`). The application listens for that event and calls the same `lookup` action in `public/api.php`.
- The PHP lookup accepts registered active cards only. It creates a session-bound scan authorization that expires after 120 seconds; the recharge handler requires the same UID and rechecks card status/customer/wallet within its transaction.
- Development simulation is gated by `SNOOKER_DEV_RFID=1`. Set that environment variable only in local development. The typed UID is tagged as `simulation`, never hardware-verified.
- Serial input is not implemented. The HID listener is only a generic keyboard burst reader and must be verified against a specific reader before use.

## When hardware is selected

1. Record the reader model, frequency, USB HID/serial mode, sample UID output, terminator, character encoding, and any vendor SDK requirement.
2. Test whether the device types globally or requires focus; verify UID normalization with multiple cards and duplicate scans.
3. If it is HID, tune only the input adapter's timing/terminator based on measured output. Keep the `rfid:scan` event contract unchanged.
4. If it is serial, implement a separate local bridge/input adapter after confirming browser/OS permissions and vendor SDK requirements. Do not make the PHP business services depend on serial protocol.
5. Disable simulation in production, perform card lookup online against the local PHP API, and test unknown, blocked, replaced, and reassigned cards.

No driver or hardware library is bundled at this stage.
