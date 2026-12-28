<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=200&section=header&text=Architecture&fontColor=ffffff&fontSize=56&fontAlignY=38" width="100%" alt="Architecture">

<img src="https://readme-typing-svg.demolab.com/?font=Barlow&weight=600&size=20&pause=1200&color=ED1C24&center=true&vCenter=true&width=600&height=40&lines=Components;Data+flow;Security" alt="">

[Bahasa Indonesia](ARCHITECTURE.md) · **English**

</div>

<sub>BARA HELPER</sub>

# Architecture

Learn how the parts of Bara Helper work together to read schedules, send reminders, and compose invoices.

## Overview

Bara Helper is a Manifest V3 extension written in plain JavaScript, with no framework, dependencies, or server of its own. Everything runs in the browser and uses the existing admin session.

```mermaid
flowchart LR
  subgraph EXT["Bara Helper"]
    POP["Popup: report, live, settings"]
    BG["Service worker: reminders, badge, sign-in"]
    OFF["Offscreen: chime"]
    INV["Content script: invoice"]
  end
  STORE[("Browser storage")]
  SITE["barabadminton.com"]
  WA["WhatsApp Web"]
  POP -->|messages| BG
  BG --> OFF
  POP <--> STORE
  BG <--> STORE
  POP -->|read schedule| SITE
  BG -->|read schedule| SITE
  INV -->|read group and details| SITE
  POP -->|paste text| WA
```

## Topics

### Structure

