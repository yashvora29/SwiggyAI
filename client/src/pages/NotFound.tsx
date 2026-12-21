import { Compass } from 'lucide-react';
import { ButtonLink, Empty } from '../components/ui.tsx';

export default function NotFound() {
  return <Empty icon={<Compass />} title="This page does not exist" action={<ButtonLink to="/">Go home</ButtonLink>}>The link may be old, or the address may have a typo.</Empty>;
}
