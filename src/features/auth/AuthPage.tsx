import { useState, type FormEvent } from 'react';
import { Box, Eye, EyeOff, Lock, Mail, User as UserIcon } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuthStore } from '../../store/useAuthStore';

export interface AuthPageProps {
  embedded?: boolean;
  notice?: string | null;
}

export function AuthPage({ embedded = false, notice }: AuthPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);

  const signIn = useAuthStore((s) => s.signIn);
  const signUp = useAuthStore((s) => s.signUp);
  const loading = useAuthStore((s) => s.loading);
  const storeError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const activeError = localError ?? storeError;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setConfirmationMsg(null);
    clearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters.');
      return;
    }

    try {
      if (mode === 'signin') {
        await signIn(trimmedEmail, password);
      } else {
        const res = await signUp(trimmedEmail, password, fullName);
        if (res.needsConfirmation) {
          setConfirmationMsg(
            'Account created! Please check your email to confirm your address before signing in.',
          );
          setMode('signin');
        }
      }
    } catch {
      // Error is stored in useAuthStore
    }
  };

  const card = (
    <div
      className={
        embedded
          ? 'w-full'
          : 'w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl'
      }
    >
      {!embedded && (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
            <Box className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-100">Desqoo CAD Studio Lite</h1>
            <p className="text-xs text-slate-400">
              Precision B-Rep STEP inspection, resizing & cloud versioning
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`${embedded ? '' : 'mt-4 '}rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200`}
        >
          {notice}
        </div>
      )}

      <div
        className={`${embedded && !notice ? '' : embedded ? 'mt-4 ' : 'mt-6 '}grid grid-cols-2 rounded-lg border border-slate-800 bg-slate-950 p-1`}
      >
          <button
            type="button"
            aria-pressed={mode === 'signin'}
            onClick={() => {
              setMode('signin');
              setLocalError(null);
              clearError();
            }}
            className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'signin'
                ? 'bg-slate-800 text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            aria-pressed={mode === 'signup'}
            onClick={() => {
              setMode('signup');
              setLocalError(null);
              clearError();
            }}
            className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'signup'
                ? 'bg-slate-800 text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Create Account
          </button>
        </div>

        {activeError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300"
          >
            {activeError}
          </div>
        )}

        {confirmationMsg && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300"
          >
            {confirmationMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 flex flex-col gap-4">
          {mode === 'signup' && (
            <Input
              label="Full Name"
              type="text"
              autoComplete="name"
              placeholder="Jane Doe"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              rightAdornment={<UserIcon className="h-4 w-4 text-slate-500" />}
            />
          )}

          <Input
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="engineer@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            rightAdornment={<Mail className="h-4 w-4 text-slate-500" />}
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            rightAdornment={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="flex items-center gap-1 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            icon={<Lock className="h-4 w-4" />}
            className="mt-1 w-full"
          >
            {mode === 'signin' ? 'Sign In to Studio' : 'Create Studio Account'}
          </Button>
        </form>
      </div>
  );

  if (embedded) {
    return card;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      {card}
    </div>
  );
}
