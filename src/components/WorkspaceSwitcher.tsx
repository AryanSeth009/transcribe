import { useState } from 'react';
import { createWorkspace, type Workspace } from '../lib/teams';
import { Icon } from './Icon';

/** Personal space or one of your teams; new transcripts are saved to the one picked here. */
export function WorkspaceSwitcher({ workspaces, current, onPick, onCreated }: { workspaces: Workspace[]; current: string | null; onPick: (id: string | null) => void; onCreated: (id: string) => void }) {
  const [naming, setNaming] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="switcher">
      <label htmlFor="ws">Workspace</label>
      <div className="ws-row">
        <Icon name={current ? 'users' : 'user'} size={18} />
        <select
          id="ws"
          value={current ?? ''}
          onChange={(e) => {
            if (e.target.value === '__new') setNaming('');
            else onPick(e.target.value || null);
          }}
        >
          <option value="">Personal</option>
          {workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
          <option value="__new">+ New team…</option>
        </select>
      </div>
      {naming !== null && (
        <form
          className="rename"
          onSubmit={async (e) => {
            e.preventDefault();
            const name = naming.trim();
            if (!name) return setNaming(null);
            try {
              const id = await createWorkspace(name);
              setNaming(null);
              setErr(null);
              onCreated(id);
            } catch (x) {
              setErr((x as Error).message);
            }
          }}
        >
          <input aria-label="Team name" placeholder="Team name" value={naming} onChange={(e) => setNaming(e.target.value)} autoFocus />
          <button type="submit" className="small">
            Create
          </button>
        </form>
      )}
      {err && <p className="err">{err}</p>}
    </div>
  );
}
