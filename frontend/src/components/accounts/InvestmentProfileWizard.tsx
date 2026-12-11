import { useState } from 'react';
import {
  Target,
  TrendingUp,
  Shield,
  Layers,
  Wallet,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Rocket,
  Palmtree,
  GraduationCap,
  Coins,
  ShieldCheck,
  Hourglass,
  Calendar,
  Trees,
  ShieldAlert,
  Anchor,
  PlusCircle,
  Globe,
  Building2,
  Cpu,
  Stethoscope,
  HardHat,
  ShoppingCart,
  Sprout,
  BarChart3,
  Briefcase,
  Trophy,
  Gauge,
  Flame
} from 'lucide-react';
import { saveInvestmentProfile, InvestmentProfile } from '../../utils/api';

interface WizardProps {
  onComplete: (profile: InvestmentProfile) => void;
  onSkip?: () => void;
  initialProfile?: Partial<InvestmentProfile>;
  isEditMode?: boolean;
  accountId?: string;
  accountLabel?: string;
}

interface Question {
  id: keyof Omit<InvestmentProfile, 'completed' | 'version'>;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  options: { value: string; label: string; description: string; icon: React.ReactNode }[];
}

const QUESTIONS: Question[] = [
  {
    id: 'goal',
    title: 'What is your primary investment goal?',
    subtitle: 'This shapes how the AI prioritises your opportunities',
    icon: <Target size={28} color="var(--accent-cyan, #00f5d4)" />,
    options: [
      { value: 'WEALTH_CREATION', label: 'Wealth Creation', description: 'Maximise long-term capital growth', icon: <Rocket size={20} color="var(--accent-cyan, #00f5d4)" /> },
      { value: 'RETIREMENT', label: 'Retirement Planning', description: 'Build a secure retirement corpus', icon: <Palmtree size={20} color="var(--accent-amber, #ff9f1c)" /> },
      { value: 'CHILD_EDUCATION', label: "Child's Education", description: 'Fund future education milestones', icon: <GraduationCap size={20} color="var(--accent-violet, #9d4edd)" /> },
      { value: 'INCOME_DIVIDENDS', label: 'Regular Income', description: 'Generate dividends and passive income', icon: <Coins size={20} color="var(--profit-green, #10b981)" /> },
      { value: 'CAPITAL_PRESERVATION', label: 'Capital Preservation', description: 'Protect wealth with minimal risk', icon: <ShieldCheck size={20} color="var(--accent-blue, #0066ff)" /> },
    ]
  },
  {
    id: 'horizon',
    title: 'What is your investment time horizon?',
    subtitle: 'Longer horizons unlock compounding power and wider target ranges',
    icon: <TrendingUp size={28} color="var(--accent-amber, #ff9f1c)" />,
    options: [
      { value: '1-3 YEARS', label: '1-3 Years', description: 'Short-term, capital protection focus', icon: <Hourglass size={20} color="var(--accent-cyan, #00f5d4)" /> },
      { value: '3-5 YEARS', label: '3-5 Years', description: 'Medium-term balanced growth', icon: <Calendar size={20} color="var(--accent-amber, #ff9f1c)" /> },
      { value: '5-10 YEARS', label: '5-10 Years', description: 'Long-term wealth compounding', icon: <TrendingUp size={20} color="var(--profit-green, #10b981)" /> },
      { value: '10+ YEARS', label: '10+ Years', description: 'Multi-decade retirement or legacy', icon: <Trees size={20} color="var(--accent-violet, #9d4edd)" /> },
    ]
  },
  {
    id: 'risk_reaction',
    title: 'How do you react to a 20% portfolio drop?',
    subtitle: 'Your emotional response to volatility defines your true risk tolerance',
    icon: <AlertTriangle size={28} color="var(--accent-rose, #f43f5e)" />,
    options: [
      { value: 'SELL_EXIT', label: 'Reduce Risk', description: 'I prefer to reduce exposure and protect capital', icon: <ShieldAlert size={20} color="var(--loss-red, #f43f5e)" /> },
      { value: 'HOLD_STEADY', label: 'Hold Steady', description: 'I stay the course with my original plan', icon: <Anchor size={20} color="var(--accent-amber, #ff9f1c)" /> },
      { value: 'BUY_MORE', label: 'Buy More', description: 'I see dips as opportunities to accumulate', icon: <PlusCircle size={20} color="var(--profit-green, #10b981)" /> },
    ]
  },
  {
    id: 'sector_preference',
    title: 'Which sectors do you prefer to focus on?',
    subtitle: 'AI will prioritise signals and news from your chosen sectors',
    icon: <Layers size={28} color="var(--accent-violet, #9d4edd)" />,
    options: [
      { value: 'DIVERSIFIED', label: 'Fully Diversified', description: 'Spread across all sectors equally', icon: <Globe size={20} color="var(--accent-cyan, #00f5d4)" /> },
      { value: 'BANKING', label: 'Banking & Finance', description: 'HDFC, ICICI, Bajaj Finance, etc.', icon: <Building2 size={20} color="var(--accent-amber, #ff9f1c)" /> },
      { value: 'IT', label: 'IT & Technology', description: 'TCS, Infosys, HCL Tech, Wipro', icon: <Cpu size={20} color="var(--accent-blue, #0066ff)" /> },
      { value: 'PHARMA', label: 'Pharma & Healthcare', description: 'Sun Pharma, Dr Reddy\'s, Cipla', icon: <Stethoscope size={20} color="var(--accent-rose, #f43f5e)" /> },
      { value: 'INFRA', label: 'Infrastructure & Capital Goods', description: 'L&T, Siemens, HAL, NTPC', icon: <HardHat size={20} color="var(--accent-violet, #9d4edd)" /> },
      { value: 'CONSUMPTION', label: 'FMCG & Consumption', description: 'HUL, ITC, Nestle, Tata Consumer', icon: <ShoppingCart size={20} color="var(--profit-green, #10b981)" /> },
    ]
  },
  {
    id: 'sip_budget',
    title: 'What is your monthly investment budget?',
    subtitle: 'Used to size SIP accumulation suggestions appropriately',
    icon: <Wallet size={28} color="var(--accent-lime, #10b981)" />,
    options: [
      { value: '<5K', label: 'Under ₹5,000', description: 'Getting started with small amounts', icon: <Sprout size={20} color="var(--profit-green, #10b981)" /> },
      { value: '5K-25K', label: '₹5,000 - ₹25,000', description: 'Regular monthly investor', icon: <BarChart3 size={20} color="var(--accent-cyan, #00f5d4)" /> },
      { value: '25K-1L', label: '₹25,000 - ₹1 Lakh', description: 'Serious long-term builder', icon: <Briefcase size={20} color="var(--accent-amber, #ff9f1c)" /> },
      { value: '>1L', label: 'Above ₹1 Lakh', description: 'High-conviction portfolio builder', icon: <Trophy size={20} color="var(--accent-violet, #9d4edd)" /> },
    ]
  },
  {
    id: 'risk_tolerance',
    title: 'How would you describe your risk appetite?',
    subtitle: 'This sets your AI signal confidence thresholds and filtering',
    icon: <Shield size={28} color="var(--accent-cyan, #00f5d4)" />,
    options: [
      { value: 'CONSERVATIVE', label: 'Conservative', description: 'Only high-conviction (80%+) signals. Wide stop-losses.', icon: <Shield size={20} color="var(--accent-blue, #0066ff)" /> },
      { value: 'MODERATE', label: 'Moderate', description: 'Balanced approach to risk and reward', icon: <Gauge size={20} color="var(--accent-amber, #ff9f1c)" /> },
      { value: 'AGGRESSIVE', label: 'Aggressive', description: 'All signals shown. Derivatives coverage enabled.', icon: <Flame size={20} color="var(--loss-red, #f43f5e)" /> },
    ]
  },
];

