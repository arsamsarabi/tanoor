import type { Schemas } from '@tanoor/api-client';

type Settings = Schemas['InstanceSettings'];
type Patch = Schemas['InstanceSettingsPatch'];

/** The fields the settings form edits. The subscriptions flag is shown but not editable yet. */
export type SettingsDraft = Pick<
  Settings,
  'name' | 'registration' | 'exploreSignedOut' | 'reportButton' | 'social' | 'defaultMeasurement'
>;

export const draftOf = (s: Settings): SettingsDraft => ({
  name: s.name,
  registration: s.registration,
  exploreSignedOut: s.exploreSignedOut,
  reportButton: s.reportButton,
  social: s.social,
  defaultMeasurement: s.defaultMeasurement,
});

/** The name is required: the form shows an error and won't save while this is true. */
export const nameBlank = (draft: SettingsDraft): boolean => draft.name.trim() === '';

/** Only the fields whose draft value differs from the saved settings; the name is trimmed. */
export function settingsPatch(saved: Settings, draft: SettingsDraft): Patch {
  const patch: Patch = {};
  const name = draft.name.trim();
  // A blank name is never sent: the form blocks saving it (see nameBlank).
  if (name && name !== saved.name) patch.name = name;
  if (draft.registration !== saved.registration) patch.registration = draft.registration;
  if (draft.exploreSignedOut !== saved.exploreSignedOut) patch.exploreSignedOut = draft.exploreSignedOut;
  if (draft.reportButton !== saved.reportButton) patch.reportButton = draft.reportButton;
  if (draft.social !== saved.social) patch.social = draft.social;
  if (draft.defaultMeasurement !== saved.defaultMeasurement) patch.defaultMeasurement = draft.defaultMeasurement;
  return patch;
}
