import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Check, ChevronDown, CircleHelp, Headphones, Leaf, Search, ShieldCheck, Sprout, Truck, UserRound, Wallet, X, type LucideIcon } from 'lucide-react';
import { useAuth, type Role } from '../../context/AuthContext';
import { ContentCard } from '../../components/ContentCard';
import { Button } from '../../components/Button';
import api from '../../services/api';

type Category = 'Getting started' | 'Account & access' | 'Your workspace' | 'Payments & records';
type Question = { id: string; category: Category; question: string; answer: string; path?: string; link?: string; roles?: Role[] };
const categories: { name: Category; icon: LucideIcon; description: string }[] = [
  { name: 'Getting started', icon: Sprout, description: 'Find your way around the network.' },
  { name: 'Account & access', icon: ShieldCheck, description: 'Profiles, approvals and signing in.' },
  { name: 'Your workspace', icon: BookOpen, description: 'Guidance for your everyday tasks.' },
  { name: 'Payments & records', icon: Wallet, description: 'Understand balances and activity.' },
];
const questions: Question[] = [
  { id: 'support-request', category: 'Getting started', question: 'How do I send a support request?', answer: 'Open Help & support and fill in the subject, topic and details under Send a support request. After submission, keep the request reference. The request is saved for administrators even when email notifications are unavailable.', path: 'help#support-details', link: 'Send a support request' },
  { id: 'support-response', category: 'Getting started', question: 'Where can I see the response to my request?', answer: 'Open My requests in Help & support. Expand a request to see its current status and latest support response. Use Refresh to check for updates. Responses appear here; they are not sent to your email.', path: 'help/requests', link: 'View my requests' },
  { id: 'start', category: 'Getting started', question: 'Where should I start?', answer: 'Your overview is the starting point for your workspace. Use the sidebar to open the tools available to your role. You can return here at any time through Help & support.', path: 'overview', link: 'Open my overview' },
  { id: 'catalogue', category: 'Getting started', question: 'Can I browse harvests without placing an order?', answer: 'Yes. The public Harvest Catalogue lets you explore listings and review crop, grade, quantity, price and district information. Viewing a listing does not reserve produce or submit an order.', path: '/catalogue', link: 'Explore harvests' },
  { id: 'roles', category: 'Getting started', question: 'What does each role do?', answer: 'Farmers manage farms and produce. Buyers explore supply and manage purchasing activity. Drivers work with assigned transport tasks. Administrators review access and operations. Each account has its own role-specific workspace.', path: '/roles', link: 'Explore the platform roles' },
  { id: 'profile', category: 'Account & access', question: 'Where can I view or update my profile?', answer: 'Open your name in the top bar to view My Profile, then use Edit Profile for the fields available to your account. Some identity details may be locked and cannot be changed from the profile form.', path: 'profile', link: 'Open my profile' },
  { id: 'approval', category: 'Account & access', question: 'Why is an account waiting for approval?', answer: 'New registrations may need an administrator to review them before workspace access is available. A pending registration is not an approved account. Keep your registration details and follow the approval instructions shown during sign-up.' },
  { id: 'session', category: 'Account & access', question: 'Why was I asked to sign in again?', answer: 'Sessions expire, and account access can change. Sign in again with the correct account. If access is still restricted, note the exact message and ask your platform administrator to check your account status.' },
  { id: 'empty', category: 'Your workspace', question: 'Why is a page showing no records?', answer: 'Check the selected filters, date range and account role first. An empty list can mean there are no matching records yet. If the page shows a loading error instead, use its retry option and check your connection before trying again.' },
  { id: 'farms', category: 'Your workspace', question: 'How do I add a farm and manage produce?', answer: 'Start in My farms to add or review your farm details. Use My produce for produce listings and Harvest calendar for harvest batches. Check the information on each page before saving changes.', roles: ['farmer'], path: 'farms', link: 'Go to My farms' },
  { id: 'requests', category: 'Your workspace', question: 'Where can I find buyer requests?', answer: 'Open Buyer requests to review demand details and the offer options available to you. Review the crop, quantity and other requirements before responding.', roles: ['farmer'], path: 'buyer-requests', link: 'View buyer requests' },
  { id: 'demands', category: 'Your workspace', question: 'Where do I manage what I need to buy?', answer: 'Use Marketplace to explore supply and My demands to create or review your procurement requirements. My orders contains your order activity. A public harvest preview alone does not create an order.', roles: ['buyer'], path: 'demands', link: 'Open My demands' },
  { id: 'disputes', category: 'Your workspace', question: 'Where do I review a delivery or an existing dispute?', answer: 'Use Acceptance to review delivery information and the available acceptance actions. My disputes shows your dispute records and their details. Check the relevant order before taking an action.', roles: ['buyer'], path: 'disputes', link: 'Open My disputes' },
  { id: 'trips', category: 'Your workspace', question: 'Where can I find my assigned trips?', answer: 'Open Assigned trips to review your trips and their details. Pickup sequence and Pickup stops help you find the related collection activity. If no trip is assigned, check with the person coordinating dispatch.', roles: ['driver'], path: 'trips', link: 'View assigned trips' },
  { id: 'incident', category: 'Your workspace', question: 'How do I record a delivery incident?', answer: 'Open Incidents in your driver workspace and use the report action. Include the relevant trip and a clear description of what happened. Review your details before submitting.', roles: ['driver'], path: 'incidents', link: 'Open incidents' },
  { id: 'approvals', category: 'Your workspace', question: 'Where do I review account approval requests?', answer: 'Open People & access, then Approval requests. Review the account details and supporting information before taking an approval action.', roles: ['admin'], path: 'people/approvals', link: 'Review approval requests' },
  { id: 'operations', category: 'Your workspace', question: 'Where can I review orders and dispatch activity?', answer: 'Order operations and Dispatch are available in your admin sidebar. Open the relevant record to review its current state and available actions.', roles: ['admin'], path: 'orders', link: 'Open order operations' },
  { id: 'wallet', category: 'Payments & records', question: 'Where can I review my wallet activity?', answer: 'Open Agri wallet to review the balances, transaction records and actions available to your role. Read any simulation notices shown there: development wallet activity does not represent a real bank transfer.', roles: ['farmer', 'buyer'], path: 'wallet', link: 'Open Agri wallet' },
  { id: 'reconciliation', category: 'Payments & records', question: 'Where can I review wallet reconciliation?', answer: 'Use Reconciliation in the admin sidebar to review the available wallet and payment records. Check the record details and any simulation notices before interpreting a balance.', roles: ['admin'], path: 'reconciliation', link: 'Open reconciliation' },
  { id: 'history', category: 'Payments & records', question: 'Where can I find previous delivery activity?', answer: 'Open Delivery history to review earlier delivery records. Select a record for its details and use the trip reference when discussing an issue with your dispatch coordinator.', roles: ['driver'], path: 'history', link: 'Open delivery history' },
  { id: 'retry', category: 'Payments & records', question: 'What should I do if a save or payment action times out?', answer: 'Check the relevant record or transaction history before repeating the action. A delayed response does not always mean the action failed. Keep the reference and error message so the administrator can investigate without creating duplicate activity.' },
];
const roleNames: Record<Role, string> = { farmer: 'Farmer', buyer: 'Buyer / Shop', driver: 'Driver', admin: 'Administrator' };
const shortcuts: Record<Role, { title: string; path: string; icon: LucideIcon }[]> = {
  farmer: [{ title: 'My farms', path: 'farms', icon: Sprout }, { title: 'My produce', path: 'produce', icon: Leaf }, { title: 'Agri wallet', path: 'wallet', icon: Wallet }],
  buyer: [{ title: 'Marketplace', path: 'marketplace', icon: Leaf }, { title: 'My orders', path: 'orders', icon: BookOpen }, { title: 'Agri wallet', path: 'wallet', icon: Wallet }],
  driver: [{ title: 'Assigned trips', path: 'trips', icon: Truck }, { title: 'Incidents', path: 'incidents', icon: ShieldCheck }, { title: 'My profile', path: 'profile', icon: UserRound }],
  admin: [{ title: 'People & access', path: 'people', icon: UserRound }, { title: 'Order operations', path: 'orders', icon: BookOpen }, { title: 'Reconciliation', path: 'reconciliation', icon: Wallet }],
};
const muted = 'text-sm leading-6 text-[var(--muted)]';
const smallLabel = 'text-[10px] font-semibold uppercase tracking-[0.18em]';

