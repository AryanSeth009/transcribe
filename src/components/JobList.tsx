import { duration } from '../lib/format';
import type { Job } from '../lib/runner';
import { Icon } from './Icon';

interface Props {
  jobs: Job[];
  selected: string | null;
  onSelect: (id: string) => void;
}

/** Your files, one row each, like a playlist. */
export function JobList({ jobs, selected, onSelect }: Props) {
  if (!jobs.length) return null;
  return (
    <section className="block">
      <h2>Your files</h2>
      <ol className="rows">
        {jobs.map((job, i) => (
          <li key={job.id}>
            <button className={`row${job.id === selected ? ' active' : ''}`} onClick={() => onSelect(job.id)} aria-current={job.id === selected ? 'true' : undefined}>
              <span className="num">{job.state === 'running' ? <span className="eq" aria-label="Working"><i /><i /><i /></span> : jobs.length - i}</span>
              <span className="cover">
                <Icon name={job.state === 'done' ? 'text' : 'wave'} size={18} />
              </span>
              <span className="title">
                <strong>{job.file.name}</strong>
                <small>{job.status}</small>
              </span>
              <span className="lines">{job.segments.length ? `${job.segments.length} lines` : ''}</span>
              <span className="len">{job.length ? duration(job.length) : ''}</span>
              <span className="mini" aria-hidden="true">
                <i style={{ width: `${Math.round(job.progress * 100)}%` }} />
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
