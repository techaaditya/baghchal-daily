import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { Splash } from './Splash';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <Splash
        onLaunchGame={(e) => {
          void requestExpandedMode(e.nativeEvent, 'game');
        }}
      />
    </StrictMode>
  );
}
