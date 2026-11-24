import { useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { config } from '@/app/config';
import { paths } from '@/app/paths';
import { Button, Checkbox, TextField, Tooltip } from '@/components/ui';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/mocks/demoCredentials';
import { AuthLayout } from './AuthLayout';
import { authErrorKey, type AuthErrorKey } from './authErrors';
import { safeNext } from './safeNext';
import { useSession } from './session';
import styles from './AuthForm.module.css';

type FieldErrors = Partial<Record<'email' | 'password', string>>;

export function SignInPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const signIn = useSession((s) => s.signIn);
  const expired = useSession((s) => s.expired);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<AuthErrorKey | null>(null);
  // Incremented on every failed attempt so the alert re-mounts and is announced each time (TC-02).
  const [attempt, setAttempt] = useState(0);
  const [forgotOpen, setForgotOpen] = useState(false);
  const forgotId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    if (!email.trim()) errors.email = t('validation.required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = t('validation.email');
    if (!password) errors.password = t('validation.required');
    return errors;
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const errors = validate();
    setFieldErrors(errors);
    setFormError(null);
    if (errors.email) return emailRef.current?.focus();
    if (errors.password) return passwordRef.current?.focus();

    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password, rememberMe });
      navigate(safeNext(params.get('next')), { replace: true });
    } catch (error) {
      setFormError(authErrorKey(error));
      setAttempt((n) => n + 1);
      setPassword('');
      passwordRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <h1 className={styles.title}>{t('signIn.title')}</h1>
      <p className={styles.subtitle}>{t('signIn.subtitle')}</p>

      <div className={styles.card}>
        <form
          className={styles.form}
          onSubmit={onSubmit}
          noValidate
          aria-describedby={formError ? 'signin-error' : undefined}
        >
          {expired && !formError && (
            <p className={styles.info} role="status">
              {t('signIn.expired')}
            </p>
          )}
          {formError && (
            <p key={attempt} id="signin-error" className={styles.alert} role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{t(formError)}</span>
            </p>
          )}

          <TextField
            ref={emailRef}
            label={t('signIn.email')}
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            placeholder={t('signIn.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            required
          />

          <TextField
            ref={passwordRef}
            label={t('signIn.password')}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
            labelAction={
              <button
                type="button"
                className={styles.linkButton}
                aria-expanded={forgotOpen}
                aria-controls={forgotId}
                onClick={() => setForgotOpen((o) => !o)}
              >
                {t('signIn.forgot')}
              </button>
            }
          />
          <p id={forgotId} className={styles.help} hidden={!forgotOpen}>
            {t('signIn.forgotHelp')}
          </p>

          <Checkbox
            label={t('signIn.remember')}
            name="remember"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            block
            iconRight={<ArrowRight size={16} />}
            disabled={submitting}
            aria-busy={submitting}
          >
            {submitting ? t('signIn.submitting') : t('signIn.submit')}
          </Button>

          <div className={styles.divider}>{t('signIn.or')}</div>

          {/* No SSO provider is configured: the control stays visible but disabled with its reason (FR-034 pattern). */}
          <Tooltip content={t('signIn.ssoUnavailable')} className={styles.ssoWrap}>
            {(describedBy) => (
              <Button
                block
                size="lg"
                disabled
                aria-describedby={describedBy}
                iconLeft={<ShieldCheck size={16} />}
              >
                {t('signIn.sso')}
              </Button>
            )}
          </Tooltip>

          {config.apiMocking && (
            <p className={styles.info}>
              {t('signIn.demoHint', { email: DEMO_EMAIL, password: DEMO_PASSWORD })}
            </p>
          )}
        </form>
      </div>

      <p className={styles.footer}>
        {t('signIn.newHere')} <Link to={paths.signUp}>{t('signIn.createAccount')}</Link>
      </p>
    </AuthLayout>
  );
}
