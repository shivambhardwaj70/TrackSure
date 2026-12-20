import { Route, Routes } from 'react-router-dom';
import { JourneyProvider } from './hooks/JourneyContext.jsx';
import Layout from './components/layout/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import PlannerPage from './pages/PlannerPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import TrainLookupPage from './pages/TrainLookupPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <JourneyProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/plan" element={<PlannerPage />} />
          <Route path="/trains" element={<TrainLookupPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </JourneyProvider>
  );
}
