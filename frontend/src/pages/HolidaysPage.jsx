// src/pages/HolidaysPage.jsx
import { useState } from 'react';
import PageHeader from '../components/PageHeader';
import Trips from '../features/holidays/components/Trips';
import { useAppData } from '../app/appData';
import { useOpenTransactions } from '../app/navigation';

export default function HolidaysPage() {
  const {
    holidays, holidaysLoading, holidaysError, createHoliday, updateHoliday, deleteHoliday,
  } = useAppData();
  const openTransactions = useOpenTransactions();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <PageHeader
        title="Holidays"
        description="See what each trip cost and where the money went."
        actions={<button type="button" className="button" onClick={() => setAdding(true)}>+ Add trip</button>}
      />
      <Trips
        holidays={holidays}
        loading={holidaysLoading}
        error={holidaysError}
        onCreateHoliday={createHoliday}
        onUpdateHoliday={updateHoliday}
        onDeleteHoliday={deleteHoliday}
        onOpenTransactions={openTransactions}
        adding={adding}
        onAddingChange={setAdding}
      />
    </>
  );
}
