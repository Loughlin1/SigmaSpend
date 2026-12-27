// The Holidays page's content: headline figures, then trips coming up and past trips.
// Adding, editing, exporting and deleting a trip happen in dialogs.
import { useState } from 'react';
import ConfirmationModal from '../../../components/ui/ConfirmationModal';
import { groupTrips, todayIso } from '../holidayUtils';
import TripCard from './TripCard';
import TripDialog from './TripDialog';
import TripExportDialog from './TripExportDialog';
import TripStats from './TripStats';
import '../../../styles/dashboard.css';
import '../../../styles/holidays.css';

export default function Trips({
  holidays = [], loading = false, error = null, today,
  onCreateHoliday, onUpdateHoliday, onDeleteHoliday, onOpenTransactions,
  adding = false, onAddingChange,
}) {
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [exporting, setExporting] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const day = today ?? todayIso();
  const { ahead, past } = groupTrips(holidays, day);

  const closeDialog = () => { setEditing(null); onAddingChange?.(false); };
  const save = async (data) => {
    if (editing) await onUpdateHoliday(editing.id, data);
    else await onCreateHoliday(data);
    closeDialog();
  };

  const confirmDelete = async () => {
    try {
      await onDeleteHoliday(deleting.id);
      setDeleting(null);
      setDeleteError(null);
    } catch {
      setDeleteError(`Couldn’t delete ${deleting.name}. Check the backend is running, then try again.`);
      setDeleting(null);
    }
  };

  const cards = (list) => (
    <div className="trip-grid">
      {list.map(h => (
        <TripCard
          key={h.id}
          holiday={h}
          today={day}
          onOpenTransactions={onOpenTransactions}
          onExport={setExporting}
          onEdit={setEditing}
          onDelete={setDeleting}
        />
      ))}
    </div>
  );

  return (
    <div className="trips">
      {error && <p className="errorText" role="alert">Couldn’t load your trips. Check the backend is running, then reload.</p>}
      {deleteError && <p className="errorText" role="alert">{deleteError}</p>}

      {loading && holidays.length === 0 ? (
        <p className="trips__loading">Loading trips…</p>
      ) : holidays.length === 0 ? (
        <div className="trips-empty">
          <p className="trips-empty__title">No trips yet</p>
          <p>Add a trip, then link transactions to it from the Transactions page to see what it cost.</p>
          <button type="button" className="button" onClick={() => onAddingChange?.(true)}>Add your first trip</button>
        </div>
      ) : (
        <>
          <TripStats holidays={holidays} today={day} />
          {ahead.length > 0 && (
            <section aria-labelledby="trips-ahead">
              <h2 id="trips-ahead" className="trips__heading">Coming up</h2>
              {cards(ahead)}
            </section>
          )}
          {past.length > 0 && (
            <section aria-labelledby="trips-past">
              <h2 id="trips-past" className="trips__heading">Past trips</h2>
              {cards(past)}
            </section>
          )}
        </>
      )}

      {(adding || editing) && (
        <TripDialog key={editing?.id ?? 'new'} holiday={editing} onSave={save} onClose={closeDialog} />
      )}

      {exporting && <TripExportDialog holiday={exporting} onClose={() => setExporting(null)} />}

      <ConfirmationModal
        isOpen={!!deleting}
        title={deleting ? `Delete ${deleting.name}?` : ''}
        message={deleting?.expense_count
          ? `Its ${deleting.expense_count} ${deleting.expense_count === 1 ? 'transaction stays' : 'transactions stay'} in your ledger, but won’t be linked to a trip any more. This can’t be undone.`
          : 'This can’t be undone.'}
        confirmText="Delete trip"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
