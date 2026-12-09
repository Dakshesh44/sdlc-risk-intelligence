import React, { useEffect, useMemo, useState } from 'react';
import { useAnalysis } from '../context/AnalysisContext';
import { Card, Button, Textarea } from '../components/UI';
import { Activity, ArrowRight, Check, CheckCircle2, Circle, ClipboardCheck, FileText, GitBranch, Layers3, LockKeyhole, Shield, Sparkles } from 'lucide-react';

const phases = [
    { id: 'requirements', name: 'Requirements', short: '01', icon: FileText, description: 'Capture the problem, users, scope, constraints, and acceptance criteria.', gate: 'Requirements baseline approved' },
    { id: 'architecture', name: 'Architecture', short: '02', icon: Layers3, description: 'Record system boundaries, key decisions, integrations, and quality attributes.', gate: 'Architecture and risks reviewed' },
    { id: 'planning', name: 'Planning & risk', short: '03', icon: Activity, description: 'Assess delivery risk, select a lifecycle approach, and shape the implementation plan.', gate: 'Plan and risk response accepted' },
    { id: 'development', name: 'Development', short: '04', icon: GitBranch, description: 'Break approved work into changes, with AI assistance operating inside team rules.', gate: 'Changes reviewed and merged' },
    { id: 'verification', name: 'Verification', short: '05', icon: ClipboardCheck, description: 'Check requirements, tests, security, and quality before release.', gate: 'Verification evidence complete' },
    { id: 'release', name: 'Release', short: '06', icon: Shield, description: 'Review readiness, approve rollout, and preserve a release record.', gate: 'Release owner authorizes deployment' },
    { id: 'operations', name: 'Operations', short: '07', icon: Activity, description: 'Track outcomes, incidents, and feedback; feed learning into the next cycle.', gate: 'Outcome review captured' },
];

const initialState = () => Object.fromEntries(phases.map((phase, index) => [phase.id, { status: index === 0 ? 'in_progress' : 'not_started', notes: '', approvedAt: null }]));

