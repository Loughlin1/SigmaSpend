// src/pages/HolidaysPage.jsx
import PageHeader from '../components/PageHeader';
import HolidayAnalyticsSection from '../features/holidays/components/HolidayAnalyticsSection';
import HolidayList from '../features/holidays/components/HolidayList';
import { useAppData } from '../app/appData';
import { useOpenTransactions } from '../app/navigation';

export default function HolidaysPage() {
  const {
    holidays, holidaysLoading, holidaysError, createHoliday, updateHoliday, deleteHoliday,
  } = useAppData();
  const openTransactions = useOpenTransactions();

  return (
    <>
      <PageHeader title="Holidays" description="Track what each trip cost, and manage your holidays." />

      <HolidayAnalyticsSection
        holidays={holidays}
        loading={holidaysLoading}
        defaultCollapsed={false}
        onViewTransactions={(holidayId) => openTransactions({ holiday_id: String(holidayId) })}
      />

      <HolidayList
        holidays={holidays}
        loading={holidaysLoading}
        error={holidaysError}
        onCreateHoliday={createHoliday}
        onUpdateHoliday={updateHoliday}
        onDeleteHoliday={deleteHoliday}
        defaultCollapsed={false}
      />
    </>
  );
}