export default function YM31() {
  const { user } = useAuth();
  if (!user) return null;
  const base = `/${user.role}/help`;
  return <div className="space-y-6 pb-4">
    <nav aria-label="Help navigation" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-4">
      {[{ path: base, title: 'Help & support', icon: Headphones }, { path: `${base}/faq`, title: 'Common questions', icon: CircleHelp }, { path: `${base}/requests`, title: 'My requests', icon: BookOpen }, ...(user.role === 'admin' ? [{ path: `${base}/inbox`, title: 'Support inbox', icon: ShieldCheck }] : [])].map(({ path, title, icon: Icon }) => <NavLink key={path} to={path} end className={({ isActive }) => `inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${isActive ? 'bg-[var(--soft)] text-[var(--accent-text)]' : 'text-[var(--muted)] hover:bg-[var(--surface)]'}`}><Icon size={17} />{title}</NavLink>)}
    </nav>
    <Routes>
      <Route index element={<HelpHome role={user.role} />} />
      <Route path="faq" element={<FAQ role={user.role} />} />
      <Route path="requests" element={<RequestHistory key="mine" role={user.role} />} />
      {user.role === 'admin' && <Route path="inbox" element={<RequestHistory key="inbox" role={user.role} admin />} />}
      <Route path="*" element={<Navigate to={base} replace />} />
    </Routes>
  </div>;
}

