import { CheatSheets, Companies, Estimation, Framework, Home, SECTIONS } from './Hub';

/** Interview prep pages under #/interview/<sub>. */
export function InterviewView({ sub }: { sub: string }) {
  const [page] = sub.split('/');
  if (page === 'framework') return <Framework />;
  if (page === 'estimation') return <Estimation />;
  if (page === 'cheatsheets') return <CheatSheets />;
  if (page === 'companies') return <Companies />;
  return <Home />;
}

export function InterviewNav({ sub }: { sub: string; q: string }) {
  const page = sub.split('/')[0];
  return (
    <div className="navgroup">
      <div className="navcat">Interview prep</div>
      {SECTIONS.map((s) => (
        <a key={s.id} href={`#/interview${s.id ? `/${s.id}` : ''}`} className={page === s.id ? 'on' : ''}>
          {s.icon} {s.name}
        </a>
      ))}
    </div>
  );
}
