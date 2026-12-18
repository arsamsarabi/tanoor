// Instance purposes and the settings each one starts with (design phase-1-mvp §7.2). They're
// defaults, not modes: the admin can change every value afterwards.
export const PURPOSES = ['personal', 'private_community', 'public_community'] as const;
export type Purpose = (typeof PURPOSES)[number];

/** The longest instance name, shared by the API schemas and the web inputs. */
export const INSTANCE_NAME_MAX = 60;

export const REGISTRATIONS = ['single_user', 'invite_only', 'open'] as const;
export type Registration = (typeof REGISTRATIONS)[number];

/** How quantities are shown: converted to metric or US customary, or exactly as the author wrote them. */
export const MEASUREMENTS = ['metric', 'imperial', 'as_authored'] as const;
export type Measurement = (typeof MEASUREMENTS)[number];

// Followers is the cooks who follow the owner: more than Private, less than Unlisted (it needs an account).
export const VISIBILITIES = ['private', 'followers', 'unlisted', 'public'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export interface Features {
  subscriptions: boolean;
}

/** The settings a purpose sets. */
export interface InstancePolicy {
  registration: Registration;
  /** Whether signed-out visitors can open the Explore page. */
  exploreSignedOut: boolean;
  reportButton: boolean;
  /** Follow cooks and share recipes with followers. */
  social: boolean;
  features: Features;
}

/** A preset, frozen all the way down. */
export type Preset = Readonly<Omit<InstancePolicy, 'features'>> & { readonly features: Readonly<Features> };

const preset = (p: InstancePolicy): Preset => Object.freeze({ ...p, features: Object.freeze(p.features) });

export const PRESETS: Readonly<Record<Purpose, Preset>> = Object.freeze({
  personal: preset({
    registration: 'single_user',
    exploreSignedOut: false,
    reportButton: false,
    social: false,
    features: { subscriptions: false },
  }),
  private_community: preset({
    registration: 'invite_only',
    exploreSignedOut: false,
    reportButton: true,
    social: true,
    features: { subscriptions: false },
  }),
  public_community: preset({
    registration: 'open',
    exploreSignedOut: true,
    reportButton: true,
    social: true,
    features: { subscriptions: false },
  }),
});

/** The purpose's settings, as a fresh object the caller may change. */
export function presetFor(purpose: Purpose): InstancePolicy {
  const p = PRESETS[purpose];
  return { ...p, features: { ...p.features } };
}

/** Why a recipe was reported, and where a report stands (it is resolved when an admin acts on it). */
export const REPORT_REASONS = ['spam', 'offensive', 'copyright', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_STATUSES = ['open', 'resolved'] as const;
export const REPORT_NOTE_MAX = 500;

/** The longest comment, shared by the API schema and the web input. */
export const COMMENT_MAX = 2000;