function HelpHome({ role }: { role: Role }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const base = `/${role}/help`;
  function search(event: FormEvent) {
    event.preventDefault();
    navigate(`${base}/faq${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
  }
  return <>
    <section className="relative overflow-hidden rounded-2xl bg-primary px-6 py-9 text-white sm:px-9 sm:py-11">
      <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full border-[40px] border-white/5" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-14 hidden text-white/10 lg:block"><Sprout size={150} strokeWidth={1} /></div>
      <div className="relative max-w-xl">
        <span className={`${smallLabel} inline-flex items-center gap-2 text-secondary`}><Headphones size={15} /> YIELDMATRIX HELP CENTRE</span>
        <h2 className="mb-3 mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">A little guidance.<br />A smoother day.</h2>
        <p className="max-w-lg text-sm leading-6 text-white/80">Find answers, get back on track, and make the most of your {roleNames[role].toLowerCase()} workspace.</p>
        <form onSubmit={search} role="search" className="mt-7 flex items-center gap-3 rounded-xl bg-[var(--surface)] p-2 pl-4 text-[var(--text)] shadow-sm">
          <Search size={19} className="shrink-0 text-[var(--muted)]" /><label htmlFor="help-search" className="sr-only">Search help questions</label>
          <input id="help-search" value={query} onChange={event => setQuery(event.target.value)} maxLength={150} placeholder="What can we help you with?" className="min-w-0 flex-1 bg-transparent py-2 text-sm" />
          <button type="submit" aria-label="Search help" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-ink"><ArrowRight size={18} /></button>
        </form><p className="mt-3 text-xs text-white/65">Try “profile”, “approval” or “records”</p>
      </div>
    </section>
    <section aria-labelledby="help-topics">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className={`${smallLabel} mb-2 text-[var(--muted)]`}>FIND YOUR ANSWER</p><h2 id="help-topics" className="text-xl font-semibold">How can we help?</h2></div><Link to={`${base}/faq`} className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)]">Browse all questions <ArrowRight size={16} /></Link></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{categories.map(({ name, icon: Icon, description }, index) => <Link key={name} to={`${base}/faq?category=${encodeURIComponent(name)}`} className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--accent-text)] hover:bg-[var(--soft)]">
        <div className="mb-5 flex items-center justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--soft)] text-[var(--accent-text)]"><Icon size={21} /></span><span className="text-xs text-[var(--muted)]">0{index + 1}</span></div>
        <h3 className="mb-2 text-sm font-semibold">{name}</h3><p className={`${muted} min-h-12`}>{description}</p><span className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">Explore topic <ArrowRight size={14} /></span>
      </Link>)}</div>
    </section>
    <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
      <ContentCard title="A good place to start" subtitle="Quick answers to keep your day moving."><QuestionList items={questions.filter(item => ['start', 'profile', 'empty'].includes(item.id))} role={role} /><Link to={`${base}/faq`} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)]">See all common questions <ArrowRight size={16} /></Link></ContentCard>
      <ContentCard title="Back to your workspace" subtitle={`Useful shortcuts for ${roleNames[role].toLowerCase()} accounts.`}><div className="space-y-3">{shortcuts[role].map(({ title, path, icon: Icon }) => <Link key={path} to={`/${role}/${path}`} className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-4 text-sm transition-colors hover:bg-[var(--soft)]"><Icon size={18} className="text-[var(--accent-text)]" /><span className="flex-1 font-medium">{title}</span><ArrowRight size={16} className="text-[var(--muted)]" /></Link>)}</div></ContentCard>
    </div>
    <SupportDetails role={role} />
  </>;
}

function FAQ({ role }: { role: Role }) {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const category = categories.some(item => item.name === params.get('category')) ? params.get('category')! : 'All topics';
  const available = questions.filter(item => !item.roles || item.roles.includes(role));
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const filtered = available.filter(item => (category === 'All topics' || item.category === category) && tokens.every(token => `${item.question} ${item.answer} ${item.category}`.toLowerCase().includes(token)));
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  }
  return <>
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--soft)] p-6 sm:p-8">
      <span className={`${smallLabel} text-[var(--accent-text)]`}>A LITTLE CLARITY GOES A LONG WAY</span><h2 className="mb-3 mt-3 text-3xl font-semibold tracking-tight">Common questions, answered.</h2><p className={muted}>Practical answers for your {roleNames[role].toLowerCase()} workspace. Search a question or choose a topic below.</p>
      <div role="search" className="mt-6 flex max-w-2xl items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3"><Search size={19} className="shrink-0 text-[var(--muted)]" /><label htmlFor="faq-search" className="sr-only">Search common questions</label><input id="faq-search" type="search" maxLength={150} value={query} onChange={event => update('q', event.target.value)} placeholder="Search questions and answers…" className="min-w-0 flex-1 bg-transparent text-sm" />{query && <button type="button" onClick={() => update('q', '')} aria-label="Clear search" className="rounded-md p-1 text-[var(--muted)]"><X size={17} /></button>}</div>
    </section>
    <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
      <aside className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><p className={`${smallLabel} mb-3 px-3 text-[var(--muted)]`}>BROWSE TOPICS</p>
        <div className="space-y-1">{['All topics', ...categories.map(item => item.name)].map(name => <button type="button" key={name} aria-pressed={category === name} onClick={() => update('category', name === 'All topics' ? '' : name)} className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ${category === name ? 'bg-[var(--soft)] font-semibold text-[var(--accent-text)]' : 'text-[var(--muted)] hover:bg-[var(--canvas)]'}`}><span>{name}</span><span className="text-xs">{available.filter(item => name === 'All topics' || item.category === name).length}</span></button>)}</div>
        <div className="mt-5 border-t border-[var(--border)] px-3 pt-5"><Headphones size={23} className="mb-3 text-[var(--accent-text)]" /><p className="mb-2 text-sm font-semibold">Still need a hand?</p><p className={`${muted} mb-4`}>Prepare the details of your issue before asking for help.</p><Link to={`/${role}/help#support-details`} className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)]">Get support guidance <ArrowRight size={15} /></Link></div>
      </aside>
      <ContentCard><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-semibold">{category}</h3><p role="status" className="text-xs text-[var(--muted)]">{filtered.length} {filtered.length === 1 ? 'answer' : 'answers'} found</p></div>
        {filtered.length ? <QuestionList key={`${query}-${category}`} items={filtered} role={role} /> : <div className="py-10 text-center"><Search size={28} className="mx-auto mb-4 text-[var(--muted)]" /><h3 className="mb-2 font-semibold">No matching questions</h3><p className={`${muted} mb-5`}>Try a shorter search or look in another topic.</p><Button variant="outline" onClick={() => setParams({})}>Clear filters</Button></div>}
      </ContentCard>
    </div>
  </>;
}

