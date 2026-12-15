import type { Session } from '@supabase/supabase-js';
import { signOut } from '../lib/auth';

export type View = 'home' | 'history';

interface Props {
  view: View;
  session: Session | null;
  accounts: boolean;
  onSignIn: () => void;
}

export function TopBar({ view, session, accounts, onSignIn }: Props) {
  return (
    <nav className="topbar">
      <div className="wrap">
        <a className="brand" href="#">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="6" fill="#04140d" />
            <g fill="#00a86b">
              <rect x="5" y="12" width="3" height="8" rx="1.5" />
              <rect x="10" y="7" width="3" height="18" rx="1.5" />
              <rect x="15" y="10" width="3" height="12" rx="1.5" />
              <rect x="20" y="5" width="3" height="22" rx="1.5" />
              <rect x="25" y="11" width="3" height="10" rx="1.5" />
            </g>
          </svg>
          Transcribe
        </a>
        {accounts && (
          <div className="nav">
            <a href="#" aria-current={view === 'home' ? 'page' : undefined}>
              New
            </a>
            <a href="#history" aria-current={view === 'history' ? 'page' : undefined}>
              My transcripts
            </a>
            {session ? (
              <span className="who">
                <span className="email">{session.user.email}</span>
                <button className="small" onClick={() => void signOut()}>
                  Sign out
                </button>
              </span>
            ) : (
              <button className="small go" onClick={onSignIn}>
                Sign in
              </button>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
