import { useEffect, useState } from 'react';
import { copy } from '../lib/format';
import { createInviteLink, deleteWorkspace, listMembers, removeMember, type Member, type Workspace } from '../lib/teams';
import { Icon } from './Icon';

/** Members of the selected team, the invite link, and leaving or deleting the team. */
export function TeamPanel({ workspace, userId, onLeft }: { workspace: Workspace; userId: string; onLeft: () => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const owner = workspace.role === 'owner';

  useEffect(() => {
    listMembers(workspace.id).then(setMembers, (e: Error) => setMsg(e.message));
  }, [workspace.id]);

  const act = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <section className="team glass">
      <div className="team-head">
        <h3>
          <Icon name="users" size={18} /> {members.length} member{members.length === 1 ? '' : 's'}
        </h3>
        <button
          className="primary small"
          onClick={() =>
            void act(async () => {
              const link = await createInviteLink(workspace.id);
              setMsg((await copy(link)) ? 'Invite link copied. Anyone who opens it and signs in joins this team (valid for 14 days).' : link);
            })
          }
        >
          <Icon name="link" size={16} /> Copy invite link
        </button>
      </div>
      <ul className="members">
        {members.map((m) => (
          <li key={m.user_id}>
            <span className="avatar">
              <Icon name="user" size={16} />
            </span>
            <span className="who-email">{m.email ?? 'Member'}</span>
            <span className="role">{m.role === 'owner' ? 'Owner' : 'Member'}</span>
            {owner && m.user_id !== userId && (
              <button className="link" onClick={() => void act(async () => (await removeMember(workspace.id, m.user_id), setMembers((x) => x.filter((y) => y.user_id !== m.user_id))))}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {msg && <p className="note">{msg}</p>}
      <div className="team-foot">
        {owner ? (
          confirm ? (
            <>
              <button className="danger small" onClick={() => void act(async () => (await deleteWorkspace(workspace.id), onLeft()))}>
                Delete team for everyone
              </button>
              <button className="ghost small" onClick={() => setConfirm(false)}>
                Keep
              </button>
            </>
          ) : (
            <button className="ghost small" onClick={() => setConfirm(true)}>
              Delete team
            </button>
          )
        ) : (
          <button className="ghost small" onClick={() => void act(async () => (await removeMember(workspace.id, userId), onLeft()))}>
            Leave team
          </button>
        )}
      </div>
    </section>
  );
}