export function InvestmentProfileWizard({ onComplete, onSkip, initialProfile, isEditMode = false, accountId, accountLabel }: WizardProps) {
  const [step, setStep] = useState(0);
  const [slideDir, setSlideDir] = useState<'forward' | 'back'>('forward');
  const [saving, setSaving] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({
    goal: initialProfile?.goal ?? '',
    horizon: initialProfile?.horizon ?? '',
    risk_reaction: initialProfile?.risk_reaction ?? '',
    sector_preference: initialProfile?.sector_preference ?? '',
    sip_budget: initialProfile?.sip_budget ?? '',
    risk_tolerance: initialProfile?.risk_tolerance ?? '',
  });

  const q = QUESTIONS[step];
  const totalSteps = QUESTIONS.length;
  const progress = ((step) / totalSteps) * 100;
  const currentAnswer = answers[q.id] ?? '';
  const isLast = step === totalSteps - 1;

  const handleSelect = (value: string) => {
    setAnswers(prev => ({ ...prev, [q.id]: value }));
  };

  const handleNext = async () => {
    if (!currentAnswer) return;
    if (isLast) {
      await handleSubmit();
    } else {
      setSlideDir('forward');
      setStep(s => s + 1);
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      const profileData = {
        account_id: accountId,
        goal: answers.goal || 'WEALTH_CREATION',
        horizon: answers.horizon || '5-10 YEARS',
        risk_reaction: answers.risk_reaction || 'HOLD_STEADY',
        sector_preference: answers.sector_preference || 'DIVERSIFIED',
        sip_budget: answers.sip_budget || '25K-1L',
        risk_tolerance: answers.risk_tolerance || 'MODERATE',
      };
      const res = await saveInvestmentProfile(profileData, accountId);
      onComplete({ ...profileData, completed: true, version: 1, ...res?.profile });
    } catch (err) {
      console.error('Failed to save profile:', err);
      onComplete({
        account_id: accountId || 'global',
        goal: answers.goal || 'WEALTH_CREATION',
        horizon: answers.horizon || '5-10 YEARS',
        risk_reaction: answers.risk_reaction || 'HOLD_STEADY',
        sector_preference: answers.sector_preference || 'DIVERSIFIED',
        sip_budget: answers.sip_budget || '25K-1L',
        risk_tolerance: answers.risk_tolerance || 'MODERATE',
        strategy_name: 'Balanced Alpha Creation',
        completed: true,
        version: 1
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.6)',
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '24px',
    }}>
      <div style={{
        width: '100%', maxWidth: '640px',
        background: 'var(--bg-card)',
        border: '1px solid rgba(0,245,212,0.2)',
        borderRadius: 'var(--radius-container, 16px)',
        overflow: 'hidden',
        boxShadow: 'var(--depth-surface-3layer, 0 24px 80px rgba(0,0,0,0.6))',
      }}>
        {/* Progress bar */}
        <div
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Step ${step + 1} of ${totalSteps}`}
          style={{ height: '3px', background: 'rgba(255,255,255,0.06)' }}
        >
          <div style={{
            height: '100%',
            width: `${progress}%`,
            background: 'linear-gradient(90deg, var(--accent-cyan), var(--accent-violet))',
            transition: 'width 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
          }} />
        </div>

        {/* Header */}
        <div style={{ padding: '28px 32px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Target size={18} color="var(--accent-cyan)" />
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-cyan)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              {accountLabel ? `${accountLabel} · Strategy Setup` : (isEditMode ? 'Edit Investment Profile' : 'Investment Profile Setup')}
            </span>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono, monospace)' }}>
            Step {step + 1} of {totalSteps}
          </span>
        </div>

        {/* Question & Options animated directionally */}
        <div key={step} className={slideDir === 'forward' ? 'craft-step-forward' : 'craft-step-back'}>
        <div style={{ padding: '24px 32px 0' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', marginBottom: '8px' }}>
            <div style={{ marginTop: '4px', flexShrink: 0 }}>{q.icon}</div>
            <div>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, lineHeight: 1.3 }}>
                {q.title}
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '6px 0 0', lineHeight: 1.5 }}>
                {q.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* Options */}
        <div style={{ padding: '20px 32px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '380px', overflowY: 'auto' }}>
          {q.options.map(opt => {
            const isSelected = currentAnswer === opt.value;
            return (
              <button
                key={opt.value}
                onClick={() => handleSelect(opt.value)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '14px',
                  padding: '14px 18px',
                  borderRadius: '12px',
                  border: isSelected ? '1px solid var(--accent-cyan)' : '1px solid rgba(255,255,255,0.08)',
                  background: isSelected ? 'rgba(0,245,212,0.08)' : 'rgba(255,255,255,0.02)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  width: '100%',
                  transition: 'border-color 160ms cubic-bezier(0.23, 1, 0.32, 1), background-color 160ms ease, box-shadow 160ms ease',
                }}
                onMouseEnter={e => { if (!isSelected) { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent-cyan)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 0 12px color-mix(in srgb, var(--accent-cyan) 15%, transparent)'; } }}
                onMouseLeave={e => { if (!isSelected) { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.08)'; (e.currentTarget as HTMLElement).style.boxShadow = 'none'; } }}
              >
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: isSelected ? 'rgba(0, 245, 212, 0.12)' : 'var(--bg-secondary, rgba(255,255,255,0.03))',
                  border: isSelected ? '1px solid var(--accent-cyan)' : '1px solid var(--glass-border)',
                  flexShrink: 0,
                  transition: 'background-color 160ms ease, border-color 160ms ease'
                }}>
                  {opt.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: isSelected ? 'var(--accent-cyan)' : 'var(--text-primary)' }}>
                    {opt.label}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {opt.description}
                  </div>
                </div>
                {isSelected && <CheckCircle2 size={18} color="var(--accent-cyan)" />}
              </button>
            );
          })}
        </div>

        {/* Footer navigation */}
        </div>
        <div style={{ padding: '20px 32px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ display: 'flex', gap: '10px' }}>
            {step > 0 && (
              <button
                onClick={() => { setSlideDir('back'); setStep(s => s - 1); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '10px 18px', borderRadius: '10px',
                  background: 'transparent', border: '1px solid rgba(255,255,255,0.12)',
                  color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '13px',
                }}
              >
                <ChevronLeft size={16} /> Back
              </button>
            )}
            {!isEditMode && onSkip && step === 0 && (
              <button
                onClick={onSkip}
                style={{
                  padding: '10px 18px', borderRadius: '10px',
                  background: 'transparent', border: 'none',
                  color: 'var(--text-muted)', cursor: 'pointer', fontSize: '12px',
                }}
              >
                Skip for now
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
            <button
              className="btn-primary"
              onClick={handleNext}
              disabled={!currentAnswer || saving}
              aria-describedby={!currentAnswer ? 'wizard-next-hint' : undefined}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                padding: '12px 28px', borderRadius: '10px',
                fontWeight: 700, fontSize: '14px',
                cursor: currentAnswer ? 'pointer' : 'not-allowed',
                opacity: (!currentAnswer || saving) ? 0.6 : 1,
              }}
            >
              {saving ? 'Saving…' : isLast ? <><CheckCircle2 size={16} /> Save My Profile</> : <>Next <ChevronRight size={16} /></>}
            </button>
            {!currentAnswer && (
              <span id="wizard-next-hint" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Select an option above to continue
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
