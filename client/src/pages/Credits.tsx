import credits from '../../public/food/credits.json';
import { PageHead } from '../components/ui.tsx';

export default function Credits() {
  return (
    <div>
      <PageHead title="Photo credits" intro="Food photos come from Wikimedia Commons under open licences. They were resized and cropped, and they illustrate the type of dish rather than a real restaurant's food." />
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {credits.map((c) => (
          <li key={c.file} className="flex gap-3">
            <img src={`/food/${c.file}`} alt="" loading="lazy" className="size-16 shrink-0 rounded-lg object-cover" />
            <p className="min-w-0 text-sm"><a href={c.page} target="_blank" rel="noreferrer" className="font-semibold break-words text-brand-ink hover:underline">{c.title}</a><span className="block text-soft">{c.author || 'Author listed at source'}</span>{c.licenseUrl ? <a href={c.licenseUrl} target="_blank" rel="noreferrer" className="text-soft underline">{c.license}</a> : <span className="text-soft">{c.license}</span>}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