function QuestionList({ items, role }: { items: Question[]; role: Role }) {
  return <div className="divide-y divide-[var(--border)]">{items.map(item => <details key={item.id} className="group py-1"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 text-sm font-semibold [&::-webkit-details-marker]:hidden"><span>{item.question}</span><ChevronDown size={18} className="shrink-0 text-[var(--muted)] transition-transform group-open:rotate-180" /></summary><div className="pb-5 pr-5"><p className={muted}>{item.answer}</p>{item.path && <Link className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)]" to={item.path.startsWith('/') ? item.path : `/${role}/${item.path}`}>{item.link}<ArrowRight size={15} /></Link>}</div></details>)}</div>;
}

const supportTopics = { account: 'Account & access', workspace: 'Workspace issue', payments: 'Payments & records', other: 'Something else' };
const inputStyle = 'w-full rounded-xl border border-[var(--control-border)] bg-[var(--surface)] p-3 text-sm text-[var(--text)] disabled:opacity-60';
function supportError(error: unknown) {
  return (error as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not reach support. Check your connection and try again.';
}
type SupportRequest = {
  id: string; subject: string; category: keyof typeof supportTopics; message: string;
  status: 'open' | 'in_progress' | 'resolved'; response: string; version: number;
  email_status: 'pending' | 'accepted' | 'failed' | 'not_configured';
  created_at: string; updated_at: string;
  requester_name?: string; requester_email?: string; requester_role?: Role;
};
const statusNames = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };
const emailNames = { pending: 'Email pending', accepted: 'Email accepted by provider', failed: 'Email notification failed', not_configured: 'Email not configured' };

