// Settings → Backup: copies of the database, newest first, and a button to make one now.
import { useState, useEffect, useCallback } from 'react';
import { backupApi } from '../../../api/client';
import SettingsPanel, { SettingsEmpty } from '../../../components/SettingsPanel';
import Toast from '../../../components/ui/Toast';

const fmt = (iso) => new Date(iso).toLocaleString('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit',
});

export default function BackupSection() {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [toast, setToast] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    backupApi.list()
      .then(setBackups)
      .catch(() => setBackups([]))
      .finally(() => setLoading(false));
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const handleTrigger = async () => {
    setTriggering(true);
    let res;
    try {
      res = await backupApi.trigger();
    } catch {
      setToast({ id: Date.now(), variant: 'danger', message: 'Backup failed. Check the server logs.' });
      setTriggering(false);
      return;
    }
    // Only a failed request means the backup failed: reporting the result stays outside the try.
    // The API returns the file's name only, never its path on the server.
    setToast({ id: Date.now(), variant: 'success', message: res?.filename ? `Backup created: ${res.filename}` : 'Backup created.' });
    setTriggering(false);
    load();
  };

  return (
    <SettingsPanel
      title="Backups"
      description="A copy of your database is saved automatically every time SigmaSpend stops. The last 30 copies are kept."
      actions={
        <button type="button" className="button" onClick={handleTrigger} disabled={triggering}>
          {triggering ? 'Creating backup…' : 'Back up now'}
        </button>
      }
    >
      {loading && backups.length === 0 ? (
        <p className="settings-panel__note">Loading backups…</p>
      ) : backups.length === 0 ? (
        <SettingsEmpty title="No backups yet">
          <p>The first one is made when SigmaSpend next stops, or choose Back up now to make one straight away.</p>
        </SettingsEmpty>
      ) : (
        <div className="settings-table-wrap">
          <table className="settings-table">
            <thead>
              <tr>
                <th>File</th>
                <th>Created</th>
                <th className="settings-table__num">Size</th>
              </tr>
            </thead>
            <tbody>
              {backups.map((b, i) => (
                <tr key={b.filename}>
                  <td>
                    <div className="settings-chips">
                      <span className="settings-file">{b.filename}</span>
                      {i === 0 && <span className="settings-chip settings-chip--latest">latest</span>}
                    </div>
                  </td>
                  <td>{fmt(b.created_at)}</td>
                  <td className="settings-table__num">{b.size_kb} KB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Toast
        key={toast?.id}
        message={toast?.message}
        variant={toast?.variant}
        duration={toast?.variant === 'danger' ? 0 : 4000}
        onDismiss={() => setToast(null)}
      />
    </SettingsPanel>
  );
}
