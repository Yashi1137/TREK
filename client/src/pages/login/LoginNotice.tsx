import { KeyRound, TriangleAlert } from 'lucide-react';
import { useTranslation } from '../../i18n';

export const TROUBLESHOOTING_URL = 'https://github.com/liketrek/TREK/wiki/Troubleshooting';
/** Where the first-run admin password went, and how to reset it. */
export const FIRST_RUN_HELP_URL = `${TROUBLESHOOTING_URL}#cant-log-in-after-setup--admin_email-and-admin_password-seem-ignored`;

const TONES = {
  info: { box: 'border-edge bg-surface-secondary text-content-secondary', accent: 'text-content', Icon: KeyRound },
  warn: { box: 'border-warning bg-warning-soft text-content', accent: 'text-warning', Icon: TriangleAlert },
} as const;

interface LoginNoticeProps {
  tone: keyof typeof TONES;
  title: string;
  body: string;
  href: string;
  linkLabel: string;
}

/** A titled notice above the sign-in form, with a link to the guide that explains it. */
function LoginNotice({ tone, title, body, href, linkLabel }: LoginNoticeProps) {
  const { box, accent, Icon } = TONES[tone];
  return (
    <div role="note" className={`flex gap-3 rounded-[10px] border px-3.5 py-3 ${box}`}>
      <Icon size={18} aria-hidden="true" className={`mt-0.5 shrink-0 ${accent}`} />
      <div style={{ fontSize: 'calc(13px * var(--fs-scale-body, 1))', lineHeight: 1.55 }}>
        <div className="mb-1 font-bold">{title}</div>
        <div>{body}</div>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`mt-1.5 inline-block font-semibold underline ${accent}`}
        >
          {linkLabel} ↗
        </a>
      </div>
    </div>
  );
}

/** Until the seeded admin first signs in: its one-time password is only in the server log. */
export function FirstRunHint() {
  const { t } = useTranslation();
  return (
    <LoginNotice
      tone="info"
      title={t('login.firstRun.title')}
      body={t('login.firstRun.body')}
      href={FIRST_RUN_HELP_URL}
      linkLabel={t('login.firstRun.link')}
    />
  );
}

/** Plain HTTP drops the Secure session cookie, so the next request fails. */
export function InsecureCookieNotice() {
  const { t } = useTranslation();
  return (
    <LoginNotice
      tone="warn"
      title={t('login.insecureCookie.title')}
      body={t('login.insecureCookie.body')}
      href={TROUBLESHOOTING_URL}
      linkLabel={t('login.insecureCookie.link')}
    />
  );
}
