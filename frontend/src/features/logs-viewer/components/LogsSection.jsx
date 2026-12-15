import { useEffect, useState } from 'react';
import useLogs from '../hooks/useLogs';
import LogFilters from './LogFilters';
import LogTable from './LogTable';
import LogDetailSidebar from './LogDetailSidebar';
import SettingsPanel from '../../../components/SettingsPanel';
import '../../../styles/lists.css';

export default function LogsSection() {
  const [selectedEntry, setSelectedEntry] = useState(null);

  const {
    entries,
    total,
    modules,
    httpMethods,
    loading,
    error,
    filters,
    fetchLogs,
    fetchModules,
    handleFilterChange,
    resetFilters,
  } = useLogs();

  useEffect(() => {
    fetchModules();
    fetchLogs();
  }, [fetchModules, fetchLogs]);

  const handleReset = () => {
    resetFilters();
    fetchLogs({ level: '', module: '', since: '', limit: 200 });
  };

  const count = filters.search ? `${entries.length} of ${total} entries` : `${total} entries`;

  return (
    <SettingsPanel
      title="Logs"
      description="What the app’s backend has been doing, newest first. Select an entry to see its details."
      actions={<button type="button" className="inlineButton" onClick={() => fetchLogs()} disabled={loading}>Refresh</button>}
    >
      <LogFilters
        filters={filters}
        modules={modules}
        httpMethods={httpMethods}
        onChange={handleFilterChange}
        onSearch={() => fetchLogs()}
        onReset={handleReset}
      />

      {error && <p className="errorText" role="alert">Couldn’t load the logs: {error.message}</p>}

      {loading ? (
        <p className="settings-panel__note">Loading logs…</p>
      ) : (
        <>
          <p className="settings-toolbar__count" style={{ margin: 0 }} aria-live="polite">{count}</p>
          <LogTable entries={entries} onSelectEntry={setSelectedEntry} />
        </>
      )}

      <LogDetailSidebar
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </SettingsPanel>
  );
}
