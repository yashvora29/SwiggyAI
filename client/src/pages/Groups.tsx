import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UsersRound } from 'lucide-react';
import type { GroupOrderView } from '../../../shared/types.ts';
import { rupees } from '../../../shared/labels.ts';
import { NewGroup } from '../components/NewGroup.tsx';
import { Badge, Button, Card, Empty, Failed, Field, Loading, PageHead, SectionHead } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { plural } from '../lib/format.ts';

export default function Groups() {
  const go = useNavigate();
  const { data, error, reload } = useApi<GroupOrderView[]>('/groups');
  const [code, setCode] = useState('');
  const join = (e: FormEvent) => { e.preventDefault(); go(`/groups/${encodeURIComponent(code.trim().toUpperCase())}`); };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div>
        <PageHead title="Group Orders" intro="One kitchen, one delivery fee, and everyone sees exactly what they owe." />
        <SectionHead title="Your groups" />
        {error ? <Failed message={error} retry={reload} /> : !data ? <Loading /> : data.length === 0 ? (
          <Empty icon={<UsersRound />} title="You are not in a group yet">Create one here, or join a friend's with their code. To try it now, join the demo group with code ROOM21.</Empty>
        ) : (
          <ul className="space-y-3">
            {data.map((g) => (
              <li key={g.id}><Link to={`/groups/${g.id}`} className="flex items-center justify-between gap-4 rounded-card border border-line bg-card p-5 hover:border-soft/40">
                <div><p className="flex flex-wrap items-center gap-2 text-lg font-bold">{g.title}<Badge tone={g.status === 'open' ? 'good' : 'plain'}>{g.status === 'open' ? 'Open' : 'Submitted'}</Badge></p>
                  <p className="text-sm text-soft">{g.restaurant.name}, hosted by {g.isHost ? 'you' : g.hostName}</p><p className="text-sm text-soft">{g.readyCount} of {plural(g.participants.length, 'person has', 'people have')} picked food</p></div>
                <div className="text-right"><p className="text-xl font-extrabold">{rupees(g.bill.total)}</p><p className="text-sm whitespace-nowrap text-soft">{rupees(g.perPersonAverage)} each</p></div>
              </Link></li>
            ))}
          </ul>
        )}
      </div>
      <aside className="space-y-5">
        <Card><h2 className="mb-4 text-xl font-bold">Start a group</h2><NewGroup /></Card>
        <Card><h2 className="mb-4 text-xl font-bold">Join with a code</h2>
          <form onSubmit={join} className="flex items-end gap-2"><div className="flex-1"><Field label="Group code">{(p) => <input {...p} required value={code} onChange={(e) => setCode(e.target.value)} maxLength={10} placeholder="ROOM21" className="field uppercase placeholder:normal-case" />}</Field></div><Button type="submit" look="secondary">Open</Button></form></Card>
      </aside>
    </div>
  );
}
