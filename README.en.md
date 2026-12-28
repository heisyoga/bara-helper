<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=200&section=header&text=Bara%20Helper&fontColor=ffffff&fontSize=56&fontAlignY=38" width="100%" alt="Bara Helper">

<img src="https://readme-typing-svg.demolab.com/?font=Barlow&weight=600&size=20&pause=1200&color=ED1C24&center=true&vCenter=true&width=600&height=40&lines=Daily+booking+reports;Live+courts+and+voice+reminders;Invoices+in+one+click" alt="">

[![release](https://img.shields.io/github/v/release/heisyoga/bara-helper?label=release&color=ED1C24&labelColor=0A0A0A)](https://github.com/heisyoga/bara-helper/releases/latest)
[![tests](https://img.shields.io/github/actions/workflow/status/heisyoga/bara-helper/ci.yml?branch=main&label=tests&labelColor=0A0A0A)](https://github.com/heisyoga/bara-helper/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-ED1C24?logo=googlechrome&logoColor=white&labelColor=0A0A0A)
![JavaScript](https://img.shields.io/badge/JavaScript-no_dependencies-ED1C24?logo=javascript&logoColor=white&labelColor=0A0A0A)

[Bahasa Indonesia](README.md) · **English** · [Documentation site](https://heisyoga.github.io/bara-helper/en/)

</div>

<sub>CHROMIUM EXTENSION</sub>

# Bara Helper

Create reports, monitor courts, and prepare invoices right from the Bara Badminton Hall admin panel.

| Browser | Platform | Interface language | Access |
| :-- | :-- | :-- | :-- |
| Chrome, Helium, and other Chromium browsers | macOS, Windows, Linux | Indonesian | A [barabadminton.com](https://barabadminton.com) admin account |

## Overview

Bara Helper reads the schedule from the admin panel and turns it into text that is ready to send. It never creates, changes, or deletes reservation data.

<table>
  <tr>
    <td width="33%" align="center" valign="top"><img src="docs/images/laporan.png" alt="Report tab with date picker, staff, and the generated report"><br><b>Report (Laporan)</b></td>
    <td width="33%" align="center" valign="top"><img src="docs/images/live-lapangan.png" alt="Live courts tab with current and upcoming bookings per court"><br><b>Live courts (Live Lapangan)</b></td>
    <td width="33%" align="center" valign="top"><img src="docs/images/pengaturan.png" alt="Settings tab with staff list, invoice account, automatic sign-in, and reminders"><br><b>Settings (Pengaturan)</b></td>
  </tr>
</table>

> [!NOTE]
> All images use sample data. Staff names and bank details are masked.

## Topics

### Essentials

- [Install the extension](#install-the-extension): download from Releases and load it into your browser.
- [Update the extension](#update-the-extension): change versions without losing settings.

### Daily work

- [Create a report](#create-a-report): the daily booking text for your group chat.
- [Monitor courts](#monitor-courts): current and upcoming bookings.
- [Create an invoice](#create-an-invoice): one invoice for every booking in a group.

### Customization

- [Reminders and automatic sign-in](#reminders-and-automatic-sign-in): voice, notifications, and the admin session.

### Development

- [Release a new version](#release-a-new-version): automatic `.crx` builds with GitHub Actions.
- [Architecture](ARCHITECTURE.en.md): components, data flow, and security.

## Install the extension

1. Download `bara-helper-<version>.zip` from [Releases](https://github.com/heisyoga/bara-helper/releases/latest) and extract it to a permanent folder.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose that folder.

> [!TIP]
> A `.crx` file is also available for Helium. First set `chrome://flags/#extension-mime-request-handling` to **Always prompt for install**. Without it, the browser shows `CRX_REQUIRED_PROOF_MISSING`. Google Chrome rejects `.crx` files from outside the Web Store, so use the `.zip`. See [download options](https://heisyoga.github.io/bara-helper/en/#unduh).

### Update the extension

Starting with version 1.12.0, Bara Helper checks for a new release every 6 hours. When there is one, you get a notification and a notice in the popup.

1. Open **Pengaturan** (Settings) > **Pembaruan** (Updates), then click **Unduh** (Download).
2. Extract the `.zip` file to a permanent folder.
3. Click **Buka Extensions** (Open Extensions), then **Load unpacked**.
4. Choose the new folder. It replaces the old version and keeps your settings.

<img src="docs/images/pembaruan.png" width="400" alt="Update card with a new version and steps to install it">

> [!IMPORTANT]
> If you installed version 1.12.2 or earlier from the `.zip`, remove the old Bara Helper in `chrome://extensions` first, install the new version, then enter your settings again. You only need to do this once.

## Create a report

1. Click the Bara Helper icon and choose a date.
2. Choose the staff on duty. Add their names first in the **Pengaturan** (Settings) tab. The order you click is the order in the report.
3. Click **Buat Laporan** (Create Report), then **Salin Teks** (Copy Text) or **Kirim ke WhatsApp** (Send to WhatsApp).

For bookings made under the hall operator's name, the name comes from the first line of the admin note. The website's **Cek Jadwal** (schedule) page shows that name too. If the note is empty, the original name stays.

<img src="docs/images/whatsapp.png" width="460" alt="Bara report panel in WhatsApp Web for choosing the destination chat">

In WhatsApp Web, the text is only pasted into the message box. You press send yourself.

## Monitor courts

The **Live Lapangan** tab shows the current booking, its remaining time, and the next booking on each court. Data refreshes every minute. The number on the icon, such as `2/3`, means two of three courts are in use.

## Create an invoice

1. Open **Cek Jadwal** (Check Schedule) and click a booking.
2. Click **Buat Invoice** (Create Invoice) next to **Ubah Jadwal** (Change Schedule).
3. Fill in the name on the `Nama:` line, then click **Salin Teks** (Copy Text).
4. To send the terms and conditions, type `/snk` in an empty WhatsApp Web message box. The PDF is attached right away, and you press send yourself. In the WhatsApp app, click **Unduh S&K (PDF)** (Download Terms) and attach the file. The text comes straight from the [terms page](https://barabadminton.com/terms).

> [!NOTE]
> Before your first invoice, enter the bank account number and holder once in **Pengaturan** (Settings) > **Rekening Invoice** (Invoice Account). They are stored encrypted in your browser. The screen shows only the last 4 digits, but the copied text contains the full number.

<img src="docs/images/tombol-invoice.png" alt="Create Invoice button next to Change Schedule">

<img src="docs/images/invoice.png" alt="Invoice window with editable billing text">

| Condition | Result in the invoice |
| :-- | :-- |
| Several booking codes, one group ID | Combined into one invoice |
| Consecutive hours on the same court | Written as one range |
| Several dates with the same schedule | Combined into one block |
| Same weekday and month | `Minggu, 3, 17, 24, dan 31 Januari 2027` |
| Every occurrence of a weekday in a month | `Setiap hari Rabu, Desember 2026` (every Wednesday) |
| Cancelled booking | Not counted |

The invoice text itself is in Indonesian.

## Reminders and automatic sign-in

Both are configured in the **Pengaturan** (Settings) tab.

- **Reminders**: a notification and voice message before playing time ends or a court is used. They keep running while the popup is closed, as long as the browser is open.
- **Automatic sign-in**: optional. The password is stored encrypted in the browser and used only on the barabadminton.com sign-in page.

> [!IMPORTANT]
> Anyone who uses the same browser profile can trigger automatic sign-in. Don't turn it on for a shared computer.

## Release a new version

1. Increase `version` in `bara-helper/manifest.json`, then commit and push.
2. Push a tag with the same number:

   ```bash
   git tag v1.13.0 && git push origin v1.13.0
   ```

GitHub Actions runs the tests, builds the `.crx` and `.zip`, and publishes them in Releases. To run the tests yourself:

```bash
node --test tests/*.test.js
```

## Technology

<img src="https://skillicons.dev/icons?i=js,html,css,nodejs,bash,githubactions" alt="JavaScript, HTML, CSS, Node.js, Bash, GitHub Actions">

## See Also

- [Bara Helper Guide](https://heisyoga.github.io/bara-helper/en/guide.html)
- [Bara Helper architecture](ARCHITECTURE.en.md)
- [Release history](https://github.com/heisyoga/bara-helper/releases)
- [Barlow font license](bara-helper/fonts/OFL-LICENSE.txt)

<a href="https://github.com/heisyoga/bara-helper"><img src="https://github-readme-stats.vercel.app/api/pin/?username=heisyoga&repo=bara-helper&title_color=ED1C24&icon_color=ED1C24&text_color=ffffff&bg_color=0A0A0A&hide_border=true" alt="bara-helper repository card"></a>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0A0A0A,60:3A0B0E,100:ED1C24&height=100&section=footer" width="100%" alt="">
