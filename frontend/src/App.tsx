import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { SessionMonitorBanner } from './components/SessionMonitorBanner';

import { Dashboard } from './pages/Dashboard';
import { Accounts } from './pages/Accounts';
import { Trading } from './pages/Trading';
import { Portfolio } from './pages/Portfolio';
import { AICommand } from './pages/AICommand';
import { Backtest } from './pages/Backtest';
import { RiskCenter } from './pages/RiskCenter';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';
import './index.css';

function App() {
  return (
    <ThemeProvider>
      <Router>
        <div className="app-layout">
          <Sidebar />
          <div className="main-content">
            <SessionMonitorBanner />
            <Header />
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/accounts" element={<Accounts />} />
              <Route path="/trading" element={<Trading />} />
              <Route path="/portfolio" element={<Portfolio />} />
              <Route path="/risk" element={<RiskCenter />} />
              <Route path="/ai" element={<AICommand />} />
              <Route path="/backtest" element={<Backtest />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </div>
        </div>
      </Router>
    </ThemeProvider>
  );
}

export default App;
