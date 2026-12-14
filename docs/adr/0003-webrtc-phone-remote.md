# Phone remote over WebRTC, paired by QR code or room code

The phone remote connects to the display with WebRTC, so once paired the two talk directly over the home Wi-Fi. Browsers can't discover other devices on the network on their own (local IP addresses are hidden by design), so pairing is explicit: the display shows a QR code and a short room code, and the phone scans or types it.

WebRTC still needs a brief handshake through a signaling server before the direct connection opens. Until the self-hosted backend exists, that uses a free public signaling service (such as PeerJS's), which lets the remote ship before the backend. The handshake moves to the self-hosted server later.

## Considered options

- **Relay everything through the self-hosted server**: simplest, but it would make the remote wait for the backend.
- **A native TV app running a LAN server**: allows true auto-discovery, but it's a whole second app to build and maintain.
