// A Windows notification from the server, so a new reply shows on the PC even when Agora is not the open tab
// (or the browser is closed). Clicking it opens the page in the browser.
// The texts go to PowerShell through environment variables, never inside the script: a reply from a stranger
// can not run anything.
import { spawn } from 'node:child_process';

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$t = [Security.SecurityElement]::Escape($env:AGORA_TOAST_TITLE)
$b = [Security.SecurityElement]::Escape($env:AGORA_TOAST_BODY)
$u = [Security.SecurityElement]::Escape($env:AGORA_TOAST_URL)
$xml = "<toast activationType='protocol' launch='$u'><visual><binding template='ToastGeneric'><text>$t</text><text>$b</text></binding></visual><audio src='ms-winsoundevent:Notification.Mail'/></toast>"
$doc = New-Object Windows.Data.Xml.Dom.XmlDocument
$doc.LoadXml($xml)
$toast = New-Object Windows.UI.Notifications.ToastNotification $doc
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show($toast)
`;
const ENCODED = Buffer.from(SCRIPT, 'utf16le').toString('base64');

// -> Promise<{ ok, error? }>. Never throws: a notification must never break the reply check.
export function notifyDesktop({ title, body = '', url = 'http://127.0.0.1:5177/inbox' } = {}) {
  if (process.platform !== 'win32' || process.env.AGORA_NO_DESKTOP_NOTIFY === '1') return Promise.resolve({ ok: false, error: 'not Windows' });
  return new Promise((resolve) => {
    let err = '';
    try {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', ENCODED], {
        windowsHide: true,
        env: {
          ...process.env,
          AGORA_TOAST_TITLE: String(title || 'Agora Leads').slice(0, 120),
          AGORA_TOAST_BODY: String(body || '').replace(/\s+/g, ' ').trim().slice(0, 220),
          AGORA_TOAST_URL: String(url),
        },
      });
      p.stderr.on('data', (d) => { err += d; });
      const timer = setTimeout(() => { try { p.kill(); } catch { /* gone */ } resolve({ ok: false, error: 'timeout' }); }, 20000);
      p.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: e.message }); });
      p.on('close', (code) => { clearTimeout(timer); resolve(code === 0 ? { ok: true } : { ok: false, error: err.trim().slice(0, 300) || `exit ${code}` }); });
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}
