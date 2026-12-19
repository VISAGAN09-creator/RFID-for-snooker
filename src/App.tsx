import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ClubProvider } from './lib/store';
import { ToastProvider } from './components/Toast';
import { TapOverlayProvider } from './components/TapOverlay';
import { ScanGateway } from './components/scan/ScanGateway';
import { AppShell } from './components/AppShell';
import { LiveFloor } from './pages/LiveFloor';
import { Counter } from './pages/Counter';
import { Customers } from './pages/Customers';
import { CustomerProfile } from './pages/CustomerProfile';
import { Cards } from './pages/Cards';
import { Ledger } from './pages/Ledger';
import { Sessions } from './pages/Sessions';
import { WinnerStays } from './pages/WinnerStays';
import { Bookings } from './pages/Bookings';
import { Canteen } from './pages/Canteen';
import { Analytics } from './pages/Analytics';
import { Staff } from './pages/Staff';
import { Audit } from './pages/Audit';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <ClubProvider>
        <ToastProvider>
          <TapOverlayProvider>
            <ScanGateway>
              <Routes>
                <Route element={<AppShell />}>
                  <Route path="/" element={<LiveFloor />} />
                  <Route path="/counter" element={<Counter />} />
                  <Route path="/customers" element={<Customers />} />
                  <Route path="/customers/:id" element={<CustomerProfile />} />
                  <Route path="/cards" element={<Cards />} />
                  <Route path="/ledger" element={<Ledger />} />
                  <Route path="/sessions" element={<Sessions />} />
                  <Route path="/winner-stays" element={<WinnerStays />} />
                  <Route path="/bookings" element={<Bookings />} />
                  <Route path="/canteen" element={<Canteen />} />
                  <Route path="/analytics" element={<Analytics />} />
                  <Route path="/staff" element={<Staff />} />
                  <Route path="/audit" element={<Audit />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>
              </Routes>
            </ScanGateway>
          </TapOverlayProvider>
        </ToastProvider>
      </ClubProvider>
    </BrowserRouter>
  );
}
