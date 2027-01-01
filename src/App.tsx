import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OperatorConsole } from './components/OperatorConsole';
import { ProjectionWindow } from './components/ProjectionWindow';

function isProjectionMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'projection';
}

export default function App() {
  const projection = isProjectionMode();
  return (
    <ErrorBoundary>
      {projection ? (
        <ProjectionWindow />
      ) : (
        <>
          <OperatorConsole />
          <OfflineIndicator />
        </>
      )}
    </ErrorBoundary>
  );
}
