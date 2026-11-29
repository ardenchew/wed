import { useState } from 'react';
import { FreshLoadSplash } from '../components/FreshLoadSplash';

/**
 * The sign-in splash, held on screen with its stamp loader running, for design tweaks. Open /#/splash
 * (e.g. https://emilyandarden.com/#/splash).
 */
export default function SplashPreview() {
  const [startedAt] = useState(() => performance.now());
  return <FreshLoadSplash mode="preview" startedAt={startedAt} />;
}