export default function Lifecycle() {
    const { activeProjectId, projects, history } = useAnalysis();
    const project = projects.find((item) => item.id === activeProjectId);
    const storageKey = `helix-lifecycle-${activeProjectId}`;
    const [workflow, setWorkflow] = useState(initialState);
    const [selectedId, setSelectedId] = useState('requirements');
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        try {
            const savedState = JSON.parse(localStorage.getItem(storageKey) || 'null');
            setWorkflow(savedState ? { ...initialState(), ...savedState } : initialState());
            setSelectedId('requirements');
        } catch {
            setWorkflow(initialState());
        }
    }, [storageKey]);

    const activePhase = phases.find((phase) => phase.id === selectedId) || phases[0];
    const phaseState = workflow[activePhase.id] || { status: 'not_started', notes: '' };
    const completedCount = phases.filter((phase) => workflow[phase.id]?.status === 'approved').length;
    const progress = Math.round((completedCount / phases.length) * 100);
    const latestAnalysis = useMemo(() => history[0], [history]);

    const updatePhase = (changes) => {
        setWorkflow((current) => ({ ...current, [activePhase.id]: { ...current[activePhase.id], ...changes } }));
        setSaved(false);
    };

    const saveNotes = () => {
        localStorage.setItem(storageKey, JSON.stringify(workflow));
        setSaved(true);
    };

    const approveGate = () => {
        const updated = { ...workflow, [activePhase.id]: { ...phaseState, status: 'approved', approvedAt: new Date().toISOString() } };
        const nextIndex = phases.findIndex((phase) => phase.id === activePhase.id) + 1;
        if (nextIndex < phases.length && updated[phases[nextIndex].id]?.status === 'not_started') {
            updated[phases[nextIndex].id] = { ...updated[phases[nextIndex].id], status: 'in_progress' };
        }
        setWorkflow(updated);
        localStorage.setItem(storageKey, JSON.stringify(updated));
        if (nextIndex < phases.length) setSelectedId(phases[nextIndex].id);
        setSaved(true);
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Project control plane</p>
                    <h1 className="mt-2 text-3xl font-bold tracking-tight">{project?.name || 'Lifecycle workspace'}</h1>
                    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Move from a clear problem to a monitored release. AI can assist within each phase; your team owns decisions and stage approvals.</p>
                </div>
                <div className="rounded-xl border border-border bg-card px-4 py-3 min-w-48">
                    <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Lifecycle gates</span><span className="font-semibold">{completedCount}/{phases.length} approved</span></div>
                    <div className="mt-3 h-2 rounded-full bg-accent"><div className="h-2 rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
                <Card title="Development lifecycle" subtitle="Each phase has a visible owner checkpoint before work proceeds.">
                    <div className="space-y-2">
                        {phases.map((phase, index) => {
                            const Icon = phase.icon;
                            const status = workflow[phase.id]?.status || 'not_started';
                            const selected = selectedId === phase.id;
                            return <button key={phase.id} onClick={() => setSelectedId(phase.id)} className={`w-full rounded-xl border p-3 text-left transition-all ${selected ? 'border-primary/60 bg-primary/5' : 'border-border bg-background/40 hover:border-primary/30'}`}>
                                <div className="flex items-center gap-3">
                                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${status === 'approved' ? 'bg-emerald-500/10 text-emerald-500' : selected ? 'bg-primary/10 text-primary' : 'bg-accent text-muted-foreground'}`}>
                                        {status === 'approved' ? <Check size={17} /> : <Icon size={17} />}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2"><span className="text-[10px] font-bold tracking-widest text-muted-foreground">{phase.short}</span><span className="text-sm font-semibold">{phase.name}</span>
                                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${status === 'approved' ? 'bg-emerald-500/10 text-emerald-500' : status === 'in_progress' ? 'bg-primary/10 text-primary' : 'bg-accent text-muted-foreground'}`}>{status === 'approved' ? 'Approved' : status === 'in_progress' ? 'In progress' : 'Queued'}</span>
                                        </div>
                                        <p className="mt-1 truncate text-xs text-muted-foreground">{phase.description}</p>
                                    </div>
                                    {selected ? <ArrowRight size={16} className="text-primary" /> : <Circle size={15} className="text-muted-foreground/50" />}
                                </div>
                            </button>;
                        })}
                    </div>
                </Card>

                <div className="space-y-6">
                    <Card>
                        <div className="flex items-start justify-between gap-4">
                            <div><p className="text-xs font-bold uppercase tracking-widest text-primary">Phase {activePhase.short}</p><h2 className="mt-1 text-xl font-bold">{activePhase.name}</h2></div>
                            <span className="rounded-full bg-accent px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{phaseState.status === 'approved' ? 'Gate approved' : 'Human review gate'}</span>
                        </div>
                        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{activePhase.description}</p>
                        <label className="mt-5 block text-xs font-bold uppercase tracking-wider text-muted-foreground">Working notes and evidence</label>
                        <Textarea className="mt-2 min-h-32" placeholder={`Capture decisions, evidence, owners, or acceptance criteria for ${activePhase.name.toLowerCase()}…`} value={phaseState.notes || ''} onChange={(event) => updatePhase({ notes: event.target.value, status: phaseState.status === 'not_started' ? 'in_progress' : phaseState.status })} />
                        <div className="mt-4 rounded-xl border border-border bg-accent/30 p-3">
                            <div className="flex gap-2 text-xs font-semibold"><LockKeyhole size={14} className="text-primary" />Gate: {activePhase.gate}</div>
                            <p className="mt-1 pl-5 text-xs text-muted-foreground">An authorized teammate records the decision. This prototype does not execute code or deploy releases.</p>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                            <Button variant="outline" onClick={saveNotes}>{saved ? 'Saved' : 'Save notes'}</Button>
                            <Button onClick={approveGate} disabled={phaseState.status === 'approved'}><CheckCircle2 size={15} className="mr-2" />{phaseState.status === 'approved' ? 'Gate approved' : 'Approve gate & continue'}</Button>
                        </div>
                    </Card>

                    <Card title="AI assistance & controls" subtitle="The current system supports decision preparation. Teams keep the authority.">
                        <div className="space-y-3">
                            <div className="flex gap-3 rounded-xl border border-border bg-background/40 p-3"><Sparkles size={17} className="mt-0.5 shrink-0 text-primary" /><div><p className="text-sm font-semibold">Risk intelligence</p><p className="mt-1 text-xs text-muted-foreground">Existing analysis scores delivery risk, recommends an SDLC approach, and explains its drivers.</p></div></div>
                            <div className="flex gap-3 rounded-xl border border-border bg-background/40 p-3"><ClipboardCheck size={17} className="mt-0.5 shrink-0 text-emerald-500" /><div><p className="text-sm font-semibold">Implementation planning</p><p className="mt-1 text-xs text-muted-foreground">Existing planner creates a phased plan. Review and approve its output before using it.</p></div></div>
                            <div className="flex items-center justify-between rounded-lg bg-accent/40 px-3 py-2 text-xs"><span className="text-muted-foreground">Latest risk review</span><span className="font-semibold">{latestAnalysis ? `${latestAnalysis.name} · ${latestAnalysis.model}` : 'No review yet'}</span></div>
                        </div>
                    </Card>
                </div>
            </div>
            <p className="text-center text-[11px] text-muted-foreground">Lifecycle workflow is a local prototype. Phase notes and approvals are stored in this browser for this project.</p>
        </div>
    );
}