- [Components](#components): what each file is responsible for.
- [Storage](#storage): the data kept in the browser.

### Flows

- [Reading the schedule](#reading-the-schedule): from the server to booking blocks.
- [Sending reminders](#sending-reminders): alarms, notifications, and voice.
- [Composing an invoice](#composing-an-invoice): from a group ID to billing text.

### Trust and distribution

- [Security](#security): permissions, passwords, and access limits.
- [Build and release](#build-and-release): from a tag to a `.crx`.

## Components

| File | Runs in | Responsibility |
| :-- | :-- | :-- |
| [`manifest.json`](bara-helper/manifest.json) | Browser | Permissions, icons, and component registration |
| [`popup.html`](bara-helper/popup.html), [`popup.js`](bara-helper/popup.js), [`popup.css`](bara-helper/popup.css) | Popup | Report, live courts, and settings |
| [`background.js`](bara-helper/background.js) | Service worker | Badge, reminders, and automatic sign-in |
| [`lib.js`](bara-helper/lib.js) | Popup and service worker | Schedule loading, hour merging, password encryption |
| [`update.js`](bara-helper/update.js) | Popup and service worker | Checks for the latest release on GitHub |
| [`offscreen.js`](bara-helper/offscreen.js) | Offscreen document | Chime before a voice reminder |
| [`terms-file.js`](bara-helper/terms-file.js) | Content script | Terms PDF file for the invoice window and `/snk` |
| [`snk-content.js`](bara-helper/snk-content.js) | WhatsApp Web | `/snk` command: attaches the terms PDF |
| [`wa.js`](bara-helper/wa.js) | WhatsApp Web | Chat picker panel and text pasting |
| [`invoice.js`](bara-helper/invoice.js) | Content script | Page parsing and text composition, with no network access |
| [`terms-pdf.js`](bara-helper/terms-pdf.js) | Content script | Terms PDF layout, no network access |
| [`invoice-content.js`](bara-helper/invoice-content.js) | Content script | Button, page loading, and invoice window |
| [`schedule-content.js`](bara-helper/schedule-content.js) | Content script | Admin note names on the Cek Jadwal page |

The popup talks to the service worker with messages. The main ones are: `tick` (refresh now), `autoLogin` (sign in again), and `testVoice` (test the voice). The service worker sends `bara-chime` to the offscreen document. Only the service worker decrypts the bank account: the popup receives a masked number through `accountInfo`, and the invoice content script requests it through `getAccount`.

### Storage

| Location | Contents |
| :-- | :-- |
| `chrome.storage.local` | Staff, settings, last version check, last WhatsApp chat, username, and the encrypted password and bank account |
| `chrome.storage.session` | Reminders already announced and failed sign-in state |
| IndexedDB `bara-vault` | The non-exportable encryption key |

## Reading the schedule

`collectBookings` in `lib.js` loads one day of schedule JSON, drops cancelled bookings, and turns the rest into slots per court. HOLD slots are skipped because their checkout may still be abandoned.

If a direct request does not carry the admin session, the same request runs inside an admin tab. The popup may open a temporary tab, while the service worker only uses one that is already open.

## Sending reminders

```mermaid
sequenceDiagram
  participant A as chrome.alarms
  participant W as Service worker
  participant S as barabadminton.com
  participant U as Staff
  A->>W: Every minute and at exact times
  W->>S: GET schedule for today
  S-->>W: Bookings
  W->>W: Merge hours, skip announced ones
  W->>U: Badge, notification, chime, and voice
```

An exact alarm is created for each reminder, and the one-minute alarm acts as a safety net. The same name and time on several courts becomes one announcement.

## Composing an invoice

```mermaid
flowchart TD
  A["Click Buat Invoice"] --> B["Read detail page"]
  B --> C["Read group page"]
  C --> D["Read every booking detail"]
  D --> E{"All readable?"}
  E -->|No| F["Show an error"]
  E -->|Yes| G["Drop cancelled bookings"]
  G --> H["Merge hours, courts, and dates"]
  H --> I["Show text, masked number"]
```

The payment total is the sum of the **Total** values on the website, not a calculation from hourly rates. One unreadable page stops the process, because an incomplete group would give a wrong total.

The invoice window uses Shadow DOM so its styles do not mix with the admin page.

> [!WARNING]
> Invoices are read from the HTML of the reservation pages. If the website structure changes, update `parseDetail`, `groupUrl`, and `detailUrls` in `invoice.js`. The terms text is read from `/terms` by `parseTerms`.

## Security

- **Read-only for reservations.** Schedule, group, and detail data is loaded with GET requests. The only form ever submitted is the sign-in form, and only when automatic sign-in is used.
- **Encrypted password and bank account.** Both are encrypted with 256-bit AES-GCM. The key cannot be exported from the browser.
- **Pause after a failed sign-in.** Automatic sign-in pauses for 10 minutes, or until the password is saved again, to reduce the risk of locking the account.
- **No business data in the code.** The bank account and staff names are entered in Settings and stored only in the browser.
- **Messages are never sent for you.** In WhatsApp Web, the extension only pastes text or attaches the terms PDF.
- **Updates never install themselves.** `update.js` only reads the public release from `api.github.com`, without cookies or user data. Download links are accepted only from this repo. Browsers do not let an extension replace its own files, so staff load the new version themselves.

| Permission | Reason |
| :-- | :-- |
| `barabadminton.com` | Read schedules and add the invoice button |
| `web.whatsapp.com` | Paste reports and attach the terms PDF in a chat |
| `storage` | Save settings |
| `tabs`, `scripting` | Use open admin and WhatsApp tabs, and sign in automatically |
| `alarms`, `notifications`, `tts`, `offscreen` | Reminders, version checks, voice, and chime |

## Build and release

```mermaid
flowchart LR
  T["Tag v*"] --> V["Match version"] --> N["Tests"] --> P["Build and sign .crx"] --> G["GitHub Releases"]
```

`scripts/build.sh` creates the `.zip` and `.crx`. The signing key is stored in the `CRX_PRIVATE_KEY` secret, so the `.crx` ID stays the same across versions. Its public key is the `key` in `manifest.json`, so folder installs use the same ID and a new version replaces the old one. The `.pem` file is never committed.

| Release | Contents |
| :-- | :-- |
| `bara-helper-<version>.zip` | For **Load unpacked** |
| `bara-helper-<version>.crx` | Signed package |
| `SHA256SUMS.txt` | Checksums for both files |

## See Also

- [Bara Helper README](README.en.md)
- [Release workflow](.github/workflows/release.yml)
- [Chrome extensions documentation](https://developer.chrome.com/docs/extensions)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=100&section=footer" width="100%" alt="">
