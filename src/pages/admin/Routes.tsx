import { Navigate, Route, Routes } from 'react-router-dom';
import Admin from './Admin';
import Tonight from './Tonight';
import { BoxOffice, Counter } from './Till';
import Kitchen from './Kitchen';
import Gate from './Gate';
import { Bookings, Enquiries } from './Bookings';
import Schedule from './Schedule';
import { Films, FoodAdmin, Promos } from './Catalogue';
import Screens from './Screens';
import Signage from './Signage';
import { People, Reports, SettingsPage } from './Business';

export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<Admin />}>
        <Route index element={<Tonight />} />
        <Route path="box-office" element={<BoxOffice />} /><Route path="counter" element={<Counter />} /><Route path="kitchen" element={<Kitchen />} /><Route path="gate" element={<Gate />} /><Route path="bookings" element={<Bookings />} />
        <Route path="schedule" element={<Schedule />} /><Route path="films" element={<Films />} /><Route path="screens" element={<Screens />} /><Route path="menu" element={<FoodAdmin />} /><Route path="promos" element={<Promos />} /><Route path="signage" element={<Signage />} />
        <Route path="reports" element={<Reports />} /><Route path="enquiries" element={<Enquiries />} /><Route path="people" element={<People />} /><Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}
