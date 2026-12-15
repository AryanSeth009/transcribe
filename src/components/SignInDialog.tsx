import { useEffect, useRef, useState } from 'react';
import { signInWithEmail, signInWithGoogle } from '../lib/auth';

export function SignInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setSent(false);
      setError(null);
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="inner">
        <h2>Sign in to keep your transcripts</h2>
        <p className="note">Transcription stays free and on your device. Signing in only saves the text to your account, never the audio.</p>
        <button
          className="google"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const err = await signInWithGoogle();
            setBusy(false);
            if (err) setError(err);
          }}
        >
          Continue with Google
        </button>
        <div className="or">or</div>
        {sent ? (
          <p className="sent">Check {email} for a sign-in link. You can close this window.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError(null);
              const err = await signInWithEmail(email.trim());
              setBusy(false);
              if (err) setError(err);
              else setSent(true);
            }}
          >
            <label htmlFor="email">Email</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            <button className="go" type="submit" disabled={busy}>
              Email me a sign-in link
            </button>
          </form>
        )}
        {error && <p className="err">{error}</p>}
        <button className="close" onClick={onClose} aria-label="Close">
          Close
        </button>
      </div>
    </dialog>
  );
}
