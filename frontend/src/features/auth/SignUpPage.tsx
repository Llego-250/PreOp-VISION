import { useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isApiError } from '@/api/errors';
import type { RegisterInput } from '@/api/endpoints';
import { paths } from '@/app/paths';
import { Button, Checkbox, RadioCard, TextField } from '@/components/ui';
import { AuthLayout } from './AuthLayout';
import { authErrorKey, type AuthErrorKey } from './authErrors';
import { useSession } from './session';
import styles from './AuthForm.module.css';

type Field = 'firstName' | 'lastName' | 'email' | 'password' | 'terms';
type Role = RegisterInput['role'];
const ROLES: Role[] = ['learner', 'clinician', 'educator'];
const MIN_PASSWORD = 12;

export function SignUpPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const signUp = useSession((s) => s.signUp);

  const [values, setValues] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [role, setRole] = useState<Role>('learner');
  const [terms, setTerms] = useState(false);
  const [openPanel, setOpenPanel] = useState<'terms' | 'privacy' | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<AuthErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const termsErrorId = useId();
  const panelId = useId();
  const firstNameRef = useRef<HTMLInputElement>(null);
  const lastNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);

  const set = (field: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [field]: event.target.value }));

  const validate = () => {
    const next: Partial<Record<Field, string>> = {};
    if (!values.firstName.trim()) next.firstName = t('validation.required');
    if (!values.lastName.trim()) next.lastName = t('validation.required');
    if (!values.email.trim()) next.email = t('validation.required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
      next.email = t('validation.email');
    if (values.password.length < MIN_PASSWORD) next.password = t('validation.passwordLength');
    if (!terms) next.terms = t('validation.terms');
    return next;
  };

  const focusFirst = (fieldErrors: Partial<Record<Field, string>>) => {
    const order: [Field, typeof firstNameRef][] = [
      ['firstName', firstNameRef],
      ['lastName', lastNameRef],
      ['email', emailRef],
      ['password', passwordRef],
      ['terms', termsRef],
    ];
    order.find(([field]) => fieldErrors[field])?.[1].current?.focus();
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const clientErrors = validate();
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length) return focusFirst(clientErrors);

    setSubmitting(true);
    try {
      await signUp({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        password: values.password,
        role,
        termsAccepted: terms,
      });
      navigate(paths.dashboard, { replace: true });
    } catch (error) {
      if (isApiError(error) && error.code === 'TERMS_REQUIRED') {
        const next = { terms: t('validation.terms') };
        setErrors(next);
        focusFirst(next);
      } else if (isApiError(error) && error.code === 'VALIDATION_ERROR') {
        const server = error.fieldErrors();
        const next: Partial<Record<Field, string>> = {};
        for (const field of ['firstName', 'lastName', 'email', 'password'] as const)
          if (server[field]) next[field] = server[field];
        setErrors(next);
        setFormError(Object.keys(next).length ? null : authErrorKey(error));
        focusFirst(next);
      } else {
        setFormError(authErrorKey(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const togglePanel = (panel: 'terms' | 'privacy') =>
    setOpenPanel((current) => (current === panel ? null : panel));

  return (
    <AuthLayout>
      <h1 className={`${styles.title} ${styles.titleSplit}`}>
        {t('signUp.titleLight')} <strong>{t('signUp.titleStrong')}</strong>
      </h1>
      <p className={styles.subtitle}>{t('signUp.subtitle')}</p>

      <div className={styles.card}>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {formError && (
            <p className={styles.alert} role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{t(formError)}</span>
            </p>
          )}

          <div className={styles.row}>
            <TextField
              ref={firstNameRef}
              label={t('signUp.firstName')}
              name="firstName"
              autoComplete="given-name"
              value={values.firstName}
              onChange={set('firstName')}
              error={errors.firstName}
              required
            />
            <TextField
              ref={lastNameRef}
              label={t('signUp.lastName')}
              name="lastName"
              autoComplete="family-name"
              value={values.lastName}
              onChange={set('lastName')}
              error={errors.lastName}
              required
            />
          </div>

          <TextField
            ref={emailRef}
            label={t('signUp.email')}
            type="email"
            name="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t('signUp.emailPlaceholder')}
            value={values.email}
            onChange={set('email')}
            error={errors.email}
            required
          />

          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>{t('signUp.roleLegend')}</legend>
            <div className={styles.radios}>
              {ROLES.map((r) => (
                <RadioCard
                  key={r}
                  name="role"
                  value={r}
                  checked={role === r}
                  onChange={() => setRole(r)}
                  title={t(`signUp.roles.${r}.title`)}
                  description={t(`signUp.roles.${r}.description`)}
                />
              ))}
            </div>
          </fieldset>

          <TextField
            ref={passwordRef}
            label={t('signUp.password')}
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            hint={t('signUp.passwordHint')}
            value={values.password}
            onChange={set('password')}
            error={errors.password}
            required
          />

          <div>
            <Checkbox
              ref={termsRef}
              name="terms"
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              aria-invalid={Boolean(errors.terms) || undefined}
              aria-describedby={errors.terms ? termsErrorId : undefined}
              required
              className={styles.terms}
              label={t('signUp.termsLead')}
            />
            <p className={styles.termsLinks}>
              {t('signUp.read')}{' '}
              <button
                type="button"
                className={styles.inlineLink}
                aria-expanded={openPanel === 'terms'}
                aria-controls={panelId}
                onClick={() => togglePanel('terms')}
              >
                {t('signUp.terms')}
              </button>{' '}
              {t('signUp.and')}{' '}
              <button
                type="button"
                className={styles.inlineLink}
                aria-expanded={openPanel === 'privacy'}
                aria-controls={panelId}
                onClick={() => togglePanel('privacy')}
              >
                {t('signUp.privacy')}
              </button>
            </p>
            {errors.terms && (
              <p id={termsErrorId} className={styles.alert} role="alert" style={{ marginTop: 8 }}>
                {errors.terms}
              </p>
            )}
            <div
              id={panelId}
              className={`${styles.help} ${styles.termsPanel}`}
              hidden={!openPanel}
              style={{ marginTop: 10 }}
            >
              {openPanel && (
                <>
                  <h3>
                    {openPanel === 'terms' ? t('signUp.termsTitle') : t('signUp.privacyTitle')}
                  </h3>
                  <p>{openPanel === 'terms' ? t('signUp.termsBody') : t('signUp.privacyBody')}</p>
                </>
              )}
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            block
            iconRight={<ArrowRight size={16} />}
            disabled={submitting}
            aria-busy={submitting}
          >
            {submitting ? t('signUp.submitting') : t('signUp.submit')}
          </Button>
        </form>
      </div>

      <p className={styles.footer}>
        {t('signUp.haveAccount')} <Link to={paths.signIn}>{t('signUp.signIn')}</Link>
      </p>
    </AuthLayout>
  );
}