function SupportDetails({ role }: { role: Role }) {
  const section = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#support-details') section.current?.scrollIntoView({ block: 'start' });
  }, [hash]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('workspace');
  const [details, setDetails] = useState('');
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const requestKey = useRef<string | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ id: string; email_status: SupportRequest['email_status'] } | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    if (subject.trim().length < 5 || details.trim().length < 20) {
      setError('Enter at least 5 characters for the subject and 20 for the details.'); return;
    }
    submitting.current = true;
    setPending(true); setError(''); setSaved(null);
    try {
      requestKey.current ??= crypto.randomUUID();
      const { data } = await api.post('/ym31/requests', { subject: subject.trim(), category, message: details.trim(), requestKey: requestKey.current });
      setSaved(data.request); setSubject(''); setDetails(''); requestKey.current = null;
    } catch (cause) { setError(supportError(cause)); }
    finally { setPending(false); submitting.current = false; }
  }
  return <section ref={section} id="support-details" className="scroll-mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
    <div className="grid gap-7 lg:grid-cols-2">
      <div><span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-secondary/20 text-[var(--accent-text)]"><Headphones size={24} /></span><p className={`${smallLabel} mb-2 text-[var(--muted)]`}>LET’S GET YOU BACK ON TRACK</p><h2 className="mb-3 text-2xl font-semibold">Send a support request</h2><p className={muted}>Tell us what happened in your {roleNames[role].toLowerCase()} workspace. Your request will be saved for the support team to review.</p>
        <ol className="mt-5 space-y-3">{['Include the page or record reference.', 'Describe what you tried and the error you saw.', 'Follow the status and support response in My requests.'].map((step, index) => <li key={step} className="flex items-start gap-3 text-sm leading-6"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--soft)] text-[10px] font-semibold text-[var(--accent-text)]">{index + 1}</span>{step}</li>)}</ol>
        <Link to={`/${role}/help/requests`} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)]">View my requests <ArrowRight size={16} /></Link>
      </div>
      <form onSubmit={event => void submit(event)} className="space-y-4 rounded-xl bg-[var(--canvas)] p-5">
        <div><label htmlFor="support-subject" className="mb-2 block text-sm font-semibold">Subject</label><input id="support-subject" className={inputStyle} required minLength={5} maxLength={120} disabled={pending} value={subject} onChange={event => setSubject(event.target.value)} placeholder="A short description of your issue" /></div>
        <div><label htmlFor="support-topic" className="mb-2 block text-sm font-semibold">Topic</label><select id="support-topic" className={inputStyle} disabled={pending} value={category} onChange={event => setCategory(event.target.value)}>{Object.entries(supportTopics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div><label htmlFor="support-summary" className="mb-2 block text-sm font-semibold">What happened?</label><textarea id="support-summary" aria-describedby="support-description" className={`${inputStyle} resize-y leading-6`} rows={6} required minLength={20} maxLength={4000} disabled={pending} value={details} onChange={event => setDetails(event.target.value)} placeholder="Include the page, what you expected and any error message." /><p id="support-description" className="mt-2 text-xs leading-5 text-[var(--muted)]">Do not include passwords or payment credentials. Your message is shared with platform administrators and, when configured, the support email inbox.</p></div>
        {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {saved && <div role="status" className="rounded-xl bg-[var(--soft)] p-4 text-sm text-[var(--accent-text)]"><p className="flex items-center gap-2 font-semibold"><Check size={18} />Request saved</p><p className="mt-2 break-all">Reference: {saved.id}</p><p className="mt-2">{saved.email_status === 'accepted' ? 'The support email notification was accepted by the email provider.' : 'Your request is available in the support inbox. The email notification has not been confirmed.'}</p><Link className="mt-3 inline-block font-semibold underline" to={`/${role}/help/requests`}>Track your request</Link></div>}
        <div className="flex flex-wrap items-center justify-between gap-3"><Button type="submit" disabled={pending}>{pending ? 'Submitting…' : 'Submit request'}<ArrowRight size={16} /></Button><span className="text-xs text-[var(--muted)]">{details.length}/4000</span></div>
      </form>
    </div>
  </section>;
}

function RequestHistory({ role, admin = false }: { role: Role; admin?: boolean }) {
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [configured, setConfigured] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setRequests([]);
    api.get('/ym31/requests', { params: { page, scope: admin ? 'all' : 'mine' }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) { setRequests(data.requests); setHasMore(data.hasMore); setConfigured(data.emailConfigured); } })
      .catch(cause => { if (!controller.signal.aborted) setError(supportError(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, admin, reload]);
  return <ContentCard title={admin ? 'Support inbox' : 'My support requests'} subtitle={admin ? 'Review requests, share a response and keep their status up to date.' : 'Track your requests and read the latest response from the support team.'}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><Link to={`/${role}/help#support-details`} className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-text)]">New request <ArrowRight size={16} /></Link><Button variant="outline" disabled={loading} onClick={() => setReload(value => value + 1)}>Refresh</Button></div>
    {admin && !loading && !error && !configured && <p className="mb-5 rounded-xl bg-[var(--soft)] p-4 text-sm text-[var(--accent-text)]">Requests are saved here. Email notifications are not configured yet. Ask the platform maintainer to connect the support email service.</p>}
    {loading ? <p role="status" className={`${muted} py-8`}>Loading requests…</p> : error ? <p role="alert" className="py-4 text-sm text-red-700">{error}</p> : requests.length ? <div className="space-y-4">{requests.map(request => <RequestItem key={`${request.id}-${request.version}`} request={request} admin={admin} onSaved={() => setReload(value => value + 1)} />)}</div> : <div className="rounded-xl bg-[var(--canvas)] px-5 py-10 text-center"><Headphones size={28} className="mx-auto mb-3 text-[var(--accent-text)]" /><h3 className="font-semibold">No requests here yet</h3><p className={`${muted} mt-2`}>Submitted support requests will appear here.</p></div>}
    {!error && <div className="mt-6 flex items-center justify-between gap-3"><Button variant="outline" disabled={loading || page === 1} onClick={() => setPage(value => value - 1)}>Previous</Button><span className="text-sm text-[var(--muted)]">Page {page}</span><Button variant="outline" disabled={loading || !hasMore} onClick={() => setPage(value => value + 1)}>Next</Button></div>}
  </ContentCard>;
}

function RequestItem({ request, admin, onSaved }: { request: SupportRequest; admin: boolean; onSaved: () => void }) {
  const [status, setStatus] = useState(request.status);
  const [response, setResponse] = useState(request.response);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [emailStatus, setEmailStatus] = useState(request.email_status);
  async function save(event: FormEvent) {
    event.preventDefault(); setPending(true); setError(''); setNotice('');
    try { await api.patch(`/ym31/requests/${request.id}`, { status, response, version: request.version }); onSaved(); }
    catch (cause) { setError(supportError(cause)); }
    finally { setPending(false); }
  }
  async function retryEmail() {
    setPending(true); setError(''); setNotice('');
    try {
      const { data } = await api.post(`/ym31/requests/${request.id}/retry-email`);
      setEmailStatus(data.email_status);
      setNotice(data.email_status === 'accepted' ? 'Email accepted by the provider.' : 'Email could not be confirmed. The request remains saved.');
    } catch (cause) { setError(supportError(cause)); }
    finally { setPending(false); }
  }
  return <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
    <summary className="flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden"><div className="min-w-0"><span className="text-xs text-[var(--muted)]">{supportTopics[request.category]} · {new Date(request.created_at).toLocaleDateString()}</span><h3 className="mt-2 break-words text-base font-semibold">{request.subject}</h3><span className="mt-3 inline-flex rounded-full bg-[var(--soft)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">{statusNames[request.status]}</span></div><ChevronDown size={18} className="mt-2 shrink-0 transition-transform group-open:rotate-180" /></summary>
    <div className="mt-5 space-y-4 border-t border-[var(--border)] pt-5"><p className="break-all text-xs text-[var(--muted)]">Reference: {request.id}</p>{admin && <p className={muted}>{request.requester_name} · {request.requester_role}<br />{request.requester_email}</p>}<p className={`${muted} whitespace-pre-wrap break-words`}>{request.message}</p>
      {request.response ? <div className="rounded-xl bg-[var(--soft)] p-4"><h4 className="mb-2 text-sm font-semibold text-[var(--accent-text)]">Support response</h4><p className={`${muted} whitespace-pre-wrap break-words`}>{request.response}</p><p className="mt-3 text-xs text-[var(--muted)]">Updated {new Date(request.updated_at).toLocaleString()}</p></div> : <p className={muted}>No support response yet. Use Refresh to check for updates.</p>}
      {admin && <><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[var(--muted)]">{emailNames[emailStatus]}</p>{emailStatus !== 'accepted' && <Button variant="outline" disabled={pending} onClick={() => void retryEmail()}>Retry email</Button>}</div><form onSubmit={event => void save(event)} className="space-y-3"><label className="block text-sm font-semibold" htmlFor={`status-${request.id}`}>Request status</label><select id={`status-${request.id}`} className={inputStyle} disabled={pending} value={status} onChange={event => setStatus(event.target.value as SupportRequest['status'])}>{Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><label className="block text-sm font-semibold" htmlFor={`response-${request.id}`}>Response to requester</label><textarea id={`response-${request.id}`} className={`${inputStyle} resize-y`} disabled={pending} rows={4} maxLength={4000} required={status === 'resolved'} value={response} onChange={event => setResponse(event.target.value)} /><p className="text-xs text-[var(--muted)]">This response appears in the requester’s My requests page. It is not emailed.</p><Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save response & status'}</Button></form></>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}{notice && <p role="status" className={muted}>{notice}</p>}
    </div>
  </details>;
}
