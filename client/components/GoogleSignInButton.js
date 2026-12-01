"use client";

import { useEffect, useRef, useState } from 'react';
import { GOOGLE_CLIENT_ID } from '../utils/auth';

// The official Google Identity Services sign-in button. Loads the GIS
// script on demand, renders Google's own button, and hands the ID token
// (a JWT signed by Google) to the parent — the server verifies it at
// POST /api/auth/google. No password or profile data ever passes
// through this component except the credential Google returns.
export default function GoogleSignInButton({ onCredential, onError, disabled }) {
  const buttonRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const errorRef = useRef(onError);
  const [loadError, setLoadError] = useState(null);
  const [ready, setReady] = useState(false);

  // Keep the latest callbacks without re-running the effect.
  callbackRef.current = onCredential;
  errorRef.current = onError;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    let cancelled = false;

    const init = () => {
      if (cancelled) return;
      try {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response) => {
            if (response?.credential) {
              callbackRef.current?.(response.credential);
            } else {
              errorRef.current?.('Google sign-in returned no credential.');
            }
          },
          auto_select: false,
        });
        if (buttonRef.current) {
          window.google.accounts.id.renderButton(buttonRef.current, {
            theme: 'outline',
            size: 'large',
            width: 320,
            text: 'continue_with',
          });
          setReady(true);
        }
      } catch (err) {
        setLoadError('Google sign-in failed to start. Try again.');
      }
    };

    if (window.google?.accounts?.id) {
      init();
      return () => { cancelled = true; };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = init;
    script.onerror = () => {
      if (!cancelled) setLoadError('Could not load Google sign-in. Check your connection and try again.');
    };
    document.head.appendChild(script);

    return () => { cancelled = true; };
    // The GIS client id never changes at runtime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <div className="p-3 bg-yellow-500/20 border border-yellow-500/50 rounded-lg text-yellow-200 text-sm">
        Google sign-in is not configured yet. The studio owner needs to set
        NEXT_PUBLIC_GOOGLE_CLIENT_ID (see GOOGLE-SETUP.md).
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-200 text-sm">
        {loadError}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col items-center">
      <div ref={buttonRef} className={disabled || !ready ? 'opacity-50 pointer-events-none' : ''} />
      {!ready && (
        <p className="text-gray-400 text-sm mt-2">Loading Google sign-in…</p>
      )}
    </div>
  );
}
