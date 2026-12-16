import type { Session } from '@supabase/supabase-js';
import { signOut } from '../lib/auth';
import type { Workspace } from '../lib/teams';
import type { View } from '../types';
import { Icon } from './Icon';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

interface Props {
  view: View;
  session: Session | null;
  accounts: boolean;
  onSignIn: () => void;
  onNew: () => void;
  recent: { id: string; title: string }[];
  workspaces: Workspace[];
  workspaceId: string | null;
  onWorkspace: (id: string | null) => void;
  onWorkspaceCreated: (id: string) => void;
}

export function Brand() {
  return (
    <a className="brand" href="#">
      <span className="mark">
        <Icon name="wave" size={18} />
      </span>
      Transcribe
    </a>
  );
}

export function Sidebar({ view, session, accounts, onSignIn, onNew, recent, workspaces, workspaceId, onWorkspace, onWorkspaceCreated }: Props) {
  return (
    <nav className="sidebar glass" aria-label="Main">
      <Brand />
      <button className="pill" onClick={onNew}>
        <Icon name="plus" size={18} /> New transcript
      </button>

      {accounts && session && <WorkspaceSwitcher workspaces={workspaces} current={workspaceId} onPick={onWorkspace} onCreated={onWorkspaceCreated} />}

      <h4>Menu</h4>
      <a className="nav-item" href="#" aria-current={view === 'home' ? 'page' : undefined}>
        <Icon name="home" /> Transcribe
      </a>
      {accounts && (
        <a className="nav-item" href="#history" aria-current={view === 'history' ? 'page' : undefined}>
          <Icon name="library" /> {workspaceId ? 'Team transcripts' : 'My transcripts'}
        </a>
      )}

      {accounts && (
        <>
          <h4>Recent</h4>
          {session ? (
            recent.length ? (
              recent.map((r) => (
                <a key={r.id} className="nav-item recent" href="#history" title={r.title}>
                  <Icon name="text" size={18} /> <span>{r.title}</span>
                </a>
              ))
            ) : (
              <p className="hint">Finished transcripts show up here.</p>
            )
          ) : (
            <p className="hint">Sign in to keep your transcripts.</p>
          )}
        </>
      )}

      {accounts && (
        <div className="account">
          {session ? (
            <>
              <span className="avatar">
                <Icon name="user" size={18} />
              </span>
              <span className="email" title={session.user.email}>
                {session.user.email}
              </span>
              <button className="ghost small" onClick={() => void signOut()}>
                Sign out
              </button>
            </>
          ) : (
            <button className="primary wide" onClick={onSignIn}>
              Sign in
            </button>
          )}
        </div>
      )}
    </nav>
  );
}

/** Phone layout: a slim header and a tab bar at the bottom. */
export function MobileBar({ view, session, accounts, onSignIn }: Pick<Props, 'view' | 'session' | 'accounts' | 'onSignIn'>) {
  return (
    <>
      <header className="mobile-top glass">
        <Brand />
        {accounts &&
          (session ? (
            <button className="ghost small" onClick={() => void signOut()}>
              Sign out
            </button>
          ) : (
            <button className="primary small" onClick={onSignIn}>
              Sign in
            </button>
          ))}
      </header>
      <nav className="tabbar glass" aria-label="Main">
        <a href="#" aria-current={view === 'home' ? 'page' : undefined}>
          <Icon name="home" />
          Transcribe
        </a>
        {accounts && (
          <a href="#history" aria-current={view === 'history' ? 'page' : undefined}>
            <Icon name="library" />
            My transcripts
          </a>
        )}
        <a href="#settings">
          <Icon name="sliders" />
          Settings
        </a>
      </nav>
    </>
  );
}
