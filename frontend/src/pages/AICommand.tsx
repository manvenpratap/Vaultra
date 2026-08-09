import { AISignalCard } from '../components/AISignalCard';

export function AICommand() {
  return (
    <div className="page-container" style={{ height: 'calc(100vh - 120px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: '800px' }}>
        <AISignalCard />
      </div>
    </div>
  );
}
