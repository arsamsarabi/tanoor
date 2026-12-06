/** The submitted value of a named form field, trimmed of nothing: passwords keep their spaces. */
export const field = (form: HTMLFormElement, name: string): string => String(new FormData(form).get(name) ?? '');
