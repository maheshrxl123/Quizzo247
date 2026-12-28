import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Card, CardContent, Input, useToast } from '../components/ui';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage({ onSuccess }: { onSuccess: () => void }) {
  const { firebaseConfigured, signIn, register, resetPassword } = useAuth();
  const toast = useToast();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        await signIn(email, password);
        toast.push('Signed in successfully.', 'success');
        onSuccess();
      } else if (mode === 'register') {
        await register(email, password, displayName);
        toast.push('Account created successfully.', 'success');
        onSuccess();
      } else {
        await resetPassword(email);
        setNotice('Password reset email sent. Check your inbox.');
        toast.push('Password reset email sent.', 'info');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <Card>
        <CardContent className="p-6">
          <div className="mb-5 flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-200"
              aria-hidden="true"
            >
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
                {mode === 'login' && 'Sign in to Quizom'}
                {mode === 'register' && 'Create your account'}
                {mode === 'reset' && 'Reset your password'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Firebase Authentication (Phase 0 foundation)
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {!firebaseConfigured && (
              <Alert tone="warning" title="Firebase not configured">
                Add your project values to the root{' '}
                <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900/60">.env</code>{' '}
                file to enable live sign-in.
              </Alert>
            )}
            {error && (
              <Alert tone="error" title="Authentication error">
                {error}
              </Alert>
            )}
            {notice && (
              <Alert tone="success" title="Email sent">
                {notice}
              </Alert>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {mode === 'register' && (
              <Input
                label="Full name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Aarav Sharma"
              />
            )}

            <Input
              label="Email address"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
            />

            {mode !== 'reset' && (
              <Input
                label="Password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                helperText={mode === 'register' ? 'Minimum 6 characters.' : undefined}
              />
            )}

            <Button
              type="submit"
              variant="primary"
              loading={busy}
              disabled={!firebaseConfigured}
              className="w-full"
            >
              {mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Send Reset Link'}
            </Button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            {mode !== 'login' ? (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="hover:text-brand-600 dark:hover:text-brand-300"
              >
                Back to sign in
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="hover:text-brand-600 dark:hover:text-brand-300"
                >
                  Need an account? Register
                </button>
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="hover:text-brand-600 dark:hover:text-brand-300"
                >
                  Forgot password?
                </button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
