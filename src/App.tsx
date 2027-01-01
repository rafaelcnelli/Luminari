import { ErrorBoundary } from './components/ErrorBoundary';
import { OperatorConsole } from './components/OperatorConsole';
import { ProjectionWindow } from './components/ProjectionWindow';

function isProjectionMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'projection';
}

export default function App() {
  return (
    <ErrorBoundary>
      {isProjectionMode() ? <ProjectionWindow /> : <OperatorConsole />}
    </ErrorBoundary>
  );
}
